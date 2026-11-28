import type { IDecoration, IDisposable, IMarker, Terminal } from '@xterm/xterm';
import { parseOsc7Uri, unescapeValue } from '../shared/osc';
import { colorVar } from './theme';
import { config } from './vscode';

export interface Command {
  promptMarker: IMarker;
  commandStartMarker?: IMarker;
  executedMarker?: IMarker;
  endMarker?: IMarker;
  command: string;
  exitCode?: number;
  cwd?: string;
  decoration?: IDecoration;
  startTime?: number;
}

export interface ShellIntegrationHost {
  onCwdChange(cwd: string): void;
  onDecorationClick(cmd: Command, ev: MouseEvent): void;
  onCommandFinished(cmd: Command, durationMs: number): void;
}

/**
 * Command detection from OSC 633 (VS Code), OSC 133 (FinalTerm) and OSC 7 (cwd).
 * Falls back to markers on Enter when the shell reports nothing.
 */
export class ShellIntegration implements IDisposable {
  readonly commands: Command[] = [];
  cwd: string | undefined;
  /** Host part of the last OSC 7 URI ('' when absent). */
  cwdHost = '';
  hasIntegration = false;
  nonce = '';
  private current: Command | undefined;
  private readonly fallbackMarkers: IMarker[] = [];
  private readonly subs: IDisposable[] = [];
  private navMarker: IMarker | undefined;
  private navDecoration: IDecoration | undefined;
  private selectAnchor: number | undefined;

  constructor(private readonly term: Terminal, private readonly host: ShellIntegrationHost) {
    this.subs.push(
      term.parser.registerOscHandler(633, (d) => this.osc633(d)),
      term.parser.registerOscHandler(133, (d) => this.osc133(d)),
      term.parser.registerOscHandler(7, (d) => {
        const p = parseOsc7Uri(d);
        if (p) {
          this.cwdHost = p.host;
          this.setCwd(p.path);
        }
        return false;
      }),
      term.onKey(({ domEvent }) => {
        if (domEvent.key === 'Enter' && !this.hasIntegration) {
          const m = term.registerMarker(0);
          if (m) {
            this.fallbackMarkers.push(m);
            m.onDispose(() => this.fallbackMarkers.splice(this.fallbackMarkers.indexOf(m), 1));
          }
        }
      }),
      term.onData(() => this.clearNavigation()),
    );
  }

  setCwd(cwd: string): void {
    if (cwd && cwd !== this.cwd) {
      this.cwd = cwd;
      this.host.onCwdChange(cwd);
    }
  }

  private osc633(data: string): boolean {
    this.hasIntegration = true;
    const [code, ...args] = data.split(';');
    switch (code) {
      case 'A':
        this.promptStart();
        break;
      case 'B':
        this.commandStart();
        break;
      case 'C':
        this.commandExecuted();
        break;
      case 'D':
        this.commandFinished(args[0] !== undefined && args[0] !== '' ? parseInt(args[0], 10) : undefined);
        break;
      case 'E':
        // Without the spawn nonce the command line may be spoofed by program output: ignore it.
        if (this.current && (!this.nonce || args[1] === this.nonce)) {
          this.current.command = unescapeValue(args[0] ?? '');
        }
        break;
      case 'P': {
        const raw = args.join(';');
        const eq = raw.indexOf('=');
        const key = raw.slice(0, eq);
        const value = unescapeValue(raw.slice(eq + 1));
        if (key === 'Cwd') {
          this.setCwd(value);
        }
        break;
      }
    }
    return true;
  }

  private osc133(data: string): boolean {
    this.hasIntegration = true;
    const [code, ...args] = data.split(';');
    switch (code) {
      case 'A':
        this.promptStart();
        break;
      case 'B':
        this.commandStart();
        break;
      case 'C':
        this.commandExecuted();
        break;
      case 'D':
        this.commandFinished(args[0] ? parseInt(args[0], 10) : undefined);
        break;
    }
    return true;
  }

  private promptStart(): void {
    // A prompt without a preceding D (e.g. Ctrl+C at an empty prompt) drops the pending command.
    if (this.current && !this.current.executedMarker) {
      this.current.promptMarker.dispose();
    }
    const m = this.term.registerMarker(0);
    if (m) {
      this.current = { promptMarker: m, command: '' };
    }
  }

  private commandStart(): void {
    if (this.current) {
      this.current.commandStartMarker = this.term.registerMarker(0);
    }
  }

