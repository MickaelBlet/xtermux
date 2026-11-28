import { ClipboardAddon, type IClipboardProvider } from '@xterm/addon-clipboard';
import { FitAddon } from '@xterm/addon-fit';
import { ImageAddon } from '@xterm/addon-image';
import { SearchAddon } from '@xterm/addon-search';
import { SerializeAddon } from '@xterm/addon-serialize';
import { Unicode11Addon } from '@xterm/addon-unicode11';
import { WebglAddon } from '@xterm/addon-webgl';
import { type IDecoration, type IMarker, Terminal, type ITerminalOptions } from '@xterm/xterm';
import { parseOsc777, parseOsc9 } from '../shared/osc';
import { filterPaste } from '../shared/paste';
import type { PaneSnap } from '../shared/snapshot';
import { SelectionHighlighter } from './highlight';
import { isPassthrough } from './keybindings';
import { registerLinks } from './links';
import { type Command, ShellIntegration } from './shellIntegration';
import { colorVar, terminalTheme } from './theme';
import { config, ID_PREFIX, post, request } from './vscode';

/** Pane whose terminal received the current middle-button press (reset on every middle press). */
let middleDownPane: Pane | undefined;
window.addEventListener(
  'mousedown',
  (ev) => {
    if (ev.button === 1) {
      middleDownPane = undefined;
    }
  },
  true,
);

export interface PaneHost {
  onFocus(pane: Pane): void;
  onMetaChange(pane: Pane): void;
  onBell(pane: Pane): void;
  onContextMenu(pane: Pane, ev: MouseEvent): void;
  onDecorationClick(pane: Pane, cmd: Command, ev: MouseEvent): void;
  onInput(pane: Pane, data: string): void;
  onCommandFinished(pane: Pane, cmd: Command, durationMs: number): void;
  onNotify(pane: Pane, title: string, body: string): void;
  onProgress(pane: Pane): void;
  onTitleBarMouseDown(pane: Pane, ev: MouseEvent): void;
  onTitleBarDragStart(pane: Pane, ev: DragEvent): void;
  onTitleBarAction(pane: Pane, action: 'zoom' | 'close' | 'rename'): void;
}

export interface Split {
  kind: 'split';
  dir: 'row' | 'col';
  a: LayoutNode;
  b: LayoutNode;
  ratio: number;
  el: HTMLElement;
  parent: Split | null;
}

export type LayoutNode = Pane | Split;

/** OSC 9;4 progress: 0 none, 1 normal, 2 error, 3 indeterminate, 4 paused. */
export interface Progress {
  state: 0 | 1 | 2 | 3 | 4;
  value: number;
}

export interface SpawnOpts {
  cwd?: string;
  profile?: string;
  remoteCwd?: string;
  title?: string;
  readOnly?: boolean;
  titleBar?: boolean;
  /** Re-attach a live PTY moved from another window. */
  live?: PaneSnap['live'];
  /** Saved scrollback key and content (session restore, undo close). */
  key?: string;
  buffer?: string;
  /** Process the restored pane ran when saved (host may relaunch it). */
  process?: string;
}

/** Scrollback lines kept when a pane is captured for restore. */
const SNAPSHOT_SCROLLBACK = 5000;

let paneSeq = 0;

