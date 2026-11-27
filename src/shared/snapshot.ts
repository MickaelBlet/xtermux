// Serializable layout snapshots (session restore, duplicate / restore closed tab, tab moves).

export interface PaneSnap {
  kind: 'pane';
  profile?: string;
  cwd?: string;
  /** Remote directory (OSC 7 with a foreign host) for SSH profiles. */
  remoteCwd?: string;
  title?: string;
  readOnly?: boolean;
  /** Per-pane title bar override (undefined: follow `xtermux.paneTitleBar`). */
  titleBar?: boolean;
  /** Stable key of the pane's saved scrollback (host buffer store). */
  key?: string;
  /** Serialized scrollback to replay before spawning (restore, undo close). */
  buffer?: string;
  /** Foreground process when saved (`xtermux.reviveCommands` lookup on restore). */
  process?: string;
  /** Live transfer only (tab moved to another window). */
  live?: {
    id: string;
    buffer: string;
    nonce: string;
    processName: string;
    sequence: string;
    icon?: string;
    color?: string;
  };
}

export interface SplitSnap {
  kind: 'split';
  dir: 'row' | 'col';
  ratio: number;
  a: NodeSnap;
  b: NodeSnap;
}

export type NodeSnap = PaneSnap | SplitSnap;

export interface TabSnap {
  root: NodeSnap;
  /** Index of the focused pane in leaf order. */
  focused: number;
  title?: string;
  icon?: string;
  color?: string;
  broadcast?: boolean;
}

export interface WindowSnap {
  version: 1;
  tabs: TabSnap[];
  active: number;
}

export function snapLeaves(n: NodeSnap): PaneSnap[] {
  return n.kind === 'pane' ? [n] : [...snapLeaves(n.a), ...snapLeaves(n.b)];
}

const str = (v: unknown): string | undefined => (typeof v === 'string' && v ? v : undefined);

function parseNode(v: unknown, depth: number): NodeSnap | undefined {
  if (!v || typeof v !== 'object' || depth > 32) {
    return undefined;
  }
  const o = v as Record<string, unknown>;
  if (o.kind === 'split') {
    const a = parseNode(o.a, depth + 1);
    const b = parseNode(o.b, depth + 1);
    if (!a || !b) {
      return a ?? b;
    }
    const ratio = typeof o.ratio === 'number' && o.ratio > 0.05 && o.ratio < 0.95 ? o.ratio : 0.5;
    return { kind: 'split', dir: o.dir === 'col' ? 'col' : 'row', ratio, a, b };
  }
  if (o.kind === 'pane') {
    const p: PaneSnap = { kind: 'pane' };
    const profile = str(o.profile);
    const cwd = str(o.cwd);
    const remoteCwd = str(o.remoteCwd);
    const title = str(o.title);
    if (profile) p.profile = profile;
    if (cwd) p.cwd = cwd;
    if (remoteCwd) p.remoteCwd = remoteCwd;
    if (title) p.title = title;
    if (o.readOnly === true) p.readOnly = true;
    if (typeof o.titleBar === 'boolean') p.titleBar = o.titleBar;
    const key = str(o.key);
    const buffer = str(o.buffer);
    if (key) p.key = key;
    if (buffer) p.buffer = buffer;
    const proc = str(o.process);
    if (proc) p.process = proc;
    return p;
  }
  return undefined;
}

export function parseTab(v: unknown): TabSnap | undefined {
  if (!v || typeof v !== 'object') {
    return undefined;
  }
  const o = v as Record<string, unknown>;
  const root = parseNode(o.root, 0);
  if (!root) {
    return undefined;
  }
  const count = snapLeaves(root).length;
  const focused = typeof o.focused === 'number' && o.focused >= 0 && o.focused < count ? Math.floor(o.focused) : 0;
  const t: TabSnap = { root, focused };
  const title = str(o.title);
  const icon = str(o.icon);
  const color = str(o.color);
  if (title) t.title = title;
  if (icon) t.icon = icon;
  if (color) t.color = color;
  if (o.broadcast === true) t.broadcast = true;
  return t;
}

/** Validates untrusted persisted state; drops live transfer data. */
export function parseWindowSnap(v: unknown): WindowSnap | undefined {
  if (!v || typeof v !== 'object') {
    return undefined;
  }
  const o = v as Record<string, unknown>;
  if (o.version !== 1 || !Array.isArray(o.tabs)) {
    return undefined;
  }
  const tabs = o.tabs.map(parseTab).filter((t): t is TabSnap => !!t);
  if (!tabs.length) {
    return undefined;
  }
  const active = typeof o.active === 'number' && o.active >= 0 && o.active < tabs.length ? Math.floor(o.active) : 0;
  return { version: 1, tabs, active };
}

/**
 * Gives every pane of the given windows a fresh buffer key (opening a session from elsewhere must not
 * share keys with panes already in this workspace) and returns their buffers under the new keys.
 */
export function rekeyWindows(windows: WindowSnap[], buffers: Record<string, string>, prefix: string): Record<string, string> {
  const out: Record<string, string> = {};
  let n = 0;
  for (const w of windows) {
    for (const t of w.tabs) {
      for (const l of snapLeaves(t.root)) {
        const old = l.key;
        l.key = `${prefix}${++n}`;
        delete l.buffer;
        if (old && typeof buffers[old] === 'string') out[l.key] = buffers[old];
      }
    }
  }
  return out;
}