  private commandExecuted(): void {
    if (!this.current) {
      return;
    }
    // bash may report C twice for one prompt (internal command, then the user's): latest wins.
    // zsh may repeat E/C after the output, right before D: keep the first marker once output moved the cursor.
    const prev = this.current.executedMarker;
    if (prev && !prev.isDisposed && this.cursorLine() > prev.line) {
      return;
    }
    prev?.dispose();
    this.current.executedMarker = this.term.registerMarker(0);
    if (!this.current.command && this.current.commandStartMarker) {
      // No E sequence: read the command from the buffer.
      this.current.command = this.readCommandLine(this.current);
    }
    this.current.cwd = this.cwd;
    this.current.startTime = Date.now();
    this.decorate(this.current);
  }

  private commandFinished(exitCode: number | undefined): void {
    const cmd = this.current;
    if (!cmd || !cmd.executedMarker) {
      return;
    }
    cmd.endMarker = this.term.registerMarker(0);
    cmd.exitCode = Number.isNaN(exitCode) ? undefined : exitCode;
    if (cmd.command.trim()) {
      this.commands.push(cmd);
      cmd.promptMarker.onDispose(() => {
        const i = this.commands.indexOf(cmd);
        if (i >= 0) {
          this.commands.splice(i, 1);
        }
      });
      this.decorate(cmd);
      this.host.onCommandFinished(cmd, cmd.startTime ? Date.now() - cmd.startTime : 0);
    } else {
      cmd.decoration?.dispose();
    }
    this.current = undefined;
  }

  private readCommandLine(cmd: Command): string {
    const buf = this.term.buffer.active;
    const start = cmd.commandStartMarker!.line;
    const end = cmd.executedMarker!.line;
    let s = '';
    for (let y = start; y <= end; y++) {
      s += buf.getLine(y)?.translateToString(true) ?? '';
    }
    return s.trim();
  }

  /** Gutter circle + overview ruler mark, colored by exit code. */
  private decorate(cmd: Command): void {
    cmd.decoration?.dispose();
    cmd.decoration = undefined;
    if (config.decorations === 'never') {
      return;
    }
    const status = cmd.exitCode === undefined ? 'default' : cmd.exitCode === 0 ? 'success' : 'error';
    const colors = {
      default: colorVar('--vscode-terminalCommandDecoration-defaultBackground', '#808080'),
      success: colorVar('--vscode-terminalCommandDecoration-successBackground', '#1b81a8'),
      error: colorVar('--vscode-terminalCommandDecoration-errorBackground', '#f14c4c'),
    };
    const ruler = config.decorations !== 'gutter';
    const gutter = config.decorations !== 'overviewRuler';
    const deco = this.term.registerDecoration({
      marker: cmd.promptMarker,
      width: 1,
      overviewRulerOptions: ruler && cmd.endMarker ? { color: colors[status], position: 'left' } : undefined,
    });
    if (!deco) {
      return;
    }
    cmd.decoration = deco;
    deco.onRender((el) => {
      if (el.dataset.status === status) {
        return;
      }
      el.dataset.status = status;
      el.className = `xterm-decoration cmd-deco ${status}${gutter ? '' : ' hidden'}`;
      const parts = [cmd.command];
      if (cmd.exitCode !== undefined) {
        parts.push(cmd.exitCode === 0 ? 'Succeeded' : `Failed (exit code ${cmd.exitCode})`);
      }
      el.title = parts.filter(Boolean).join('\n');
      el.onmousedown = (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
      };
      el.onclick = (ev) => {
        ev.stopPropagation();
        this.host.onDecorationClick(cmd, ev);
      };
    });
  }

  refreshDecorations(): void {
    for (const c of this.commands) {
      this.decorate(c);
    }
  }

  /** Most recent finished command. */
  lastCommand(): Command | undefined {
    return this.commands[this.commands.length - 1];
  }

  /** Finished command whose prompt-to-end block contains the buffer line. */
  commandAt(line: number): Command | undefined {
    return this.commands.find((c) => c.endMarker && c.promptMarker.line <= line && line < c.endMarker.line);
  }

  /** Briefly highlights buffer lines [from, to) (copy feedback). */
  flashLines(from: number, to: number): void {
    const m = this.term.registerMarker(from - this.cursorLine());
    if (!m) {
      return;
    }
    const deco = this.term.registerDecoration({ marker: m, width: this.term.cols, height: Math.max(1, to - from), layer: 'top' });
    if (!deco) {
      m.dispose();
      return;
    }
    deco.onRender((el) => el.classList.add('copy-flash'));
    setTimeout(() => {
      deco.dispose();
      m.dispose();
    }, 600);
  }