function terminalOptions(): ITerminalOptions {
  return {
    fontFamily: config.fontFamily,
    fontSize: config.fontSize,
    fontWeight: config.fontWeight as ITerminalOptions['fontWeight'],
    fontWeightBold: config.fontWeightBold as ITerminalOptions['fontWeightBold'],
    lineHeight: config.lineHeight,
    letterSpacing: config.letterSpacing,
    cursorStyle: config.cursorStyle,
    cursorInactiveStyle: config.cursorStyleInactive,
    cursorBlink: config.cursorBlinking,
    cursorWidth: config.cursorWidth,
    scrollback: config.scrollback,
    // ED2 (Ctrl+L / `clear`) pushes the screen into scrollback instead of erasing it, like VS Code.
    scrollOnEraseInDisplay: true,
    // ConPTY repaints the screen itself; tell xterm.js so it adapts reflow and clear handling, like VS Code.
    windowsPty: config.platform === 'windows' ? { backend: 'conpty', buildNumber: config.windowsBuild } : undefined,
    minimumContrastRatio: config.minimumContrastRatio,
    drawBoldTextInBrightColors: config.drawBoldTextInBrightColors,
    fastScrollSensitivity: config.fastScrollSensitivity,
    scrollSensitivity: config.mouseWheelScrollSensitivity,
    smoothScrollDuration: config.smoothScrolling ? 125 : 0,
    altClickMovesCursor: config.altClickMovesCursor,
    macOptionIsMeta: config.macOptionIsMeta,
    macOptionClickForcesSelection: true,
    wordSeparator: config.wordSeparators,
    overviewRuler: config.decorations === 'never' || config.decorations === 'gutter' ? undefined : { width: 10 },
    theme: terminalTheme(),
    allowProposedApi: true,
  };
}

