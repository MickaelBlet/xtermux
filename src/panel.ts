import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import * as vscode from 'vscode';
import { clampWidth, readConfig, reviveCommand } from './config';
import { History } from './history';
import { onBindingsChanged } from './keymap';
import { openLink, resolveLinks } from './links';
import { PtyHost } from './ptyHost';
import { type FromWebview, type QuickPickItemMsg, SETTING_KEYS, type TabSummary, type ToWebview } from './shared/protocol';
import { parseWindowSnap, rekeyWindows, snapLeaves, type TabSnap, type WindowSnap } from './shared/snapshot';
import { readStored, type SessionEntry, sessionLabel, SessionStore, type StoredWindow } from './sessions';

export const VIEW_TYPE = 'xtermux';

function nonce(): string {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  let s = '';
  for (let i = 0; i < 32; i++) {
    s += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return s;
}

/** Host-side session (workspaceState): VS Code's own webview revival is unreliable in auxiliary windows. */
const SESSION_KEY = 'xtermux.windows';
/** Id of the running automatic session (kept across restarts while its windows are restored). */
const AUTO_KEY = 'xtermux.autoSession';

/** Pane scrollback by buffer key, in a file: too large for workspaceState. */
class BufferStore {
  private data: Record<string, string> = {};
  readonly file: vscode.Uri;
  private timer: NodeJS.Timeout | undefined;
  readonly ready: Promise<void>;

  constructor(ctx: vscode.ExtensionContext) {
    const dir = ctx.storageUri ?? ctx.globalStorageUri;
    this.file = vscode.Uri.joinPath(dir, 'buffers.json');
    this.ready = Promise.resolve(vscode.workspace.fs.readFile(this.file)).then(
      (bytes) => {
        const v: unknown = JSON.parse(Buffer.from(bytes).toString('utf8'));
        if (v && typeof v === 'object') {
          for (const [k, b] of Object.entries(v)) {
            if (typeof b === 'string') this.data[k] = b;
          }
        }
      },
      () => undefined,
    ).catch(() => undefined);
  }

  get(key: string | undefined): string | undefined {
    return key ? this.data[key] : undefined;
  }

  merge(buffers: Record<string, string>): void {
    for (const [k, b] of Object.entries(buffers)) {
      if (typeof b === 'string') this.data[k] = b;
    }
    this.schedule();
  }

  /** Drops buffers of panes no longer in any window. */
  retain(keys: Set<string>): void {
    let changed = false;
    for (const k of Object.keys(this.data)) {
      if (!keys.has(k)) {
        delete this.data[k];
        changed = true;
      }
    }
    if (changed) this.schedule();
  }

  private schedule(): void {
    if (!this.timer) {
      this.timer = setTimeout(() => void this.flush(), 2000);
    }
  }

  async flush(): Promise<void> {
    clearTimeout(this.timer);
    this.timer = undefined;
    const dir = vscode.Uri.joinPath(this.file, '..');
    try {
      await vscode.workspace.fs.createDirectory(dir);
      await vscode.workspace.fs.writeFile(this.file, Buffer.from(JSON.stringify(this.data), 'utf8'));
    } catch {
      // Best effort: a missing buffer only means an empty restored pane.
    }
  }
}

const restoreEnabled = () => vscode.workspace.getConfiguration('xtermux').get<boolean>('restoreSession', true);

interface Held {
  data: string;
  exit?: number;
  name?: string;
}

/** Owns every Xtermux window, the shared PTY host and PTY → window routing. */
export class Manager implements vscode.Disposable {
  readonly panels: XtermuxPanel[] = [];
  last: XtermuxPanel | undefined;
  readonly history: History;
  readonly pty: PtyHost;
  private readonly route = new Map<string, XtermuxPanel>();
  /** Output of PTYs whose tab is moving between windows. */
  private readonly held = new Map<string, Held>();
  private readonly subs: vscode.Disposable[] = [];
  /** Windows to reopen at startup (read before any panel saves over them). */
  private readonly toRestore: StoredWindow[];
  /** Stored windows already taken over by panels revived by VS Code. */
  private revivedCount = 0;
  private restored = false;
  private restoredCount = 0;
  private restoreTimer: NodeJS.Timeout | undefined;
  private saveTimer: NodeJS.Timeout | undefined;
  private autoTimer: NodeJS.Timeout | undefined;
  private autoId: string | undefined;
  private disposing = false;
  readonly buffers: BufferStore;
  readonly sessions: SessionStore;

  constructor(readonly ctx: vscode.ExtensionContext) {
    this.history = new History(ctx.globalState);
    this.buffers = new BufferStore(ctx);
    this.sessions = new SessionStore(ctx);
    this.toRestore = readStored(ctx.workspaceState.get(SESSION_KEY));
    const autoId = ctx.workspaceState.get<string>(AUTO_KEY);
    this.autoId = typeof autoId === 'string' && this.toRestore.length && restoreEnabled() ? autoId : undefined;
    this.pty = new PtyHost({
      onData: (id, data) => {
        const h = this.held.get(id);
        if (h) {
          h.data += data;
        } else {
          this.route.get(id)?.queueOutput(id, data);
        }
      },
      onExit: (id, code) => {
        const h = this.held.get(id);
        if (h) {
          h.exit = code;
          return;
        }
        this.route.get(id)?.ptyExited(id, code);
        this.route.delete(id);
      },
      onProcessName: (id, name) => {
        const h = this.held.get(id);
        if (h) {
          h.name = name;
        } else {
          this.route.get(id)?.post({ type: 'processName', id, name });
        }
      },
    });
    const pushConfig = () => this.panels.forEach((p) => p.pushConfig());
    this.subs.push(
      this.pty,
      vscode.window.registerWebviewPanelSerializer(VIEW_TYPE, {
        deserializeWebviewPanel: async (panel, state) => this.revive(panel, state),
      }),
      vscode.workspace.onDidChangeConfiguration((e) => {
        if (e.affectsConfiguration('xtermux') || e.affectsConfiguration('terminal.integrated') || e.affectsConfiguration('editor.fontFamily')) {
          pushConfig();
        }
      }),
      onBindingsChanged(pushConfig),
    );
    // Let VS Code finish restoring editors (and revive old panels) before opening windows.
    this.restoreTimer = setTimeout(() => void this.restoreWindows(), 1000);
  }

  /** Revived panels are kept (no window close/reopen) and take over the next stored window, or their own state. */
  private async revive(panel: vscode.WebviewPanel, state: unknown): Promise<void> {
    const snap = parseWindowSnap(state);
    let w: StoredWindow | undefined;
    if (!this.restored) {
      w = this.toRestore.length ? this.toRestore[this.revivedCount] : snap && { snapshot: snap, newWindow: true };
      if (w) {
        this.revivedCount++;
      }
    } else if (snap && !this.restoredCount) {
      this.restoredCount++;
      w = { snapshot: snap, newWindow: true };
    }
    if (!w || this.disposing) {
      panel.dispose();
      return;
    }
    panel.webview.options = this.options();
    await this.attach(panel, w.newWindow, undefined, w.snapshot);
    this.saveSession();
  }

  private async restoreWindows(): Promise<void> {
    this.restoreTimer = undefined;
    await this.buffers.ready;
    this.restored = true;
    const list = this.toRestore.slice(this.revivedCount);
    this.restoredCount = this.revivedCount + list.length;
    for (const w of list) {
      if (this.disposing) {
        return;
      }
      await this.create(w.newWindow, undefined, w.snapshot);
    }
    this.saveSession();
  }

  /** Persists every window's layout; removals are delayed so shutdown closing windows doesn't erase the session. */
  saveSession(delay = 0): void {
    if (this.disposing) {
      return;
    }
    clearTimeout(this.saveTimer);
    this.saveTimer = setTimeout(() => {
      this.saveTimer = undefined;
      if (this.disposing || !this.restored) {
        return;
      }
      const windows: StoredWindow[] = this.panels.flatMap((p) => (p.snapshot ? [{ snapshot: p.snapshot, newWindow: p.newWindow }] : []));
      void this.ctx.workspaceState.update(SESSION_KEY, windows);
      this.scheduleAuto();
      const keys = new Set<string>();
      if (restoreEnabled()) {
        windows.forEach((w) => w.snapshot.tabs.forEach((t) => snapLeaves(t.root).forEach((l) => l.key && keys.add(l.key))));
      }
      // A window that has not reported its layout yet still owns its restored buffers.
      if (this.panels.every((p) => p.snapshot)) {
        this.buffers.retain(keys);
      }
    }, delay);
  }

  /** Debounced automatic save of the running session. */
  scheduleAuto(): void {
    if (!this.autoTimer && !this.disposing) {
      this.autoTimer = setTimeout(() => void this.saveAuto(), 3000);
    }
  }

  /** Saves the running session under a generic name dated by its last use; no window left: the session ends. */
  private async saveAuto(): Promise<void> {
    clearTimeout(this.autoTimer);
    this.autoTimer = undefined;
    if (!this.restored) {
      return;
    }
    const windows: StoredWindow[] = this.panels.flatMap((p) => (p.snapshot ? [{ snapshot: p.snapshot, newWindow: p.newWindow }] : []));
    if (!windows.length) {
      if (!this.panels.length && this.autoId) {
        this.autoId = undefined;
        await this.ctx.workspaceState.update(AUTO_KEY, undefined);
      }
      return;
    }
    if (!this.autoId) {
      this.autoId = `auto:${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
      await this.ctx.workspaceState.update(AUTO_KEY, this.autoId);
    }
    await this.buffers.ready;
    await this.sessions.saveAuto(this.autoId, windows, this.collectBuffers(windows));
  }

  private collectBuffers(windows: StoredWindow[]): Record<string, string> {
    const buffers: Record<string, string> = {};
    windows.forEach((w) =>
      w.snapshot.tabs.forEach((t) =>
        snapLeaves(t.root).forEach((l) => {
          const b = this.buffers.get(l.key);
          if (l.key && b) buffers[l.key] = b;
        }),
      ),
    );
    return buffers;
  }

  private nextIndex(): number {
    let i = 1;
    while (this.panels.some((p) => p.index === i)) {
      i++;
    }
    return i;
  }

  /** Reveals the last used window, or creates one. */
  async open(newWindow: boolean): Promise<XtermuxPanel> {
    const p = this.last ?? this.panels[0];
    if (p) {
      p.reveal();
      return p;
    }
    return this.create(newWindow);
  }

  async create(newWindow: boolean, adopt?: TabSnap, restore?: WindowSnap, force = false): Promise<XtermuxPanel> {
    const panel = vscode.window.createWebviewPanel(VIEW_TYPE, 'Xtermux', { viewColumn: vscode.ViewColumn.Active, preserveFocus: false }, this.options());
    const p = await this.attach(panel, newWindow, adopt, restore, force);
    if (newWindow) {
      await vscode.commands.executeCommand('workbench.action.moveEditorToNewWindow');
      // "Turn On Compact Mode" on the new auxiliary window; ignore on VS Code versions without it.
      await vscode.commands.executeCommand('workbench.action.enableCompactAuxiliaryWindow').then(undefined, () => undefined);
    }
    return p;
  }

  private async attach(panel: vscode.WebviewPanel, newWindow: boolean, adopt?: TabSnap, restore?: WindowSnap, force = false): Promise<XtermuxPanel> {
    if (restore && (restoreEnabled() || force)) {
      await this.buffers.ready;
      restore.tabs.forEach((t) => snapLeaves(t.root).forEach((l) => (l.buffer = this.buffers.get(l.key))));
    }
    const p = new XtermuxPanel(this, panel, this.nextIndex(), restore, adopt, newWindow, force);
    this.register(p);
    return p;
  }

  private options(): vscode.WebviewPanelOptions & vscode.WebviewOptions {
    return { enableScripts: true, retainContextWhenHidden: true, localResourceRoots: [vscode.Uri.joinPath(this.ctx.extensionUri, 'media')] };
  }

  private register(p: XtermuxPanel): void {
    this.panels.push(p);
    this.last = p;
  }

  unregister(p: XtermuxPanel): void {
    const i = this.panels.indexOf(p);
    if (i >= 0) {
      this.panels.splice(i, 1);
    }
    if (this.last === p) {
      this.last = this.panels[this.panels.length - 1];
    }
    for (const [id, owner] of [...this.route]) {
      if (owner === p) {
        this.route.delete(id);
        this.pty.kill(id);
      }
    }
    this.saveSession(2000);
  }

  setRoute(id: string, p: XtermuxPanel): void {
    this.route.set(id, p);
  }

  dropRoute(id: string): void {
    this.route.delete(id);
  }

  /** Sends a webview action to the last focused window (opening one when needed). */
  async sendAction(name: string, args?: unknown): Promise<void> {
    const p = this.last ?? this.panels[0] ?? (await this.create(true));
    p.action(name, args);
  }

  /** Moves a detached tab (live PTYs) to another window. */
  async transfer(from: XtermuxPanel, tab: TabSnap, target: string): Promise<void> {
    from.flush();
    for (const leaf of snapLeaves(tab.root)) {
      if (leaf.live) {
        this.route.delete(leaf.live.id);
        this.held.set(leaf.live.id, { data: '' });
      }
    }
    const dest = target === 'new' ? undefined : this.panels.find((p) => p.key === target && p !== from);
    if (dest) {
      dest.adopt(tab);
      dest.reveal();
    } else {
      await this.create(true, tab);
    }
  }

  adopted(p: XtermuxPanel, ids: string[]): void {
    for (const id of ids) {
      const h = this.held.get(id);
      this.held.delete(id);
      if (!h) {
        continue;
      }
      if (h.exit === undefined) {
        this.route.set(id, p);
      }
      if (h.data) {
        p.queueOutput(id, h.data);
      }
      if (h.name) {
        p.post({ type: 'processName', id, name: h.name });
      }
      if (h.exit !== undefined) {
        p.ptyExited(id, h.exit);
      }
    }
  }

  /** Quick pick over the panes of every window. */
  async searchTabs(): Promise<void> {
    type Item = vscode.QuickPickItem & { panel?: XtermuxPanel; pane?: string };
    const items: Item[] = [];
    for (const p of this.panels) {
      if (this.panels.length > 1) {
        items.push({ label: p.label, kind: vscode.QuickPickItemKind.Separator });
      }
      for (const t of p.tabs) {
        for (const pane of t.panes) {
          items.push({
            label: `$(${t.icon ?? 'terminal'}) ${t.title}`,
            description: t.panes.length > 1 ? pane.title : t.description,
            detail: pane.cwd,
            panel: p,
            pane: pane.id,
          });
        }
      }
    }
    const pick = await vscode.window.showQuickPick(items, { placeHolder: 'Search Xtermux tabs', matchOnDescription: true, matchOnDetail: true });
    if (pick?.panel && pick.pane) {
      pick.panel.reveal();
      pick.panel.action('focusPane', { id: pick.pane });
    }
  }

  /** Saves every window (layout + scrollback) under a name, openable from any workspace. */
  async saveSessionAs(): Promise<void> {
    const windows: StoredWindow[] = this.panels.flatMap((p) => (p.snapshot ? [{ snapshot: p.snapshot, newWindow: p.newWindow }] : []));
    if (!windows.length) {
      void vscode.window.showInformationMessage('Xtermux: no window to save.');
      return;
    }
    const name = (
      await vscode.window.showInputBox({ prompt: 'Session name', value: vscode.workspace.name ?? 'Session', validateInput: (v) => (v.trim() ? undefined : 'Name required') })
    )?.trim();
    if (!name) {
      return;
    }
    if (this.sessions.list().some((e) => e.id === this.sessions.namedId(name))) {
      const ok = await vscode.window.showWarningMessage(`Session "${name}" exists. Overwrite?`, { modal: true }, 'Overwrite');
      if (!ok) {
        return;
      }
    }
    await this.buffers.ready;
    const buffers = this.collectBuffers(windows);
    await this.sessions.saveNamed(name, windows, buffers);
    void vscode.window.showInformationMessage(`Xtermux: session "${name}" saved.`);
  }

  /** Opens a named session or another workspace's session as additional windows. */
  async openSession(): Promise<void> {
    type Item = vscode.QuickPickItem & { entry?: SessionEntry };
    const del: vscode.QuickInputButton = { iconPath: new vscode.ThemeIcon('trash'), tooltip: 'Delete' };
    const qp = vscode.window.createQuickPick<Item>();
    qp.placeholder = 'Open Xtermux session';
    qp.matchOnDescription = true;
    const fill = () => {
      const items: Item[] = [];
      let kind: string | undefined;
      for (const e of this.sessions.list(this.autoId)) {
        const group = e.kind === 'named' ? 'named' : 'recent';
        if (group !== kind) {
          kind = group;
          items.push({ label: kind === 'named' ? 'Saved sessions' : 'Recent sessions', kind: vscode.QuickPickItemKind.Separator });
        }
        const tabs = e.windows.reduce((n, w) => n + w.snapshot.tabs.length, 0);
        items.push({
          label: `$(${e.kind === 'named' ? 'save' : e.kind === 'auto' ? 'history' : 'folder'}) ${e.kind === 'workspace' ? e.name : sessionLabel(e)}`,
          description: e.location,
          detail: `${e.windows.length} window${e.windows.length > 1 ? 's' : ''} · ${tabs} tab${tabs > 1 ? 's' : ''}${e.kind === 'auto' ? '' : ` · ${new Date(e.savedAt).toLocaleString()}`}`,
          buttons: [del],
          entry: e,
        });
      }
      qp.items = items;
      if (!items.length) {
        qp.placeholder = 'No other session';
      }
    };
    fill();
    const entry = await new Promise<SessionEntry | undefined>((resolve) => {
      qp.onDidTriggerItemButton(async (ev) => {
        const e = ev.item.entry;
        if (!e) return;
        qp.ignoreFocusOut = true;
        const ok = await vscode.window.showWarningMessage(`Delete session "${sessionLabel(e)}"?`, { modal: true }, 'Delete');
        qp.ignoreFocusOut = false;
        if (ok) {
          await this.sessions.delete(e);
          fill();
        }
        qp.show();
      });
      qp.onDidAccept(() => {
        resolve(qp.selectedItems[0]?.entry);
        qp.hide();
      });
      qp.onDidHide(() => {
        resolve(undefined);
        qp.dispose();
      });
      qp.show();
    });
    if (!entry) {
      return;
    }
    const { windows, buffers } = await this.sessions.load(entry);
    await this.buffers.ready;
    this.buffers.merge(rekeyWindows(windows.map((w) => w.snapshot), buffers, `s${Date.now().toString(36)}-`));
    for (const w of windows) {
      if (this.disposing) {
        return;
      }
      await this.create(w.newWindow, undefined, w.snapshot, true);
    }
    this.saveSession();
  }

  dispose(): void {
    if (this.autoTimer) {
      void this.saveAuto();
    }
    this.disposing = true;
    clearTimeout(this.restoreTimer);
    clearTimeout(this.saveTimer);
    void this.buffers.flush();
    [...this.panels].forEach((p) => p.dispose());
    this.subs.forEach((d) => d.dispose());
  }
}

/** One Xtermux webview (editor tab or auxiliary window). */
export class XtermuxPanel implements vscode.Disposable {
  readonly key: string;
  tabs: TabSummary[] = [];
  /** Last layout reported by the webview (host-side session restore). */
  snapshot: WindowSnap | undefined;
  private ready = false;
  private readonly queue: ToWebview[] = [];
  private readonly subs: vscode.Disposable[] = [];
  private readonly pending = new Map<string, string>();
  private flushTimer: NodeJS.Timeout | undefined;
  private disposed = false;
  /** Status bar progress for OSC 9;4: `end` resolves the running withProgress task. */
  private progress: { report: (message: string) => void; end: () => void } | undefined;

  constructor(
    private readonly m: Manager,
    private readonly panel: vscode.WebviewPanel,
    readonly index: number,
    private restoreState: WindowSnap | undefined,
    private adoptFirst?: TabSnap,
    readonly newWindow = true,
    private readonly forceRestore = false,
  ) {
    this.key = `w${index}-${Date.now().toString(36)}`;
    const media = vscode.Uri.joinPath(m.ctx.extensionUri, 'media');
    panel.iconPath = {
      light: vscode.Uri.joinPath(media, 'terminal-light.svg'),
      dark: vscode.Uri.joinPath(media, 'terminal-dark.svg'),
    };
    panel.title = this.label;
    panel.webview.html = this.html();
    this.subs.push(
      panel.webview.onDidReceiveMessage((msg: FromWebview) => this.onMessage(msg)),
      panel.onDidChangeViewState((e) => {
        if (e.webviewPanel.active) {
          m.last = this;
        }
      }),
    );
    panel.onDidDispose(() => this.dispose(), undefined, this.subs);
  }

  get label(): string {
    return this.index === 1 ? 'Xtermux' : `Xtermux ${this.index}`;
  }

  reveal(): void {
    this.panel.reveal(undefined, false);
  }

  /** Posts now, or once the webview is ready. */
  post(msg: ToWebview): void {
    if (!this.ready && msg.type !== 'config') {
      this.queue.push(msg);
      return;
    }
    void this.panel.webview.postMessage(msg);
  }

  pushConfig(): void {
    if (this.ready) {
      this.post({ type: 'config', ...readConfig() });
    }
  }

  action(name: string, args?: unknown): void {
    this.post({ type: 'action', name, args });
  }

  adopt(tab: TabSnap): void {
    this.post({ type: 'adoptTab', tab });
  }

  ptyExited(id: string, code: number): void {
    this.flush();
    this.post({ type: 'exit', id, code });
  }

  private respond(reqId: number, value: unknown): void {
    this.post({ type: 'response', reqId, value });
  }

  private onMessage(msg: FromWebview): void {
    switch (msg.type) {
      case 'ready': {
        this.ready = true;
        void this.panel.webview.postMessage({ type: 'config', ...readConfig() } satisfies ToWebview);
        if (this.adoptFirst) {
          void this.panel.webview.postMessage({ type: 'adoptTab', tab: this.adoptFirst } satisfies ToWebview);
          this.adoptFirst = undefined;
        } else {
          void this.panel.webview.postMessage({ type: 'restore', snapshot: this.restoreState, force: this.forceRestore || undefined } satisfies ToWebview);
        }
        this.restoreState = undefined;
        for (const q of this.queue.splice(0)) {
          void this.panel.webview.postMessage(q);
        }
        break;
      }
      case 'focused':
        this.m.last = this;
        break;
      case 'spawn':
        try {
          this.m.setRoute(msg.id, this);
          const r = this.m.pty.spawn(msg.id, msg.cols, msg.rows, {
            cwd: msg.cwd,
            profile: msg.profile,
            remoteCwd: msg.remoteCwd,
            revive: reviveCommand(msg.revive),
            shellIntegration: readConfig().shellIntegration,
          });
          if (r) {
            this.post({ type: 'spawned', id: msg.id, ...r });
          }
        } catch (e) {
          this.m.dropRoute(msg.id);
          vscode.window.showErrorMessage(`Xtermux: ${(e as Error).message}`);
          this.post({ type: 'exit', id: msg.id, code: -1 });
        }
        break;
      case 'input':
        this.m.pty.write(msg.id, msg.data);
        break;
      case 'resize':
        this.m.pty.resize(msg.id, msg.cols, msg.rows);
        break;
      case 'kill':
        this.m.dropRoute(msg.id);
        this.m.pty.kill(msg.id);
        break;
      case 'copy':
        void vscode.env.clipboard.writeText(msg.text);
        break;
      case 'requestPaste':
        void vscode.env.clipboard.readText().then((text) => this.post({ type: 'paste', id: msg.id, text }));
        break;
      case 'confirmPaste':
        void vscode.window
          .showWarningMessage(`Paste ${msg.lines} lines into the terminal?`, { modal: true }, 'Paste')
          .then((r) => this.post({ type: 'pasteConfirmed', reqId: msg.reqId, ok: r === 'Paste' }));
        break;
      case 'resolveLinks':
        this.post({ type: 'linksResolved', reqId: msg.reqId, links: resolveLinks(msg.paths, msg.cwd) });
        break;
      case 'openLink':
        openLink(msg.target, msg.cwd, this.panel.viewColumn).catch((e) => vscode.window.showErrorMessage(`Xtermux: ${(e as Error).message}`));
        break;
      case 'setOrientation':
        void vscode.workspace.getConfiguration('xtermux').update('tabOrientation', msg.orientation, vscode.ConfigurationTarget.Global);
        break;
      case 'setTabSidebarWidth':
        void vscode.workspace.getConfiguration('xtermux').update('tabSidebarWidth', clampWidth(msg.width), vscode.ConfigurationTarget.Global);
        break;
      case 'setToolbar':
        if (Array.isArray(msg.ids) && msg.ids.every((x) => typeof x === 'string')) {
          void vscode.workspace.getConfiguration('xtermux').update('toolbar', msg.ids, vscode.ConfigurationTarget.Global);
        }
        break;
      case 'setSetting':
        if ((SETTING_KEYS as readonly string[]).includes(msg.key)) {
          void vscode.workspace.getConfiguration('xtermux').update(msg.key, msg.value, vscode.ConfigurationTarget.Global);
        }
        break;
      case 'readClipboard':
        void vscode.env.clipboard.readText().then((v) => this.respond(msg.reqId, v));
        break;
      case 'empty':
        this.panel.dispose();
        break;
      case 'state':
        this.tabs = msg.tabs;
        this.snapshot = msg.snapshot;
        this.m.saveSession();
        break;
      case 'buffers':
        if (restoreEnabled()) {
          this.m.buffers.merge(msg.buffers);
          this.m.scheduleAuto();
        }
        break;
      case 'command':
        void vscode.commands.executeCommand(`xtermux.${msg.id}`, msg.args);
        break;
      case 'quickPick':
        void this.quickPick(msg).then((v) => this.respond(msg.reqId, v));
        break;
      case 'pickWindow':
        void this.pickWindow().then((v) => this.respond(msg.reqId, v));
        break;
      case 'transferTab':
        void this.m.transfer(this, msg.tab, msg.target);
        break;
      case 'adopted':
        this.m.adopted(this, msg.ids);
        break;
      case 'history':
        this.m.history.add(msg.kind, msg.value);
        break;
      case 'notify':
        void vscode.window.showInformationMessage(msg.body ? `${msg.title}: ${msg.body}` : msg.title, 'Show').then((r) => {
          if (r === 'Show') {
            this.reveal();
            this.action('focusPane', { id: msg.paneId });
          }
        });
        break;
      case 'progress':
        this.showProgress(msg.state, msg.value, msg.label);
        break;
      case 'saveFile':
        void this.saveFile(msg.name, msg.content).then((v) => this.respond(msg.reqId, v));
        break;
    }
  }

  /** Mirrors the window's OSC 9;4 progress in the status bar (state 0 removes it). */
  private showProgress(state: number, value: number, label: string): void {
    if (!state) {
      this.progress?.end();
      this.progress = undefined;
      return;
    }
    const suffix = state === 2 ? ' (error)' : state === 4 ? ' (paused)' : '';
    const message = `${label}${state === 3 ? '' : ` ${value}%`}${suffix}`;
    if (!this.progress) {
      let report: (m: string) => void = () => undefined;
      let end: () => void = () => undefined;
      const done = new Promise<void>((resolve) => (end = resolve));
      const ready = new Promise<void>((resolve) => {
        void vscode.window.withProgress({ location: vscode.ProgressLocation.Window, title: this.label }, (p) => {
          report = (m) => p.report({ message: m });
          resolve();
          return done;
        });
      });
      this.progress = { report: (m) => void ready.then(() => report(m)), end: () => end() };
    }
    this.progress.report(message);
  }

  /** Generic quick pick; returns `{ index, label }` (index -1 for history entries) or indices with `canPickMany`. */
  private async quickPick(msg: Extract<FromWebview, { type: 'quickPick' }>): Promise<unknown> {
    type Item = vscode.QuickPickItem & { index: number };
    const toItem = (x: QuickPickItemMsg, index: number): Item =>
      x.separator
        ? { label: x.label, kind: vscode.QuickPickItemKind.Separator, index }
        : { label: x.label, description: x.description, detail: x.detail, picked: x.picked, index };
    const items: Item[] = msg.items.map(toItem);
    if (msg.history) {
      const seen = new Set(msg.items.filter((x) => !x.separator).map((x) => x.label));
      const hist = this.m.history.get(msg.history).filter((h) => !seen.has(h));
      if (hist.length) {
        items.push({ label: 'All windows', kind: vscode.QuickPickItemKind.Separator, index: -1 });
        items.push(...hist.map((h) => ({ label: h, index: -1 })));
      }
    }
    if (msg.canPickMany) {
      const r = await vscode.window.showQuickPick(items, { title: msg.title, placeHolder: msg.placeholder, canPickMany: true });
      return r?.map((x) => x.index);
    }
    const r = await vscode.window.showQuickPick(items, { title: msg.title, placeHolder: msg.placeholder, matchOnDescription: true });
    return r ? { index: r.index, label: r.label } : undefined;
  }

  private async pickWindow(): Promise<string | undefined> {
    const items: (vscode.QuickPickItem & { key: string })[] = [
      { label: '$(empty-window) New Window', key: 'new' },
      ...this.m.panels
        .filter((p) => p !== this)
        .map((p) => ({ label: `$(terminal) ${p.label}`, description: p.tabs.map((t) => t.title).join(', '), key: p.key })),
    ];
    const r = await vscode.window.showQuickPick(items, { placeHolder: 'Move tab to window' });
    return r?.key;
  }

  private async saveFile(name: string, content: string): Promise<boolean> {
    const base = vscode.workspace.workspaceFolders?.[0]?.uri ?? vscode.Uri.file(os.homedir());
    const uri = await vscode.window.showSaveDialog({ defaultUri: vscode.Uri.joinPath(base, path.basename(name)), filters: { Text: ['txt', 'log'], All: ['*'] } });
    if (!uri) {
      return false;
    }
    if (uri.scheme === 'file') {
      await fs.promises.writeFile(uri.fsPath, content, 'utf8');
    } else {
      await vscode.workspace.fs.writeFile(uri, Buffer.from(content, 'utf8'));
    }
    return true;
  }

  /** Batches PTY output to limit postMessage traffic. */
  queueOutput(id: string, data: string): void {
    this.pending.set(id, (this.pending.get(id) ?? '') + data);
    if (!this.flushTimer) {
      this.flushTimer = setTimeout(() => this.flush(), 4);
    }
  }

  flush(): void {
    if (this.flushTimer) {
      clearTimeout(this.flushTimer);
      this.flushTimer = undefined;
    }
    for (const [id, data] of this.pending) {
      this.post({ type: 'output', id, data });
    }
    this.pending.clear();
  }

  private html(): string {
    const webview = this.panel.webview;
    const uri = (...p: string[]) => webview.asWebviewUri(vscode.Uri.joinPath(this.m.ctx.extensionUri, 'media', ...p));
    const n = nonce();
    return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src ${webview.cspSource} data: blob:; style-src ${webview.cspSource} 'unsafe-inline'; font-src ${webview.cspSource}; script-src 'nonce-${n}' 'wasm-unsafe-eval'; worker-src blob:;">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<link rel="stylesheet" href="${uri('vendor', 'xterm.css')}">
<link rel="stylesheet" href="${uri('vendor', 'codicon.css')}">
<link rel="stylesheet" href="${uri('webview.css')}">
<title>Xtermux</title>
</head>
<body>
<div id="app">
  <div id="tabbar">
    <div id="tabs"></div>
    <div id="tabbar-actions">
      <span id="toolbar"></span>
      <button id="btn-settings" class="codicon codicon-settings-gear" title="Settings"></button>
    </div>
  </div>
  <div id="content"></div>
</div>
<script nonce="${n}" src="${uri('webview.js')}"></script>
</body>
</html>`;
  }

  dispose(): void {
    if (this.disposed) {
      return;
    }
    this.disposed = true;
    this.flush();
    this.progress?.end();
    this.progress = undefined;
    this.m.unregister(this);
    this.subs.forEach((d) => d.dispose());
    this.subs.length = 0;
  }
}