  /** Command output as plain text (wrapped lines joined). */
  getOutput(cmd: Command): string {
    if (!cmd.executedMarker || !cmd.endMarker) {
      return '';
    }
    const buf = this.term.buffer.active;
    const lines: string[] = [];
    for (let y = cmd.executedMarker.line; y < cmd.endMarker.line; y++) {
      const line = buf.getLine(y);
      if (!line) {
        continue;
      }
      const text = line.translateToString(true);
      if (line.isWrapped && lines.length) {
        lines[lines.length - 1] += text;
      } else {
        lines.push(text);
      }
    }
    while (lines.length && !lines[lines.length - 1].trim()) {
      lines.pop();
    }
    return lines.join('\n');
  }

  // ---------------------------------------------------------------- navigation

  private markerLines(): number[] {
    const lines = this.hasIntegration
      ? [...this.commands.map((c) => c.promptMarker.line), ...(this.current ? [this.current.promptMarker.line] : [])]
      : this.fallbackMarkers.map((m) => m.line);
    return [...new Set(lines.filter((l) => l >= 0))].sort((a, b) => a - b);
  }

  private cursorLine(): number {
    const buf = this.term.buffer.active;
    return buf.baseY + buf.cursorY;
  }

  private referenceLine(): number {
    const buf = this.term.buffer.active;
    if (this.navMarker && !this.navMarker.isDisposed && buf.viewportY === Math.min(this.navMarker.line, buf.baseY)) {
      return this.navMarker.line;
    }
    return this.current?.promptMarker.line ?? this.cursorLine();
  }

  scrollToCommand(dir: -1 | 1): void {
    const ref = this.referenceLine();
    const lines = this.markerLines();
    const target = dir < 0 ? [...lines].reverse().find((l) => l < ref) : lines.find((l) => l > ref);
    if (target === undefined) {
      if (dir < 0) {
        this.term.scrollToTop();
      } else {
        this.clearNavigation();
        this.term.scrollToBottom();
      }
      return;
    }
    const isCurrentPrompt = this.current && target === this.current.promptMarker.line;
    if (isCurrentPrompt) {
      this.clearNavigation();
      this.term.scrollToBottom();
      return;
    }
    this.navigateTo(target);
  }

  private navigateTo(line: number): void {
    this.clearNavigation();
    this.navMarker = this.term.registerMarker(line - this.cursorLine());
    this.term.scrollToLine(line);
    const end = this.blockEnd(line);
    if (this.navMarker) {
      const deco = this.term.registerDecoration({
        marker: this.navMarker,
        width: this.term.cols,
        height: Math.max(1, end - line),
        layer: 'top',
      });
      deco?.onRender((el) => el.classList.add('nav-highlight'));
      this.navDecoration = deco;
      const d = deco;
      setTimeout(() => {
        if (this.navDecoration === d) {
          d?.dispose();
          this.navDecoration = undefined;
        }
      }, 1500);
    }
  }

  /** First marker line after `line` (or cursor line), i.e. end of that command block. */
  private blockEnd(line: number): number {
    return this.markerLines().find((l) => l > line) ?? this.cursorLine();
  }

  selectToCommand(dir: -1 | 1): void {
    const buf = this.term.buffer.active;
    const lines = this.markerLines();
    const sel = this.term.getSelectionPosition();
    if (!sel || this.selectAnchor === undefined) {
      this.selectAnchor = this.current?.promptMarker.line ?? this.cursorLine();
    }
    const anchor = this.selectAnchor;
    const edge = sel ? (sel.start.y - 1 < anchor ? sel.start.y - 1 : sel.end.y - 1) : anchor;
    const target = dir < 0 ? [...lines].reverse().find((l) => l < edge) : lines.find((l) => l > edge);
    if (target === undefined) {
      return;
    }
    const from = Math.min(target, anchor);
    const to = Math.max(target, anchor) - 1;
    if (to >= from) {
      this.term.selectLines(from, to);
      this.term.scrollToLine(Math.min(from, buf.baseY));
    }
  }

  clearNavigation(): void {
    this.navDecoration?.dispose();
    this.navDecoration = undefined;
    this.navMarker?.dispose();
    this.navMarker = undefined;
    this.selectAnchor = undefined;
  }

  dispose(): void {
    this.clearNavigation();
    this.subs.forEach((s) => s.dispose());
  }
}
