import * as vscode from 'vscode';
import { parseWindowSnap, snapLeaves, type WindowSnap } from './shared/snapshot';

export interface StoredWindow {
  snapshot: WindowSnap;
  newWindow: boolean;
}

export function readStored(v: unknown): StoredWindow[] {
  if (!Array.isArray(v)) {
    return [];
  }
  const out: StoredWindow[] = [];
  for (const w of v) {
    const snapshot = parseWindowSnap((w as StoredWindow | undefined)?.snapshot);
    if (snapshot) {
      out.push({ snapshot, newWindow: (w as StoredWindow).newWindow !== false });
    }
  }
  return out;
}

export interface SessionEntry {
  id: string;
  /** `auto`: saved automatically, one per Xtermux session; `workspace`: legacy per-workspace mirror. */
  kind: 'auto' | 'workspace' | 'named';
  name: string;
  /** Workspace folder / file the session was used in. */
  location?: string;
  savedAt: number;
  windows: StoredWindow[];
  /** JSON file holding the panes' scrollback by buffer key. */
  buffersFile: string;
}

/** Index of every workspace's session and of the named sessions, shared by all workspaces. */
const INDEX_KEY = 'xtermux.sessions';
const MAX_AUTO = 20;

function readIndex(v: unknown): SessionEntry[] {
  if (!Array.isArray(v)) {
    return [];
  }
  const out: SessionEntry[] = [];
  for (const e of v as Partial<SessionEntry>[]) {
    if (!e || typeof e.id !== 'string' || typeof e.name !== 'string' || typeof e.buffersFile !== 'string') {
      continue;
    }
    const windows = readStored(e.windows);
    if (!windows.length) {
      continue;
    }
    out.push({
      id: e.id,
      kind: e.kind === 'named' || e.kind === 'auto' ? e.kind : 'workspace',
      name: e.name,
      location: typeof e.location === 'string' ? e.location : undefined,
      savedAt: typeof e.savedAt === 'number' ? e.savedAt : 0,
      windows,
      buffersFile: e.buffersFile,
    });
  }
  return out;
}

/** Strips scrollback from snapshots: buffers live in files, not in globalState. */
function lean(windows: StoredWindow[]): StoredWindow[] {
  return windows.map((w) => {
    const snapshot = parseWindowSnap(JSON.parse(JSON.stringify(w.snapshot))) as WindowSnap;
    snapshot.tabs.forEach((t) => snapLeaves(t.root).forEach((l) => delete l.buffer));
    return { snapshot, newWindow: w.newWindow };
  });
}

/** Display name: generic name plus last use date for automatic sessions. */
export function sessionLabel(e: SessionEntry): string {
  return e.kind === 'auto' ? `Session ${new Date(e.savedAt).toLocaleString()}` : e.name;
}

export class SessionStore {
  /** Legacy per-workspace mirror of this workspace (replaced by automatic sessions). */
  private readonly legacyId: string;

  constructor(private readonly ctx: vscode.ExtensionContext) {
    const ws = vscode.workspace.workspaceFile ?? vscode.workspace.workspaceFolders?.[0]?.uri;
    this.legacyId = `ws:${ws?.toString() ?? 'empty'}`;
  }

  private get index(): SessionEntry[] {
    return readIndex(this.ctx.globalState.get(INDEX_KEY));
  }

  private async write(entries: SessionEntry[]): Promise<void> {
    await this.ctx.globalState.update(INDEX_KEY, entries);
  }

  private file(name: string, auto = false): vscode.Uri {
    return vscode.Uri.joinPath(this.ctx.globalStorageUri, 'sessions', ...(auto ? ['auto'] : []), `${encodeURIComponent(name)}.json`);
  }

  private async writeBuffers(file: vscode.Uri, buffers: Record<string, string>): Promise<void> {
    await vscode.workspace.fs.createDirectory(vscode.Uri.joinPath(file, '..'));
    await vscode.workspace.fs.writeFile(file, Buffer.from(JSON.stringify(buffers), 'utf8'));
  }

  private async deleteFile(entry: SessionEntry): Promise<void> {
    if (entry.kind !== 'workspace') {
      await Promise.resolve(vscode.workspace.fs.delete(vscode.Uri.parse(entry.buffersFile))).catch(() => undefined);
    }
  }

  /** Records an automatic session (last use = now); keeps the most recent ones. */
  async saveAuto(id: string, windows: StoredWindow[], buffers: Record<string, string>): Promise<void> {
    const ws = vscode.workspace.workspaceFile ?? vscode.workspace.workspaceFolders?.[0]?.uri;
    const file = this.file(id.replace(/^auto:/, ''), true);
    await this.writeBuffers(file, buffers);
    const entry: SessionEntry = {
      id,
      kind: 'auto',
      name: 'Session',
      location: ws ? (ws.scheme === 'file' ? ws.fsPath : ws.toString()) : undefined,
      savedAt: Date.now(),
      windows: lean(windows),
      buffersFile: file.toString(),
    };
    const rest = this.index.filter((e) => e.id !== id && e.id !== this.legacyId);
    const autos = [entry, ...rest.filter((e) => e.kind === 'auto')].sort((a, b) => b.savedAt - a.savedAt);
    await this.write([...autos.slice(0, MAX_AUTO), ...rest.filter((e) => e.kind !== 'auto')]);
    await Promise.all(autos.slice(MAX_AUTO).map((e) => this.deleteFile(e)));
  }

  /** Named sessions first (by name), then automatic / workspace sessions (most recent first); `exclude`: the running session. */
  list(exclude?: string): SessionEntry[] {
    const all = this.index.filter((e) => e.id !== exclude && e.id !== this.legacyId);
    return [
      ...all.filter((e) => e.kind === 'named').sort((a, b) => a.name.localeCompare(b.name)),
      ...all.filter((e) => e.kind !== 'named').sort((a, b) => b.savedAt - a.savedAt),
    ];
  }

  namedId(name: string): string {
    return `named:${name}`;
  }

  async saveNamed(name: string, windows: StoredWindow[], buffers: Record<string, string>): Promise<void> {
    const id = this.namedId(name);
    const file = this.file(name);
    await this.writeBuffers(file, buffers);
    const entry: SessionEntry = { id, kind: 'named', name, savedAt: Date.now(), windows: lean(windows), buffersFile: file.toString() };
    await this.write([...this.index.filter((e) => e.id !== id), entry]);
  }

  async delete(entry: SessionEntry): Promise<void> {
    await this.write(this.index.filter((e) => e.id !== entry.id));
    await this.deleteFile(entry);
  }

  /** Fresh copy of the entry's windows and its scrollback (missing file: no scrollback). */
  async load(entry: SessionEntry): Promise<{ windows: StoredWindow[]; buffers: Record<string, string> }> {
    const buffers: Record<string, string> = {};
    try {
      const v: unknown = JSON.parse(Buffer.from(await vscode.workspace.fs.readFile(vscode.Uri.parse(entry.buffersFile))).toString('utf8'));
      if (v && typeof v === 'object') {
        for (const [k, b] of Object.entries(v)) {
          if (typeof b === 'string') buffers[k] = b;
        }
      }
    } catch {
      // Best effort: layout without scrollback.
    }
    return { windows: readStored(JSON.parse(JSON.stringify(entry.windows))), buffers };
  }
}