/** Terminal reports (cursor position, device attributes, status, focus): never blocked nor broadcast. */
const REPORT = /^\x1b\[[?>]?[\d;]*[Rcn]$|^\x1b\[[IO]$|^\x1b\[\?\d+u$/;

/** Kitty keyboard flags we honour: only "disambiguate escape codes" (bit 0). */
const KITTY_SUPPORTED = 0b1;
export const isTerminalReport = (data: string): boolean => REPORT.test(data);

export class Pane {
  readonly kind = 'pane';
  readonly id: string;
  readonly el: HTMLElement;
  readonly termEl: HTMLElement;
  readonly titleEl: HTMLElement;
  readonly term: Terminal;
  readonly search = new SearchAddon();
  readonly serializer = new SerializeAddon();
  readonly si: ShellIntegration;
  parent: Split | null = null;
  /** OSC title (`${sequence}`). */
  sequence = '';
  processName = '';
  profile = '';
  icon?: string;
  color?: string;
  exited = false;
  /** User-set pane title (title bar). */
  customTitle = '';
  readOnly = false;
  /** Title bar override; undefined follows `xtermux.paneTitleBar`. */
  titleBar: boolean | undefined;
  progress: Progress = { state: 0, value: 0 };
  readonly marks: { marker: IMarker; deco?: IDecoration }[] = [];
  private readonly fit = new FitAddon();
  private readonly highlighter: SelectionHighlighter;
  private readonly progressEl: HTMLElement;
  private webgl: WebglAddon | undefined;
  private cols = 0;
  private rows = 0;
  private fitRetries = 0;
  private started = false;
  /** Key of the saved scrollback; kept across restores so the stored buffer is overwritten in place. */
  readonly key: string;
  /** Output since the last `takeBuffer()`. */
  private dirty = false;
  private copyTimer = 0;
  /** Kitty keyboard protocol flag stack (CSI > u push / CSI < u pop / CSI = u set). */
  private kittyStack: number[] = [];

  constructor(
    private readonly host: PaneHost,
    private readonly spawnOpts: SpawnOpts,
  ) {
    this.id = spawnOpts.live?.id ?? `p${ID_PREFIX}${++paneSeq}`;
    this.key = spawnOpts.key ?? this.id;
    this.customTitle = spawnOpts.title ?? '';
    this.readOnly = !!spawnOpts.readOnly;
    this.titleBar = spawnOpts.titleBar;
    if (spawnOpts.live) {
      this.profile = spawnOpts.profile ?? '';
      this.processName = spawnOpts.live.processName;
      this.sequence = spawnOpts.live.sequence;
      this.icon = spawnOpts.live.icon;
      this.color = spawnOpts.live.color;
      this.initialCwd = spawnOpts.cwd;
    }

    this.el = document.createElement('div');
    this.el.className = 'pane';
    this.titleEl = document.createElement('div');
    this.titleEl.className = 'pane-title';
    this.titleEl.draggable = true;
    this.titleEl.title = 'Drag to move the pane (or Alt+drag inside the terminal)';
    this.titleEl.innerHTML =
      '<span class="icon codicon codicon-terminal"></span><span class="label"></span><span class="badges"></span>' +
      '<span class="actions"><span class="codicon codicon-screen-full" data-action="zoom" title="Toggle Zoom"></span>' +
      '<span class="codicon codicon-close" data-action="close" title="Kill Terminal"></span></span>';
    this.titleEl.addEventListener('mousedown', (ev) => host.onTitleBarMouseDown(this, ev));
    this.titleEl.addEventListener('dragstart', (ev) => host.onTitleBarDragStart(this, ev));
    this.titleEl.addEventListener('click', (ev) => {
      const action = (ev.target as HTMLElement).dataset.action;
      if (action === 'zoom' || action === 'close') {
        host.onTitleBarAction(this, action);
      }
    });
    this.titleEl.addEventListener('contextmenu', (ev) => {
      if ((ev.target as HTMLElement).isContentEditable) {
        return; // Inline rename: edit menu.
      }
      ev.preventDefault();
      host.onContextMenu(this, ev);
    });
    this.titleEl.addEventListener('dblclick', (ev) => {
      if (!(ev.target as HTMLElement).dataset.action) {
        host.onTitleBarAction(this, 'rename');
      }
    });
    this.termEl = document.createElement('div');
    this.termEl.className = 'pane-term';
    this.progressEl = document.createElement('div');
    this.progressEl.className = 'pane-progress';
    // Indeterminate state: a dash running clockwise around the pane border.
    this.progressEl.innerHTML = '<svg><rect pathLength="100"/></svg>';
    this.el.append(this.titleEl, this.termEl, this.progressEl);

    this.term = new Terminal(terminalOptions());
    this.term.loadAddon(this.fit);
    this.term.loadAddon(this.search);
    this.term.loadAddon(this.serializer);
    this.term.onWriteParsed(() => (this.dirty = true));
    this.term.loadAddon(new Unicode11Addon());
    this.term.unicode.activeVersion = '11';
    this.term.loadAddon(new ClipboardAddon(undefined, this.clipboardProvider()));
    this.si = new ShellIntegration(this.term, {
      onCwdChange: () => host.onMetaChange(this),
      onDecorationClick: (cmd, ev) => host.onDecorationClick(this, cmd, ev),
      onCommandFinished: (cmd, ms) => host.onCommandFinished(this, cmd, ms),
    });
    if (spawnOpts.live) {
      this.si.nonce = spawnOpts.live.nonce;
    }
    this.highlighter = new SelectionHighlighter(this.term);

    this.term.parser.registerOscHandler(9, (d) => {
      const r = parseOsc9(d);
      if (r?.kind === 'progress') {
        this.progress = { state: r.state, value: r.value };
        this.renderProgress();
        host.onProgress(this);
      } else if (r?.kind === 'cwd') {
        this.si.setCwd(r.path);
      } else if (r?.kind === 'notify') {
        host.onNotify(this, this.sequence || this.processName || 'Terminal', r.body);
      }
      return true;
    });
    // Minimal kitty keyboard protocol so TUIs (bubbletea: docker-agent) detect Shift+Enter.
    const kittyParam = (p: (number | number[])[], i: number, def: number): number => {
      const v = p[i];
      const n = Array.isArray(v) ? v[0] : v;
      return n === undefined || n < 0 ? def : n;
    };
    this.term.parser.registerCsiHandler({ prefix: '?', final: 'u' }, () => {
      this.term.input(`\x1b[?${this.kittyFlags()}u`, false);
      return true;
    });
    this.term.parser.registerCsiHandler({ prefix: '>', final: 'u' }, (p) => {
      if (this.kittyStack.length >= 64) {
        this.kittyStack.shift();
      }
      this.kittyStack.push(kittyParam(p, 0, 0) & KITTY_SUPPORTED);
      return true;
    });
    this.term.parser.registerCsiHandler({ prefix: '<', final: 'u' }, (p) => {
      this.kittyStack.splice(-Math.max(1, kittyParam(p, 0, 1)));
      return true;
    });
    this.term.parser.registerCsiHandler({ prefix: '=', final: 'u' }, (p) => {
      const flags = kittyParam(p, 0, 0) & KITTY_SUPPORTED;
      const mode = kittyParam(p, 1, 1);
      const cur = this.kittyFlags();
      const next = mode === 2 ? cur | flags : mode === 3 ? cur & ~flags : flags;
      if (this.kittyStack.length) {
        this.kittyStack[this.kittyStack.length - 1] = next;
      } else {
        this.kittyStack.push(next);
      }
      return true;
    });
    this.term.parser.registerOscHandler(777, (d) => {
      const r = parseOsc777(d);
      if (r) {
        host.onNotify(this, r.title || this.sequence || 'Terminal', r.body);
      }
      return true;
    });

    this.term.attachCustomKeyEventHandler((e) => {
      if (isPassthrough(e)) {
        return false;
      }
      // xterm.js sends a bare CR for Shift+Enter. With kitty disambiguation on, send CSI 13;2u;
      // otherwise ESC CR so legacy TUIs (Claude Code) can still insert a newline.
      if (e.key === 'Enter' && e.shiftKey && !e.ctrlKey && !e.altKey && !e.metaKey) {
        if (e.type === 'keydown') {
          e.preventDefault();
          this.term.input(this.kittyFlags() & 1 ? '\x1b[13;2u' : '\x1b\r');
        }
        return false;
      }
      return true;
    });
    this.term.onData((data) => {
      if (this.readOnly && !REPORT.test(data)) {
        this.flashReadOnly();
        return;
      }
      host.onInput(this, data);
    });
    this.term.onTitleChange((t) => {
      this.sequence = t;
      host.onMetaChange(this);
    });
    this.term.onBell(() => host.onBell(this));
    this.term.onSelectionChange(() => {
      if (config.copyOnSelection && this.term.hasSelection()) {
        clearTimeout(this.copyTimer);
        this.copyTimer = window.setTimeout(() => this.copy(), 50);
      }
      this.highlighter.schedule();
    });
    registerLinks(this.term, () => this.cwd);

    this.el.addEventListener('mousedown', () => host.onFocus(this), true);
    this.termEl.addEventListener('contextmenu', (ev) => {
      ev.preventDefault();
      // Right-click pastes; Shift/Ctrl + right-click opens the context menu.
      if (ev.shiftKey || ev.ctrlKey) {
        host.onContextMenu(this, ev);
      } else {
        host.onFocus(this);
        this.requestPaste();
      }
    });
    // Middle-click pastes; block the native middle-click (autoscroll / primary-selection paste).
    // Only paste if the press also started here: middle-click closing a tab/pane elsewhere
    // can leave this terminal under the cursor for the release.
    for (const type of ['mousedown', 'mouseup'] as const) {
      this.termEl.addEventListener(type, (ev) => {
        if (ev.button === 1) {
          ev.preventDefault();
          if (type === 'mousedown') {
            middleDownPane = this;
          }
        }
      });
    }
    this.termEl.addEventListener('auxclick', (ev) => {
      if (ev.button === 1) {
        ev.preventDefault();
        if (middleDownPane !== this) {
          return;
        }
        middleDownPane = undefined;
        host.onFocus(this);
        this.requestPaste();
      }
    });
    new ResizeObserver(() => this.scheduleFit()).observe(this.termEl);
  }

  get cwd(): string | undefined {
    return this.si.cwd ?? this.initialCwd;
  }

  /** Directory on a remote host (OSC 7 with a foreign host name), used to duplicate SSH / WSL panes. */
  get remoteCwd(): string | undefined {
    const h = this.si.cwdHost.toLowerCase();
    if (!this.si.cwd || !h || h === 'localhost' || h === config.hostname.toLowerCase()) {
      return undefined;
    }
    return this.si.cwd;
  }

  /** cwd reported by the host at spawn time. */
  initialCwd: string | undefined;

  private clipboardProvider(): IClipboardProvider {
    return {
      // Reading the clipboard from OSC 52 is denied (as in VS Code).
      readText: () => '',
      writeText: (_sel, text) => post({ type: 'copy', text }),
    };
  }

  /** Opens xterm into the attached element and spawns (or re-attaches) the PTY. */
  start(): void {
    if (this.started) {
      return;
    }
    this.started = true;
    this.term.open(this.termEl);
    this.term.textarea?.addEventListener('focus', () => this.host.onFocus(this));
    this.term.loadAddon(new ImageAddon());
    this.updateRenderer();
    // Cell size changes (font load, DPR, zoom) don't resize the element: refit on them too.
    (this.term as any)._core?._renderService?.onDimensionsChange?.(() => this.scheduleFit());
    this.fitNow();
    const live = this.spawnOpts.live;
    if (live) {
      if (live.buffer) {
        this.term.write(live.buffer);
      }
      this.cols = this.term.cols;
      this.rows = this.term.rows;
      post({ type: 'resize', id: this.id, cols: this.cols, rows: this.rows });
      return;
    }
    const { cwd, profile, remoteCwd, buffer } = this.spawnOpts;
    const revive = buffer ? this.spawnOpts.process : undefined;
    const spawn = () => {
      if (!this.exited) {
        post({ type: 'spawn', id: this.id, cols: this.term.cols, rows: this.term.rows, cwd, profile, remoteCwd, revive });
      }
    };
    if (!buffer) {
      spawn();
      return;
    }
    this.term.write(buffer, () => {
      // A fresh process starts below the restored content: full-width gray bar, like Windows Terminal.
      const nl = this.term.buffer.active.cursorX > 0 ? '\r\n' : '';
      this.term.write(`\x1b[0m${nl}\x1b[48;2;85;87;83;38;2;211;215;207m  [Restored ${formatRestoredDate(new Date())}]\x1b[K\x1b[0m\r\n`, spawn);
    });
  }

  /** Serialized scrollback when it changed since the last call. */
  takeBuffer(force = false): string | undefined {
    if (!this.started || (!this.dirty && !force)) {
      return undefined;
    }
    this.dirty = false;
    return this.serializer.serialize({ scrollback: SNAPSHOT_SCROLLBACK });
  }

  private updateRenderer(): void {
    const want = config.gpuAcceleration !== 'off';
    if (want && !this.webgl && this.term.element) {
      try {
        const webgl = new WebglAddon();
        webgl.onContextLoss(() => {
          webgl.dispose();
          this.webgl = undefined;
        });
        this.term.loadAddon(webgl);
        this.webgl = webgl;
      } catch {
        this.webgl = undefined;
      }
    } else if (!want && this.webgl) {
      this.webgl.dispose();
      this.webgl = undefined;
    }
  }

  applyConfig(): void {
    const opts = terminalOptions();
    for (const [k, v] of Object.entries(opts)) {
      if (k === 'allowProposedApi') {
        continue;
      }
      (this.term.options as Record<string, unknown>)[k] = v;
    }
    this.updateRenderer();
    this.si.refreshDecorations();
    this.refreshMarks();
    this.highlighter.schedule();
    this.scheduleFit();
  }

  applyTheme(): void {
    this.term.options.theme = terminalTheme();
    this.si.refreshDecorations();
    this.refreshMarks();
  }

  private kittyFlags(): number {
    return this.kittyStack[this.kittyStack.length - 1] ?? 0;
  }

  private fitQueued = false;

  scheduleFit(): void {
    if (this.fitQueued) {
      return;
    }
    this.fitQueued = true;
    requestAnimationFrame(() => {
      this.fitQueued = false;
      this.fitNow();
    });
  }

  private fitNow(): void {
    if (!this.term.element || this.termEl.offsetWidth === 0 || this.termEl.offsetHeight === 0 || this.exited) {
      return;
    }
    let dims;
    try {
      dims = this.fit.proposeDimensions();
    } catch {
      dims = undefined;
    }
    if (!dims || !(dims.cols > 0) || !(dims.rows > 0)) {
      // Renderer not measured yet (cell size 0): retry on a later frame.
      if (++this.fitRetries <= 60) {
        this.scheduleFit();
      }
      return;
    }
    this.fitRetries = 0;
    if (dims.cols !== this.term.cols || dims.rows !== this.term.rows) {
      this.term.resize(dims.cols, dims.rows);
    }
    if (this.term.cols !== this.cols || this.term.rows !== this.rows) {
      this.cols = this.term.cols;
      this.rows = this.term.rows;
      post({ type: 'resize', id: this.id, cols: this.cols, rows: this.rows });
    }
  }

  /**
   * Re-measures the cell size and rebuilds the glyph atlas: needed when the device pixel ratio
   * or the font changes behind xterm's back (webview moved to another window, late font load).
   */
  remeasure(): void {
    if (!this.term.element) {
      return;
    }
    const size = this.term.options.fontSize ?? config.fontSize;
    this.term.options.fontSize = size + 1;
    this.term.options.fontSize = size;
    this.term.clearTextureAtlas();
    this.term.refresh(0, this.term.rows - 1);
    this.scheduleFit();
  }

  focus(): void {
    this.term.focus();
  }

  copy(): void {
    const sel = this.term.getSelection();
    if (sel) {
      post({ type: 'copy', text: sel });
    }
  }

  requestPaste(): void {
    post({ type: 'requestPaste', id: this.id });
  }

  /** Pastes text (filtered), asking for confirmation on multi-line input like VS Code. */
  async paste(raw: string): Promise<void> {
    if (this.readOnly) {
      this.flashReadOnly();
      return;
    }
    if (!raw) {
      // No text on the clipboard (e.g. an image): forward a raw Ctrl+V like Windows Terminal,
      // so apps that read the clipboard themselves (Claude Code image paste) can handle it.
      this.term.input(this.kittyFlags() & 1 ? '\x1b[118;5u' : '\x16');
      return;
    }
    const text = filterPaste(raw, config.pasteFilters);
    if (!text) {
      return;
    }
    const lines = text.replace(/\r?\n$/, '').split(/\r?\n/).length;
    const mode = config.enableMultiLinePasteWarning;
    const warn = lines > 1 && (mode === 'always' || (mode === 'auto' && !this.term.modes.bracketedPasteMode));
    if (warn) {
      const ok = await request<boolean>((reqId) => ({ type: 'confirmPaste', reqId, lines }));
      if (!ok) {
        this.focus();
        return;
      }
    }
    this.term.paste(text);
    this.focus();
  }

  clear(): void {
    this.term.clear();
  }

  // ---------------------------------------------------------------- read-only, progress, title bar

  private flashReadOnly(): void {
    this.el.classList.remove('read-only-flash');
    void this.el.offsetWidth;
    this.el.classList.add('read-only-flash');
  }

  setReadOnly(v: boolean): void {
    this.readOnly = v;
    this.el.classList.toggle('read-only', v);
  }

  private renderProgress(): void {
    const { state, value } = this.progress;
    this.progressEl.className = `pane-progress state-${state}`;
    this.progressEl.style.width = state === 1 || state === 2 || state === 4 ? `${value}%` : '';
  }

  setTitleBar(visible: boolean, title: string, broadcast: boolean): void {
    this.el.classList.toggle('with-title', visible);
    if (!visible) {
      return;
    }
    const icon = this.titleEl.querySelector<HTMLElement>('.icon')!;
    icon.className = `icon codicon codicon-${this.icon ?? 'terminal'}`;
    const label = this.titleEl.querySelector<HTMLElement>('.label')!;
    if (label.contentEditable !== 'true') {
      label.textContent = title;
    }
    const badges = this.titleEl.querySelector<HTMLElement>('.badges')!;
    badges.replaceChildren(
      ...[this.readOnly && ['lock', 'Read-only'], broadcast && ['broadcast', 'Broadcasting input']]
        .filter((x): x is string[] => !!x)
        .map(([i, t]) => {
          const s = document.createElement('span');
          s.className = `codicon codicon-${i}`;
          s.title = t;
          return s;
        }),
    );
  }

  // ---------------------------------------------------------------- scroll marks

  private markColor(): string {
    return colorVar('--vscode-terminalOverviewRuler-findMatchForeground', '#d18616');
  }

  addMark(): void {
    const buf = this.term.buffer.active;
    const sel = this.term.getSelectionPosition();
    const line = sel ? sel.start.y : buf.baseY + buf.cursorY;
    const marker = this.term.registerMarker(line - (buf.baseY + buf.cursorY));
    if (!marker) {
      return;
    }
    const m: { marker: IMarker; deco?: IDecoration } = { marker };
    this.marks.push(m);
    marker.onDispose(() => {
      const i = this.marks.indexOf(m);
      if (i >= 0) {
        this.marks.splice(i, 1);
      }
    });
    this.decorateMark(m);
  }

  private decorateMark(m: { marker: IMarker; deco?: IDecoration }): void {
    m.deco?.dispose();
    m.deco = this.term.registerDecoration({ marker: m.marker, width: 1, overviewRulerOptions: { color: this.markColor(), position: 'right' } });
    m.deco?.onRender((el) => {
      el.className = 'xterm-decoration scroll-mark';
      el.style.setProperty('--mark-color', this.markColor());
    });
  }

  private refreshMarks(): void {
    this.marks.forEach((m) => this.decorateMark(m));
  }

  scrollToMark(dir: -1 | 1): void {
    const top = this.term.buffer.active.viewportY;
    const lines = this.marks.map((m) => m.marker.line).filter((l) => l >= 0).sort((a, b) => a - b);
    const target = dir < 0 ? [...lines].reverse().find((l) => l < top) : lines.find((l) => l > top);
    if (target !== undefined) {
      this.term.scrollToLine(target);
    }
  }

  clearMarks(): void {
    [...this.marks].forEach((m) => {
      m.deco?.dispose();
      m.marker.dispose();
    });
    this.marks.length = 0;
  }

  // ---------------------------------------------------------------- snapshots

  snapshot(live: boolean): PaneSnap {
    const s: PaneSnap = { kind: 'pane' };
    if (this.profile) s.profile = this.profile;
    const remote = this.remoteCwd;
    if (remote) {
      s.remoteCwd = remote;
    } else if (this.cwd) {
      s.cwd = this.cwd;
    }
    if (this.customTitle) s.title = this.customTitle;
    if (this.readOnly) s.readOnly = true;
    if (this.titleBar !== undefined) s.titleBar = this.titleBar;
    s.key = this.key;
    if (!this.exited && this.processName) s.process = this.processName;
    if (live && !this.exited) {
      s.cwd = this.cwd;
      s.live = {
        id: this.id,
        buffer: this.serializer.serialize({ scrollback: config.scrollback }),
        nonce: this.si.nonce,
        processName: this.processName,
        sequence: this.sequence,
        icon: this.icon,
        color: this.color,
      };
    }
    return s;
  }

  dispose(kill: boolean): void {
    if (kill && !this.exited) {
      post({ type: 'kill', id: this.id });
    }
    this.highlighter.dispose();
    this.si.dispose();
    this.term.dispose();
    this.el.remove();
  }
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function formatRestoredDate(d: Date): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${MONTHS[d.getMonth()]} ${d.getDate()} ${p(d.getHours())}:${p(d.getMinutes())}`;
}
