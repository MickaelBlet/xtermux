import * as crypto from 'crypto';
import * as path from 'path';
import * as vscode from 'vscode';
import { buildEnv, remoteCwdArgs, resolveCwd, resolveProfile } from './profiles';
import { getInjection } from './shellIntegration';

/** Minimal subset of node-pty's API that we use. */
interface IPty {
  readonly process: string;
  onData(cb: (data: string) => void): { dispose(): void };
  onExit(cb: (e: { exitCode: number; signal?: number }) => void): { dispose(): void };
  write(data: string): void;
  resize(cols: number, rows: number): void;
  kill(signal?: string): void;
}

interface NodePty {
  spawn(
    file: string,
    args: string[],
    opts: { name: string; cols: number; rows: number; cwd: string; env: NodeJS.ProcessEnv; useConpty?: boolean },
  ): IPty;
}

let cached: NodePty | undefined;

/** Loads the node-pty build shipped with VS Code (no native module in the vsix). */
function loadNodePty(): NodePty {
  if (cached) {
    return cached;
  }
  const candidates = [
    path.join(vscode.env.appRoot, 'node_modules', 'node-pty'),
    path.join(vscode.env.appRoot, 'node_modules.asar.unpacked', 'node-pty'),
    path.join(vscode.env.appRoot, 'node_modules.asar', 'node-pty'),
  ];
  const errors: string[] = [];
  for (const p of candidates) {
    try {
      // eslint-disable-next-line @typescript-eslint/no-var-requires
      cached = require(p) as NodePty;
      return cached;
    } catch (e) {
      errors.push(`${p}: ${(e as Error).message}`);
    }
  }
  throw new Error(`Cannot load node-pty from VS Code install.\n${errors.join('\n')}`);
}

export interface PtyEvents {
  onData(id: string, data: string): void;
  onExit(id: string, code: number): void;
  onProcessName(id: string, name: string): void;
}

export interface SpawnResult {
  profile: string;
  icon?: string;
  color?: string;
  nonce: string;
  cwd: string;
}

interface Entry {
  pty: IPty;
  processName: string;
}

/** Owns every PTY of every Xtermux window, keyed by webview-assigned (globally unique) ids. */
export class PtyHost implements vscode.Disposable {
  private readonly ptys = new Map<string, Entry>();
  private readonly poll: NodeJS.Timeout;

  constructor(private readonly events: PtyEvents) {
    this.poll = setInterval(() => this.pollProcessNames(), 1000);
  }

  spawn(
    id: string,
    cols: number,
    rows: number,
    opts: { cwd?: string; profile?: string; remoteCwd?: string; revive?: string; shellIntegration: boolean },
  ): SpawnResult | undefined {
    if (this.ptys.has(id)) {
      return undefined;
    }
    const profile = resolveProfile(opts.profile);
    const nonce = crypto.randomUUID();
    const injection = opts.shellIntegration ? getInjection(profile.path, profile.args, nonce) : undefined;
    const env = buildEnv({
      ...profile.env,
      TERM: 'xterm-256color',
      COLORTERM: 'truecolor',
      TERM_PROGRAM: 'vscode',
      TERM_PROGRAM_VERSION: vscode.version,
      ...(injection?.env ?? {}),
    });
    const cwd = resolveCwd(opts.cwd);
    const remoteArgs = opts.remoteCwd ? remoteCwdArgs(profile, opts.remoteCwd) : undefined;
    const pty = loadNodePty().spawn(profile.path, remoteArgs ?? injection?.args ?? profile.args, {
      name: 'xterm-256color',
      cols: Math.max(cols, 2),
      rows: Math.max(rows, 1),
      cwd,
      env,
    });
    const entry: Entry = { pty, processName: '' };
    this.ptys.set(id, entry);
    // Typed once the shell has printed something, so it lands in its line editor.
    let revive = opts.revive;
    pty.onData((d) => {
      this.events.onData(id, d);
      if (revive) {
        const cmd = revive;
        revive = undefined;
        setTimeout(() => this.write(id, `${cmd}\r`), 100);
      }
    });
    pty.onExit(({ exitCode }) => {
      if (this.ptys.get(id) === entry) {
        this.ptys.delete(id);
      }
      this.events.onExit(id, exitCode);
    });
    this.reportProcessName(id, entry);
    return { profile: profile.name, icon: profile.icon, color: profile.color, nonce, cwd };
  }

  private reportProcessName(id: string, e: Entry): void {
    let name: string;
    try {
      name = path.basename(e.pty.process || '');
    } catch {
      return;
    }
    if (name && name !== e.processName) {
      e.processName = name;
      this.events.onProcessName(id, name);
    }
  }

  private pollProcessNames(): void {
    for (const [id, e] of this.ptys) {
      this.reportProcessName(id, e);
    }
  }

  has(id: string): boolean {
    return this.ptys.has(id);
  }

  write(id: string, data: string): void {
    this.ptys.get(id)?.pty.write(data);
  }

  resize(id: string, cols: number, rows: number): void {
    if (cols > 0 && rows > 0) {
      try {
        this.ptys.get(id)?.pty.resize(cols, rows);
      } catch {
        // PTY may already be gone.
      }
    }
  }

  kill(id: string): void {
    const e = this.ptys.get(id);
    this.ptys.delete(id);
    try {
      e?.pty.kill();
    } catch {
      // Already exited.
    }
  }

  dispose(): void {
    clearInterval(this.poll);
    for (const id of [...this.ptys.keys()]) {
      this.kill(id);
    }
  }
}
