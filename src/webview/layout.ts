import { formatTemplate } from '../shared/format';
import type { TabSummary } from '../shared/protocol';
import { snapLeaves, type NodeSnap, type TabSnap, type WindowSnap } from '../shared/snapshot';
import { type MenuEntry, showMenu } from './contextMenu';
import { FindWidget } from './find';
import { keyFor } from './keybindings';
import { MarkMode } from './markMode';
import { openSettingsMenu, tabPositionEntries } from './settingsMenu';
import { isTerminalReport, type LayoutNode, Pane, type PaneHost, type Split, type SpawnOpts } from './pane';
import type { Command } from './shellIntegration';
import { TabSwitcher } from './switcher';
import { themeColorCss } from './theme';
import { config, ID_PREFIX, post, request, setState } from './vscode';

export interface Tab {
  id: string;
  index: number;
  root: LayoutNode;
  focused: Pane;
  customTitle: string;
  icon?: string;
  color?: string;
  el: HTMLElement;
  rootEl: HTMLElement;
  zoomed: Pane | null;
  broadcast: boolean;
  /** Panes, most recently focused first. */
  mru: Pane[];
  /** Bell or unseen notification. */
  attention: boolean;
  /** A long command finished while the tab was not visible. */
  done?: 'success' | 'error';
}

type Dir = 'left' | 'right' | 'up' | 'down';
type DropZone = Dir | 'center';
type DropTarget = { kind: 'pane'; pane: Pane; zone: DropZone } | { kind: 'tab'; tab: Tab } | { kind: 'strip' };

const TAB_COLORS = [
  'terminal.ansiBlack',
  'terminal.ansiRed',
  'terminal.ansiGreen',
  'terminal.ansiYellow',
  'terminal.ansiBlue',
  'terminal.ansiMagenta',
  'terminal.ansiCyan',
  'terminal.ansiWhite',
];

const TAB_ICONS = [
  'terminal', 'terminal-bash', 'terminal-powershell', 'terminal-linux', 'terminal-ubuntu', 'terminal-debian',
  'code', 'debug', 'bug', 'beaker', 'flame', 'rocket', 'server', 'database', 'cloud', 'globe', 'gear', 'tools',
  'package', 'git-merge', 'zap', 'star-full', 'heart', 'eye', 'book', 'output', 'pulse', 'watch', 'remote',
];

const MAX_CLOSED = 10;
const BUFFER_FLUSH_MS = 5000;
/** Progress priority when aggregating panes: error > paused > normal > indeterminate. */
const PROGRESS_RANK = [0, 2, 4, 1, 3];

export function leaves(node: LayoutNode): Pane[] {
  return node.kind === 'pane' ? [node] : [...leaves(node.a), ...leaves(node.b)];
}

function basename(p: string | undefined): string {
  if (!p) {
    return '';
  }
  const parts = p.replace(/[\\/]+$/, '').split(/[\\/]/);
  return parts[parts.length - 1] || p;
}

/**
 * Looping animations pinned to the document clock: renderTabBar re-inserts tab nodes,
 * which would otherwise restart them (blinks drift apart, the progress spinner jumps back).
 */
const SYNCED_ANIMATIONS = new Set(['tab-attention-glow', 'icon-swap-in', 'icon-swap-out', 'bell-blink', 'ring-spin']);

/** Tabs, split tree, focus and all pane-level actions. */

export class Layout implements PaneHost {
  readonly tabs: Tab[] = [];
  active: Tab | null = null;
  readonly panes = new Map<string, Pane>();
  readonly find = new FindWidget();
  readonly markMode = new MarkMode();
  readonly switcher = new TabSwitcher(this);
  private tabSeq = 0;
  private lastProgress = '0:0:';
  private dragTab: Tab | null = null;
  private dragPane: Pane | null = null;
  private dropOverlay: HTMLElement | null = null;
  /** `+` / profile buttons, rendered after the last tab. */
  tabAdd: HTMLElement | null = null;
  private readonly closed: TabSnap[] = [];
  private tabMru: Tab[] = [];
  private readonly paneRows = new WeakMap<Pane, HTMLElement>();
  private stateTimer = 0;

  constructor(private readonly $tabs: HTMLElement, private readonly $content: HTMLElement) {
    // Pane title bar drag (native DnD): one hit test for panes, tabs and the tab strip.
    document.addEventListener('dragover', (e) => {
      if (!this.dragPane) {
        return;
      }
      const t = this.dropTargetAt(this.dragPane, e.clientX, e.clientY);
      this.showDropTarget(t);
      if (t) {
        e.preventDefault();
      }
    });
    document.addEventListener('drop', (e) => {
      const moving = this.dragPane;
      if (!moving) {
        return;
      }
      e.preventDefault();
      const t = this.dropTargetAt(moving, e.clientX, e.clientY);
      this.showDropTarget(undefined);
      if (t) {
        this.commitDrop(moving, t);
      }
    });
    // Scrollback for session restore: no flush is guaranteed at shutdown, so push changes periodically.
    window.setInterval(() => this.flushBuffers(), BUFFER_FLUSH_MS);
    document.addEventListener('visibilitychange', () => document.visibilityState === 'hidden' && this.flushBuffers());
    window.addEventListener('pagehide', () => this.flushBuffers());
  }

  get focused(): Pane | undefined {
    return this.active?.focused;
  }

  // ---------------------------------------------------------------- PaneHost

  onFocus(pane: Pane): void {
    this.setFocus(pane, false);
  }

  onMetaChange(pane: Pane): void {
    const tab = this.tabOf(pane);
    if (tab) {
      this.renderTitleBars(tab);
      if (tab.focused === pane || (config.orientation === 'vertical' && tab.root.kind === 'split')) {
        this.renderTabBar();
      }
    }
    if (pane.si.cwd && pane.si.cwd !== this.lastDir.get(pane)) {
      this.lastDir.set(pane, pane.si.cwd);
      if (!pane.remoteCwd) {
        post({ type: 'history', kind: 'directory', value: pane.si.cwd });
      }
    }
    this.saveState();
  }

  private readonly lastDir = new WeakMap<Pane, string>();

  /** True when the user can't currently see the pane. */
  private unseen(pane: Pane): boolean {
    const tab = this.tabOf(pane);
    return !document.hasFocus() || !tab || tab !== this.active || (!!tab.zoomed && tab.zoomed !== pane);
  }

  onBell(pane: Pane): void {
    const tab = this.tabOf(pane);
    if (!tab) {
      return;
    }
    if (config.enableVisualBell) {
      const els = this.tabElements(tab);
      els.forEach((e) => e.classList.add('bell'));
      setTimeout(() => els.forEach((e) => e.classList.remove('bell')), 1000);
    }
    if (config.enableBell) {
      beep();
    }
    if (this.unseen(pane) || tab.focused !== pane) {
      pane.el.classList.add('bell-pending', 'attention');
      this.syncBlink();
      if (this.unseen(pane)) {
        tab.attention = true;
        this.renderTabBar();
      }
    }
  }

  onContextMenu(pane: Pane, ev: MouseEvent): void {
    this.setFocus(pane, true);
    this.paneMenu(pane, ev.clientX, ev.clientY);
  }

  onDecorationClick(pane: Pane, cmd: Command, ev: MouseEvent): void {
    showMenu(
      ev.clientX,
      ev.clientY,
      [{ label: 'Rerun Command', icon: 'debug-rerun', run: () => this.input(pane, `${cmd.command}\r`) }, ...this.commandEntries(pane, cmd)],
      () => pane.focus(),
    );
  }

  /** Copy / select entries for a shell-integration command. */
  private commandEntries(pane: Pane, cmd: Command): MenuEntry[] {
    const done = !!cmd.endMarker;
    return [
      { label: 'Copy Command', icon: 'copy', run: () => this.copyCommand(pane, cmd, 'command') },
      { label: 'Copy Output', disabled: !done, run: () => this.copyCommand(pane, cmd, 'output') },
      { label: 'Copy Command and Output', disabled: !done, run: () => this.copyCommand(pane, cmd, 'both') },
      '-',
      {
        label: 'Select Output',
        disabled: !done || !cmd.executedMarker,
        run: () => cmd.executedMarker && cmd.endMarker && pane.term.selectLines(cmd.executedMarker.line, cmd.endMarker.line - 1),
      },
    ];
  }

  copyCommand(pane: Pane, cmd: Command | undefined, what: 'command' | 'output' | 'both'): void {
    if (!cmd) {
      return;
    }
    const output = () => pane.si.getOutput(cmd);
    const text = what === 'command' ? cmd.command : what === 'output' ? output() : `${cmd.command}\n${output()}`;
    post({ type: 'copy', text });
    const start = what === 'output' ? cmd.executedMarker?.line : cmd.promptMarker.line;
    const end = what === 'command' ? (cmd.executedMarker?.line ?? cmd.promptMarker.line + 1) : cmd.endMarker?.line;
    if (start !== undefined && end !== undefined && start >= 0) {
      pane.si.flashLines(start, end);
    }
  }

  /** Buffer line under a client Y coordinate (undefined outside the terminal rows). */
  private bufferLineAt(pane: Pane, clientY: number): number | undefined {
    const screen = pane.termEl.querySelector('.xterm-screen');
    if (!screen) {
      return undefined;
    }
    const r = screen.getBoundingClientRect();
    const row = Math.floor(((clientY - r.top) / r.height) * pane.term.rows);
    return row >= 0 && row < pane.term.rows ? pane.term.buffer.active.viewportY + row : undefined;
  }

  onInput(pane: Pane, data: string): void {
    const tab = this.tabOf(pane);
    if (tab?.broadcast && !isTerminalReport(data)) {
      for (const p of leaves(tab.root)) {
        if (p === pane || !p.readOnly) {
          post({ type: 'input', id: p.id, data });
        }
      }
    } else {
      post({ type: 'input', id: pane.id, data });
    }
    if (this.clearAttention(pane)) {
      this.renderTabBar();
    }
  }

  /** Drops the pane's bell/attention marks; true if it had any. */
  private clearAttention(pane: Pane): boolean {
    const had = pane.el.classList.contains('bell-pending') || pane.el.classList.contains('attention');
    pane.el.classList.remove('bell-pending', 'attention');
    return had;
  }

  /** Sends input to a pane as if typed (honors broadcast and read-only). */
  input(pane: Pane, data: string): void {
    if (pane.readOnly) {
      return;
    }
    this.onInput(pane, data);
  }

  onCommandFinished(pane: Pane, cmd: Command, ms: number): void {
    if (!pane.remoteCwd) {
      post({ type: 'history', kind: 'command', value: cmd.command });
    }
    const limit = config.notifyCommandFinished;
    if (limit <= 0 || ms < limit * 1000 || !this.unseen(pane)) {
      return;
    }
    const tab = this.tabOf(pane);
    if (tab) {
      tab.done = cmd.exitCode ? 'error' : 'success';
      this.renderTabBar();
    }
    if (config.notifications !== 'off') {
      const status = cmd.exitCode === undefined ? 'finished' : cmd.exitCode === 0 ? 'succeeded' : `failed (exit code ${cmd.exitCode})`;
      post({ type: 'notify', paneId: pane.id, title: `Command ${status}`, body: `${cmd.command} — ${Math.round(ms / 1000)} s` });
    }
  }

  onNotify(pane: Pane, title: string, body: string): void {
    if (config.notifications === 'off' || (config.notifications === 'unfocused' && !this.unseen(pane))) {
      return;
    }
    const tab = this.tabOf(pane);
    if (tab && (this.unseen(pane) || tab.focused !== pane)) {
      pane.el.classList.add('attention');
      this.syncBlink();
    }
    if (tab && this.unseen(pane)) {
      tab.attention = true;
      this.renderTabBar();
    }
    post({ type: 'notify', paneId: pane.id, title, body });
  }

  onProgress(pane: Pane): void {
    if (this.tabOf(pane)) {
      this.renderTabBar();
    }
  }

  onTitleBarMouseDown(pane: Pane, ev: MouseEvent): void {
    if (ev.button === 1) {
      ev.preventDefault();
      this.closePane(pane, true);
    }
  }

  onTitleBarDragStart(pane: Pane, ev: DragEvent): void {
    this.dragPane = pane;
    ev.dataTransfer?.setData('text/x-xtermux-pane', pane.id);
    if (ev.dataTransfer) {
      ev.dataTransfer.effectAllowed = 'move';
    }
    document.body.classList.add('dragging-pane');
    pane.titleEl.addEventListener('dragend', () => this.endPaneDrag(), { once: true });
  }

  onTitleBarAction(pane: Pane, action: 'zoom' | 'close' | 'rename'): void {
    if (action === 'zoom') {
      this.setFocus(pane, false);
      this.toggleZoom();
    } else if (action === 'close') {
      this.closePane(pane, true);
    } else {
      this.renamePane(pane);
    }
  }

  // ---------------------------------------------------------------- menus

  private item(id: string, label: string, run: () => void, extra: Partial<{ icon: string; disabled: boolean; checked: boolean }> = {}): MenuEntry {
    return { label, keybinding: keyFor(id), run, ...extra };
  }

  private paneMenu(pane: Pane, x: number, y: number): void {
    const tab = this.tabOf(pane)!;
    const sel = pane.term.hasSelection();
    const multi = leaves(tab.root).length > 1;
    const line = this.bufferLineAt(pane, y);
    const cmdHere = line === undefined ? undefined : pane.si.commandAt(line);
    const entries: MenuEntry[] = [
      { label: 'Copy', icon: 'copy', keybinding: config.platform === 'mac' ? '⌘C' : 'Ctrl+Shift+C', disabled: !sel, run: () => pane.copy() },
      { label: 'Paste', icon: 'clippy', keybinding: config.platform === 'mac' ? '⌘V' : 'Ctrl+Shift+V', run: () => pane.requestPaste() },
      { label: 'Select All', keybinding: config.platform === 'mac' ? '⌘A' : 'Ctrl+Shift+A', run: () => pane.term.selectAll() },
      this.item('copyAsHtml', 'Copy as HTML', () => this.copyAs(pane, 'html'), { disabled: !sel }),
      this.item('copyAsAnsi', 'Copy as ANSI', () => this.copyAs(pane, 'ansi'), { disabled: !sel }),
      this.item('copyAsSingleLine', 'Copy as Single Line', () => this.copyAs(pane, 'line'), { disabled: !sel }),
      this.item('searchWeb', 'Search the Web', () => this.searchWeb(pane), { icon: 'globe', disabled: !sel }),
      '-',
      ...(cmdHere ? [...this.commandEntries(pane, cmdHere), '-' as const] : []),
      this.item('find', 'Find', () => this.showFind(), { icon: 'search' }),
      this.item('markMode', 'Mark Mode', () => this.markMode.toggle(pane), { checked: this.markMode.isFor(pane) }),
      this.item('addMark', 'Add Scroll Mark', () => pane.addMark(), { icon: 'bookmark' }),
      this.item('clear', 'Clear Terminal', () => pane.clear(), { icon: 'clear-all' }),
      this.item('exportBuffer', 'Export Buffer...', () => void this.exportBuffer(pane), { icon: 'save' }),
      '-',
      this.item('splitRight', 'Split Right', () => this.split('row'), { icon: 'split-horizontal' }),
      this.item('splitDown', 'Split Down', () => this.split('col'), { icon: 'split-vertical' }),
      this.item('toggleZoom', 'Zoom Pane', () => this.toggleZoom(), { checked: tab.zoomed === pane, disabled: !multi }),
      this.item('movePaneToNewTab', 'Move Pane to New Tab', () => this.movePaneToNewTab(pane), { disabled: !multi }),
      this.item('movePaneToTab', 'Move Pane to Tab...', () => this.movePaneToTabMenu(pane, x, y), { disabled: this.tabs.length < 2 }),
      this.item('renamePane', 'Rename Pane...', () => this.renamePane(pane), { icon: 'edit' }),
      this.item('togglePaneTitleBar', 'Show Title Bar', () => this.togglePaneTitleBar(pane), { checked: this.titleBarShown(pane) }),
      this.item('toggleReadOnly', 'Read-Only', () => this.toggleReadOnly(pane), { checked: pane.readOnly }),
      this.item('toggleBroadcastInput', 'Broadcast Input', () => this.toggleBroadcast(tab), { checked: tab.broadcast, disabled: !multi }),
      '-',
      ...this.tabEntries(tab),
      '-',
      this.item('closePane', 'Kill Terminal', () => this.closePane(pane, true), { icon: 'trash' }),
    ];
    showMenu(x, y, entries, () => this.focusActive());
  }

  private tabEntries(tab: Tab): MenuEntry[] {
    return [
      this.item('renameTab', 'Rename...', () => this.renameTab(tab), { icon: 'edit' }),
      this.item('changeTabColor', 'Change Color...', () => this.colorMenu(tab), { icon: 'symbol-color' }),
      this.item('changeTabIcon', 'Change Icon...', () => this.iconMenu(tab), { icon: 'symbol-misc' }),
    ];
  }

  private tabMenu(tab: Tab, x: number, y: number): void {
    this.activateTab(tab);
    const i = this.tabs.indexOf(tab);
    showMenu(
      x,
      y,
      [
        ...this.tabEntries(tab),
        '-',
        this.item('splitRight', 'Split Right', () => this.split('row'), { icon: 'split-horizontal' }),
        this.item('splitDown', 'Split Down', () => this.split('col'), { icon: 'split-vertical' }),
        this.item('duplicateTab', 'Duplicate Tab', () => this.duplicateTab(tab), { icon: 'copy' }),
        this.item('toggleBroadcastInput', 'Broadcast Input', () => this.toggleBroadcast(tab), { checked: tab.broadcast }),
        '-',
        this.item('moveTabToNewWindow', 'Move to New Window', () => this.moveTabToWindow(tab, 'new'), { icon: 'multiple-windows' }),
        this.item('moveTabToWindow', 'Move to Window...', () => void this.moveTabToWindow(tab)),
        '-',
        this.item('closeTab', 'Close Tab', () => this.closeTab(tab), { icon: 'close' }),
        this.item('closeOtherTabs', 'Close Other Tabs', () => this.closeOtherTabs(tab), { disabled: this.tabs.length < 2 }),
        this.item('closeTabsToRight', 'Close Tabs to the Right', () => this.closeTabsToRight(tab), { disabled: i === this.tabs.length - 1 }),
        this.item('restoreClosedTab', 'Restore Closed Tab', () => this.restoreClosedTab(), { disabled: !this.closed.length }),
      ],
      () => this.focusActive(),
    );
  }

  private anchor(tab: Tab): { x: number; y: number } {
    const r = this.tabElements(tab)[0].getBoundingClientRect();
    if (config.orientation === 'vertical') {
      return { x: config.tabPosition === 'end' ? r.left - 220 : r.right, y: r.top };
    }
    return { x: r.left, y: config.tabPosition === 'end' ? r.top - 300 : r.bottom };
  }

  colorMenu(tab: Tab): void {
    const { x, y } = this.anchor(tab);
    showMenu(
      x,
      y,
      [
        { label: 'Default', checked: !tab.color, run: () => this.setTabMeta(tab, { color: undefined }) },
        ...TAB_COLORS.map((c) => ({
          label: c.replace('terminal.ansi', ''),
          icon: 'circle-filled',
          iconColor: themeColorCss(c),
          checked: tab.color === c,
          run: () => this.setTabMeta(tab, { color: c }),
        })),
      ],
      () => this.focusActive(),
    );
  }

  iconMenu(tab: Tab): void {
    const { x, y } = this.anchor(tab);
    showMenu(
      x,
      y,
      TAB_ICONS.map((i) => ({ label: i, icon: i, checked: (tab.icon ?? 'terminal') === i, run: () => this.setTabMeta(tab, { icon: i }) })),
      () => this.focusActive(),
    );
  }

  private setTabMeta(tab: Tab, meta: { icon?: string; color?: string }): void {
    Object.assign(tab, meta);
    this.renderTabBar();
  }

  profileMenu(anchor: HTMLElement): void {
    const r = anchor.getBoundingClientRect();
    showMenu(
      r.left,
      r.bottom,
      [
        ...config.profiles.map((p) => ({
          label: p.name + (p.isDefault ? ' (Default)' : ''),
          icon: p.icon ?? 'terminal',
          iconColor: themeColorCss(p.color),
          run: () => this.newTab({ profile: p.name }),
        })),
        '-',
        this.item('splitRight', 'Split Right', () => this.split('row'), { icon: 'split-horizontal' }),
        this.item('splitDown', 'Split Down', () => this.split('col'), { icon: 'split-vertical' }),
        this.item('restoreClosedTab', 'Restore Closed Tab', () => this.restoreClosedTab(), { disabled: !this.closed.length, icon: 'history' }),
      ],
      () => this.focusActive(),
    );
  }

  /** Right click on the tab strip (empty area, `+` / profile buttons). */
  stripMenu(x: number, y: number): void {
    showMenu(
      x,
      y,
      [
        this.item('newTab', 'New Terminal', () => this.newTab(), { icon: 'add' }),
        ...config.profiles.map((p) => ({
          label: `New ${p.name}` + (p.isDefault ? ' (Default)' : ''),
          icon: p.icon ?? 'terminal',
          iconColor: themeColorCss(p.color),
          run: () => this.newTab({ profile: p.name }),
        })),
        '-',
        this.item('restoreClosedTab', 'Restore Closed Tab', () => this.restoreClosedTab(), { disabled: !this.closed.length, icon: 'history' }),
        this.item('searchTabs', 'Search Tabs...', () => post({ type: 'command', id: 'searchTabs' }), { icon: 'search' }),
        '-',
        ...tabPositionEntries(),
        '-',
        this.item('openSettingsMenu', 'Settings...', () => openSettingsMenu(this, x, y), { icon: 'settings-gear' }),
      ],
      () => this.focusActive(),
    );
  }

  /** Profile picker through VS Code's quick pick (command palette / keybinding). */
  async pickProfile(): Promise<void> {
    const r = await request<{ index: number } | undefined>((reqId) => ({
      type: 'quickPick',
      reqId,
      placeholder: 'Select a profile for the new tab',
      items: config.profiles.map((p) => ({ label: `$(${p.icon ?? 'terminal'}) ${p.name}`, description: p.isDefault ? 'Default' : undefined })),
    }));
    const p = r && config.profiles[r.index];
    if (p) {
      this.newTab({ profile: p.name });
    } else {
      this.focusActive();
    }
  }

  private movePaneToTabMenu(pane: Pane, x: number, y: number): void {
    const own = this.tabOf(pane);
    showMenu(
      x,
      y,
      this.tabs
        .filter((t) => t !== own)
        .map((t) => ({ label: this.tabTitle(t), icon: t.icon ?? t.focused.icon ?? 'terminal', run: () => this.movePaneToTab(pane, t) })),
      () => this.focusActive(),
    );
  }

  /** `movePaneToTab` action: choose the destination with a quick pick. */
  async pickTabForPane(): Promise<void> {
    const pane = this.focused;
    const own = this.active;
    const others = this.tabs.filter((t) => t !== own);
    if (!pane || !others.length) {
      return;
    }
    const r = await request<{ index: number } | undefined>((reqId) => ({
      type: 'quickPick',
      reqId,
      placeholder: 'Move pane to tab',
      items: others.map((t) => ({ label: this.tabTitle(t), description: this.tabDescription(t) })),
    }));
    const t = r && others[r.index];
    if (t) {
      this.movePaneToTab(pane, t);
    } else {
      this.focusActive();
    }
  }

  // ---------------------------------------------------------------- panes

  tabOf(pane: Pane): Tab | undefined {
    return this.tabs.find((t) => leaves(t.root).includes(pane));
  }

  private createPane(opts: SpawnOpts): Pane {
    const pane = new Pane(this, opts);
    this.panes.set(pane.id, pane);
    this.bindPaneAltDrag(pane);
    if (opts.readOnly) {
      pane.setReadOnly(true);
    }
    return pane;
  }

  /** Spawn options duplicating a pane: profile, cwd and, for SSH / WSL, the remote directory. */
  private dupOpts(p: Pane | undefined): SpawnOpts {
    if (!p) {
      return {};
    }
    return { cwd: p.remoteCwd ? undefined : p.cwd, remoteCwd: p.remoteCwd, profile: p.profile || undefined };
  }

  setFocus(pane: Pane, focusTerm: boolean): void {
    const tab = this.tabOf(pane);
    if (!tab) {
      return;
    }
    if (tab.zoomed && tab.zoomed !== pane) {
      tab.zoomed = null;
      this.renderTab(tab);
    }
    const hadAttention = this.clearAttention(pane);
    if (tab.focused !== pane) {
      tab.focused.el.classList.remove('focused');
      tab.focused = pane;
      pane.el.classList.add('focused');
      this.renderTabBar();
      this.saveState();
    } else if (hadAttention) {
      this.renderTabBar();
    }
    tab.mru = [pane, ...tab.mru.filter((p) => p !== pane)];
    if (focusTerm) {
      pane.focus();
    }
  }

  focusActive(): void {
    const tab = this.active;
    if (!tab) {
      return;
    }
    if ((tab.attention || tab.done) && document.hasFocus()) {
      tab.attention = false;
      tab.done = undefined;
      this.renderTabBar();
    }
    this.setFocus(tab.focused, true);
  }

  focusPaneById(id: string): void {
    const pane = this.panes.get(id);
    const tab = pane && this.tabOf(pane);
    if (pane && tab) {
      this.activateTab(tab);
      this.setFocus(pane, true);
    }
  }

  split(dir: 'row' | 'col'): void {
    const tab = this.active;
    if (!tab) {
      this.newTab();
      return;
    }
    const old = tab.focused;
    const pane = this.createPane(this.dupOpts(old));
    tab.zoomed = null;
    this.insertNear(tab, old, pane, dir, false);
    tab.focused = pane;
    this.renderTab(tab);
    this.renderTabBar();
    pane.start();
    leaves(tab.root).forEach((p) => p.scheduleFit());
    this.setFocus(pane, true);
    this.saveState();
  }

  /** Splits along the longer side of the focused pane. */
  duplicatePane(): void {
    const p = this.focused;
    if (!p) {
      this.newTab();
      return;
    }
    const r = p.el.getBoundingClientRect();
    this.split(r.width >= r.height * 1.6 ? 'row' : 'col');
  }

  private replaceNode(tab: Tab, from: LayoutNode, to: LayoutNode): void {
    const parent = from.parent;
    to.parent = parent;
    if (!parent) {
      tab.root = to;
    } else if (parent.a === from) {
      parent.a = to;
    } else {
      parent.b = to;
    }
  }

  /** Puts `pane` next to `target` (`before`: left / above). */
  private insertNear(tab: Tab, target: Pane, pane: Pane, dir: 'row' | 'col', before: boolean): void {
    const s: Split = {
      kind: 'split',
      dir,
      a: before ? pane : target,
      b: before ? target : pane,
      ratio: 0.5,
      el: null as unknown as HTMLElement,
      parent: target.parent,
    };
    this.replaceNode(tab, target, s);
    target.parent = s;
    pane.parent = s;
  }

  /** Removes a pane from its tree without disposing it; returns false when it was the tab's only pane. */
  private detach(tab: Tab, pane: Pane): boolean {
    const parent = pane.parent;
    if (tab.zoomed === pane) {
      tab.zoomed = null;
    }
    tab.mru = tab.mru.filter((p) => p !== pane);
    if (!parent) {
      return false;
    }
    const sibling = parent.a === pane ? parent.b : parent.a;
    this.replaceNode(tab, parent, sibling);
    pane.parent = null;
    if (tab.focused === pane) {
      tab.focused = tab.mru.find((p) => leaves(tab.root).includes(p)) ?? leaves(sibling)[0];
    }
    return true;
  }

  closePane(pane: Pane, kill: boolean): void {
    const tab = this.tabOf(pane);
    if (!tab || !this.panes.has(pane.id)) {
      return;
    }
    if (this.find.isFor(pane)) {
      this.find.hide();
    }
    if (this.markMode.isFor(pane)) {
      this.markMode.exit(false);
    }
    if (!pane.parent) {
      if (kill) {
        this.rememberClosed(tab);
      }
      this.panes.delete(pane.id);
      pane.dispose(kill);
      this.removeTab(tab);
      return;
    }
    this.detach(tab, pane);
    this.panes.delete(pane.id);
    pane.dispose(kill);
    this.afterTreeChange(tab);
  }

  private afterTreeChange(tab: Tab): void {
    this.renderTab(tab);
    this.renderTabBar();
    leaves(tab.root).forEach((p) => p.scheduleFit());
    if (tab === this.active) {
      this.focusActive();
    }
    this.saveState();
  }

  closeOtherPanes(): void {
    const tab = this.active;
    if (!tab) {
      return;
    }
    for (const p of leaves(tab.root)) {
      if (p !== tab.focused) {
        this.closePane(p, true);
      }
    }
  }

  onPaneExit(id: string): void {
    const p = this.panes.get(id);
    if (p) {
      p.exited = true;
      this.closePane(p, false);
    }
  }

  private neighbor(dir: Dir): Pane | null {
    if (!this.active) {
      return null;
    }
    const cur = this.active.focused;
    const c = cur.el.getBoundingClientRect();
    let best: Pane | null = null;
    let bestScore = Infinity;
    for (const p of leaves(this.active.root)) {
      if (p === cur) {
        continue;
      }
      const r = p.el.getBoundingClientRect();
      const horiz = dir === 'left' || dir === 'right';
      const gap = horiz
        ? dir === 'left' ? c.left - r.right : r.left - c.right
        : dir === 'up' ? c.top - r.bottom : r.top - c.bottom;
      const overlap = horiz
        ? Math.min(c.bottom, r.bottom) - Math.max(c.top, r.top)
        : Math.min(c.right, r.right) - Math.max(c.left, r.left);
      const offset = horiz
        ? Math.abs((r.top + r.bottom) / 2 - (c.top + c.bottom) / 2)
        : Math.abs((r.left + r.right) / 2 - (c.left + c.right) / 2);
      if (gap < -2 || overlap <= 0) {
        continue;
      }
      const score = gap * 10000 + offset;
      if (score < bestScore) {
        bestScore = score;
        best = p;
      }
    }
    return best;
  }

  focusDirection(dir: Dir): void {
    const tab = this.active;
    if (tab?.zoomed) {
      tab.zoomed = null;
      this.renderTab(tab);
    }
    const n = this.neighbor(dir);
    if (n) {
      this.setFocus(n, true);
    }
  }

  /** Next / previous pane in tree order. */
  focusPaneCycle(delta: 1 | -1): void {
    const tab = this.active;
    if (!tab) {
      return;
    }
    const all = leaves(tab.root);
    if (all.length < 2) {
      return;
    }
    const i = all.indexOf(tab.focused);
    this.setFocus(all[(i + delta + all.length) % all.length], true);
  }

  focusLastPane(): void {
    const tab = this.active;
    const prev = tab?.mru.find((p) => p !== tab.focused && leaves(tab.root).includes(p));
    if (prev) {
      this.setFocus(prev, true);
    }
  }

  resizePane(dir: Dir): void {
    const tab = this.active;
    if (!tab) {
      return;
    }
    const want = dir === 'left' || dir === 'right' ? 'row' : 'col';
    let node: LayoutNode = tab.focused;
    while (node.parent && node.parent.dir !== want) {
      node = node.parent;
    }
    const s = node.parent;
    if (!s) {
      return;
    }
    const delta = dir === 'left' || dir === 'up' ? -0.05 : 0.05;
    s.ratio = Math.min(0.9, Math.max(0.1, s.ratio + delta));
    applyRatio(s);
    this.saveState();
  }

  swapPane(dir: Dir): void {
    const tab = this.active;
    const n = this.neighbor(dir);
    if (tab && n) {
      this.swap(tab, tab.focused, n);
      this.setFocus(tab.focused, true);
    }
  }

  private swap(tab: Tab, x: Pane, y: Pane): void {
    const px = x.parent;
    const py = y.parent;
    if (!px || !py) {
      return;
    }
    const xa = px.a === x;
    const ya = py.a === y;
    if (xa) px.a = y; else px.b = y;
    if (ya) py.a = x; else py.b = x;
    x.parent = py;
    y.parent = px;
    this.afterTreeChange(tab);
  }

  toggleZoom(): void {
    const tab = this.active;
    if (!tab || tab.root.kind === 'pane') {
      return;
    }
    tab.zoomed = tab.zoomed ? null : tab.focused;
    this.renderTab(tab);
    leaves(tab.root).forEach((p) => p.scheduleFit());
    tab.focused.focus();
  }

  toggleSplitOrientation(): void {
    const s = this.active?.focused.parent;
    if (s) {
      s.dir = s.dir === 'row' ? 'col' : 'row';
      this.afterTreeChange(this.active!);
    }
  }

  movePaneToNewTab(pane: Pane | undefined = this.focused): void {
    const tab = pane && this.tabOf(pane);
    if (!pane || !tab || !this.detach(tab, pane)) {
      return;
    }
    this.afterTreeChange(tab);
    this.addTab(pane, { at: this.tabs.indexOf(tab) + 1 });
  }

  movePaneToTab(pane: Pane, target: Tab): void {
    const tab = this.tabOf(pane);
    if (!tab || tab === target) {
      return;
    }
    if (this.detach(tab, pane)) {
      this.afterTreeChange(tab);
    } else {
      this.removeTab(tab);
    }
    target.zoomed = null;
    this.insertNear(target, target.focused, pane, 'row', false);
    target.focused = pane;
    this.activateTab(target);
    this.afterTreeChange(target);
  }

  /** Drag & drop: dock `pane` on a side of `target`, or swap them (center). */
  private dropPane(pane: Pane, target: Pane, zone: DropZone): void {
    if (pane === target) {
      return;
    }
    const src = this.tabOf(pane);
    const dst = this.tabOf(target);
    if (!src || !dst) {
      return;
    }
    if (zone === 'center') {
      if (src === dst) {
        this.swap(dst, pane, target);
      }
      return;
    }
    if (!this.detach(src, pane)) {
      this.removeTab(src);
    } else if (src !== dst) {
      this.afterTreeChange(src);
    }
    dst.zoomed = null;
    this.insertNear(dst, target, pane, zone === 'left' || zone === 'right' ? 'row' : 'col', zone === 'left' || zone === 'up');
    dst.focused = pane;
    this.afterTreeChange(dst);
  }

  private zoneOf(pane: Pane, x: number, y: number): DropZone {
    const r = pane.el.getBoundingClientRect();
    const fx = (x - r.left) / r.width;
    const fy = (y - r.top) / r.height;
    const edges: [DropZone, number][] = [
      ['left', fx],
      ['right', 1 - fx],
      ['up', fy],
      ['down', 1 - fy],
    ];
    const [zone, d] = edges.sort((a, b) => a[1] - b[1])[0];
    return d < 0.3 ? zone : 'center';
  }

  /** Where `moving` would land at (x, y); undefined when dropping there does nothing. */
  private dropTargetAt(moving: Pane, x: number, y: number): DropTarget | undefined {
    const el = document.elementFromPoint(x, y);
    if (!el) {
      return undefined;
    }
    const src = this.tabOf(moving);
    const tabEl = el.closest('.tab');
    if (tabEl) {
      const tab = this.tabs.find((t) => this.tabElements(t).includes(tabEl as HTMLElement));
      return tab && tab !== src ? { kind: 'tab', tab } : undefined;
    }
    if (el.closest('#tabs')) {
      return src && leaves(src.root).length > 1 ? { kind: 'strip' } : undefined;
    }
    const paneEl = el.closest('.pane');
    const pane = paneEl && this.active ? leaves(this.active.root).find((p) => p.el === paneEl) : undefined;
    if (!pane || pane === moving) {
      return undefined;
    }
    const zone = this.zoneOf(pane, x, y);
    // Center swaps, only within the same tab.
    return zone === 'center' && this.tabOf(pane) !== src ? undefined : { kind: 'pane', pane, zone };
  }

  private showDropTarget(t: DropTarget | undefined): void {
    this.$tabs.classList.toggle('drop-target', t?.kind === 'strip');
    this.tabs.forEach((x) => this.tabElements(x).forEach((e) => e.classList.toggle('pane-drop', t?.kind === 'tab' && t.tab === x)));
    if (t?.kind !== 'pane') {
      this.dropOverlay?.remove();
      return;
    }
    if (!this.dropOverlay) {
      this.dropOverlay = document.createElement('div');
      this.dropOverlay.className = 'drop-overlay';
    }
    if (this.dropOverlay.parentElement !== t.pane.el) {
      t.pane.el.appendChild(this.dropOverlay);
    }
    this.dropOverlay.dataset.zone = t.zone;
  }

  private commitDrop(moving: Pane, t: DropTarget): void {
    if (t.kind === 'pane') {
      this.dropPane(moving, t.pane, t.zone);
    } else if (t.kind === 'tab') {
      this.movePaneToTab(moving, t.tab);
    } else {
      this.movePaneToNewTab(moving);
    }
  }

  private endPaneDrag(): void {
    this.dragPane = null;
    this.showDropTarget(undefined);
    document.body.classList.remove('dragging-pane');
  }

  /**
   * Alt+drag inside a terminal moves the pane (works without a title bar).
   * A plain Alt+click is replayed to xterm (`altClickMovesCursor`).
   */
  private bindPaneAltDrag(pane: Pane): void {
    let replaying = false;
    pane.el.addEventListener(
      'mousedown',
      (e) => {
        if (replaying || !e.altKey || e.button !== 0 || !pane.termEl.contains(e.target as Node)) {
          return;
        }
        e.preventDefault();
        e.stopPropagation();
        const origin = e.target as Element;
        const init: MouseEventInit = { bubbles: true, cancelable: true, clientX: e.clientX, clientY: e.clientY, screenX: e.screenX, screenY: e.screenY, button: 0, buttons: 1, altKey: true, shiftKey: e.shiftKey, ctrlKey: e.ctrlKey, metaKey: e.metaKey };
        let started = false;
        let target: DropTarget | undefined;
        const onMove = (ev: MouseEvent) => {
          if (!started) {
            if (Math.hypot(ev.clientX - e.clientX, ev.clientY - e.clientY) < 4) {
              return;
            }
            started = true;
            this.dragPane = pane;
            document.body.classList.add('dragging-pane');
          }
          ev.preventDefault();
          ev.stopPropagation();
          target = this.dropTargetAt(pane, ev.clientX, ev.clientY);
          this.showDropTarget(target);
        };
        const finish = (commit: boolean) => {
          window.removeEventListener('mousemove', onMove, true);
          window.removeEventListener('mouseup', onUp, true);
          window.removeEventListener('keydown', onKey, true);
          if (!started) {
            return;
          }
          this.endPaneDrag();
          if (commit && target) {
            this.commitDrop(pane, target);
          }
          this.focusActive();
        };
        const onUp = (ev: MouseEvent) => {
          ev.stopPropagation();
          if (started) {
            finish(true);
            return;
          }
          finish(false);
          // Plain Alt+click: let xterm see it.
          replaying = true;
          origin.dispatchEvent(new MouseEvent('mousedown', init));
          replaying = false;
          origin.dispatchEvent(new MouseEvent('mouseup', { ...init, buttons: 0 }));
        };
        const onKey = (ev: KeyboardEvent) => {
          if (ev.key === 'Escape') {
            ev.preventDefault();
            ev.stopPropagation();
            finish(false);
          }
        };
        window.addEventListener('mousemove', onMove, true);
        window.addEventListener('mouseup', onUp, true);
        window.addEventListener('keydown', onKey, true);
      },
      true,
    );
  }

  private titleBarRule(tab: Tab): boolean {
    return config.paneTitleBar === 'always' || (config.paneTitleBar === 'multiple' && leaves(tab.root).length > 1 && !tab.zoomed);
  }

  titleBarShown(pane: Pane): boolean {
    const tab = this.tabOf(pane);
    return !!tab && (pane.titleBar ?? this.titleBarRule(tab));
  }

  togglePaneTitleBar(pane: Pane | undefined = this.focused): void {
    const tab = pane && this.tabOf(pane);
    if (!pane || !tab) {
      return;
    }
    const next = !this.titleBarShown(pane);
    // Back to "follow the setting" when it matches the global rule.
    pane.titleBar = next === this.titleBarRule(tab) ? undefined : next;
    this.renderTitleBars(tab);
    leaves(tab.root).forEach((p) => p.scheduleFit());
    this.saveState();
  }

  renamePane(pane: Pane | undefined = this.focused): void {
    const tab = pane && this.tabOf(pane);
    if (!pane || !tab) {
      return;
    }
    if (!pane.el.classList.contains('with-title')) {
      // No title bar: rename on the vertical tab list pane row, else on the tab.
      const row = this.paneRows.get(pane);
      if (row?.isConnected) {
        this.renamePaneRow(pane, row);
      } else {
        this.renameTab(tab);
      }
      return;
    }
    const label = pane.titleEl.querySelector<HTMLElement>('.label')!;
    this.inlineEdit(label, (v) => {
      if (v !== undefined) {
        pane.customTitle = v;
      }
      this.renderTitleBars(tab);
      this.renderTabBar();
      this.saveState();
    });
  }

  toggleReadOnly(pane: Pane | undefined = this.focused): void {
    const tab = pane && this.tabOf(pane);
    if (pane && tab) {
      pane.setReadOnly(!pane.readOnly);
      this.renderTitleBars(tab);
      this.renderTabBar();
      this.saveState();
    }
  }

  toggleBroadcast(tab: Tab | null = this.active): void {
    if (tab) {
      tab.broadcast = !tab.broadcast;
      tab.rootEl.classList.toggle('broadcast', tab.broadcast);
      this.renderTitleBars(tab);
      this.renderTabBar();
      this.saveState();
    }
  }

  showFind(): void {
    const p = this.focused;
    if (p) {
      this.find.show(p, p.term.hasSelection() ? p.term.getSelection().split('\n')[0] : undefined);
    }
  }

  // ---------------------------------------------------------------- text actions

  async copyAs(pane: Pane | undefined, kind: 'html' | 'ansi' | 'line'): Promise<void> {
    if (!pane) {
      return;
    }
    const sel = pane.term.getSelectionPosition();
    if (kind === 'line') {
      const text = pane.term.getSelection().replace(/\s*\r?\n\s*/g, ' ').trim();
      if (text) {
        post({ type: 'copy', text });
      }
      return;
    }
    if (kind === 'ansi') {
      const range = sel ? { start: sel.start.y, end: sel.end.y } : undefined;
      post({ type: 'copy', text: pane.serializer.serialize(range ? { range, excludeAltBuffer: true, excludeModes: true } : { excludeModes: true }) });
      return;
    }
    const html = pane.serializer.serializeAsHTML({ onlySelection: !!sel, includeGlobalBackground: true });
    try {
      await navigator.clipboard.write([
        new ClipboardItem({
          'text/html': new Blob([html], { type: 'text/html' }),
          'text/plain': new Blob([pane.term.getSelection()], { type: 'text/plain' }),
        }),
      ]);
    } catch {
      // Rich clipboard unavailable in this webview: copy the HTML source.
      post({ type: 'copy', text: html });
    }
  }

  searchWeb(pane: Pane | undefined): void {
    const text = pane?.term.getSelection().trim();
    if (text) {
      post({ type: 'openLink', target: { kind: 'web', query: text } });
    }
  }

  async exportBuffer(pane: Pane | undefined): Promise<void> {
    if (!pane) {
      return;
    }
    const buf = pane.term.buffer.active;
    const lines: string[] = [];
    for (let y = 0; y < buf.length; y++) {
      const line = buf.getLine(y);
      if (!line) continue;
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
    const stamp = new Date().toISOString().replace(/[:T]/g, '-').slice(0, 19);
    await request<boolean>((reqId) => ({ type: 'saveFile', reqId, name: `terminal-${stamp}.txt`, content: lines.join('\n') + '\n' }));
    pane.focus();
  }

  async runRecent(kind: 'command' | 'directory'): Promise<void> {
    const pane = this.focused;
    if (!pane) {
      return;
    }
    const session =
      kind === 'command'
        ? [...new Set(pane.si.commands.map((c) => c.command).reverse())]
        : [...new Set([...pane.si.commands].reverse().map((c) => c.cwd).filter((c): c is string => !!c))];
    const r = await request<{ label: string } | undefined>((reqId) => ({
      type: 'quickPick',
      reqId,
      placeholder: kind === 'command' ? 'Run recent command' : 'Go to recent directory',
      items: session.length ? [{ label: 'Current session', separator: true }, ...session.map((label) => ({ label }))] : [],
      history: kind,
    }));
    if (r) {
      const text = kind === 'command' ? r.label : `cd ${quotePath(r.label, config.platform)}`;
      this.input(pane, `${text}\r`);
    }
    pane.focus();
  }

  // ---------------------------------------------------------------- rendering

  private buildDom(node: LayoutNode): HTMLElement {
    if (node.kind === 'pane') {
      return node.el;
    }
    const el = document.createElement('div');
    el.className = `split ${node.dir}`;
    node.el = el;
    const a = this.buildDom(node.a);
    const b = this.buildDom(node.b);
    const splitter = document.createElement('div');
    splitter.className = 'splitter';
    splitter.addEventListener('pointerdown', (e) => this.startDrag(e, node, splitter));
    el.append(a, splitter, b);
    applyRatio(node);
    return el;
  }

  private startDrag(e: PointerEvent, s: Split, splitter: HTMLElement): void {
    e.preventDefault();
    splitter.setPointerCapture(e.pointerId);
    document.body.classList.add('dragging', s.dir);
    const move = (ev: PointerEvent) => {
      const r = s.el.getBoundingClientRect();
      const ratio = s.dir === 'row' ? (ev.clientX - r.left) / r.width : (ev.clientY - r.top) / r.height;
      s.ratio = Math.min(0.9, Math.max(0.1, ratio));
      applyRatio(s);
    };
    const up = () => {
      splitter.removeEventListener('pointermove', move);
      splitter.removeEventListener('pointerup', up);
      document.body.classList.remove('dragging', 'row', 'col');
      this.focusActive();
      this.saveState();
    };
    splitter.addEventListener('pointermove', move);
    splitter.addEventListener('pointerup', up);
  }

  private renderTab(tab: Tab): void {
    if (tab.zoomed && leaves(tab.root).includes(tab.zoomed)) {
      tab.zoomed.el.style.flex = '';
      tab.rootEl.replaceChildren(tab.zoomed.el);
    } else {
      tab.zoomed = null;
      tab.rootEl.replaceChildren(this.buildDom(tab.root));
      if (tab.root.kind === 'pane') {
        tab.root.el.style.flex = '';
      }
    }
    for (const p of leaves(tab.root)) {
      p.el.classList.toggle('focused', p === tab.focused);
    }
    tab.rootEl.classList.toggle('single', tab.root.kind === 'pane' || !!tab.zoomed);
    tab.rootEl.classList.toggle('zoomed', !!tab.zoomed);
    tab.rootEl.classList.toggle('broadcast', tab.broadcast);
    this.renderTitleBars(tab);
  }

  private paneVars(p: Pane): Record<string, string> {
    return {
      process: p.processName || p.profile,
      sequence: p.sequence,
      cwd: p.cwd ?? '',
      cwdFolder: basename(p.cwd),
      workspaceFolder: basename(config.workspaceFolder),
      workspaceFolderName: basename(config.workspaceFolder),
      profileName: p.profile,
      task: '',
      local: '',
      shellType: p.profile,
      shellCommand: '',
    };
  }

  paneTitle(p: Pane): string {
    return p.customTitle || formatTemplate(config.tabTitle, this.paneVars(p)) || p.profile || 'Terminal';
  }

  private renderTitleBars(tab: Tab): void {
    const rule = this.titleBarRule(tab);
    for (const p of leaves(tab.root)) {
      p.setTitleBar(p.titleBar ?? rule, this.paneTitle(p), tab.broadcast);
    }
  }

  tabTitle(tab: Tab): string {
    return tab.customTitle || formatTemplate(config.tabTitle, this.paneVars(tab.focused)) || tab.focused.profile || `Terminal ${tab.index}`;
  }

  tabDescription(tab: Tab): string {
    return formatTemplate(config.tabDescription, this.paneVars(tab.focused));
  }

  private tabProgress(tab: Tab): Pane['progress'] {
    let best: Pane['progress'] = { state: 0, value: 0 };
    for (const p of leaves(tab.root)) {
      if (PROGRESS_RANK[p.progress.state] > PROGRESS_RANK[best.state]) {
        best = p.progress;
      }
    }
    return best;
  }

  /** Aligns attention blinks and the tab progress spinner on the same clock. */
  private syncBlink(): void {
    for (const a of document.getAnimations()) {
      if (a instanceof CSSAnimation && SYNCED_ANIMATIONS.has(a.animationName)) {
        a.startTime = 0;
      }
    }
  }

  /** Vertical tabs: one row per pane of a split tab, like VS Code's terminal list. */
  private paneRow(tab: Tab, pane: Pane, pos: 'first' | 'mid' | 'last'): HTMLElement {
    let row = this.paneRows.get(pane);
    if (!row) {
      row = document.createElement('div');
      row.className = 'tab tab-pane';
      row.innerHTML =
        '<span class="tree"></span><span class="icon-wrap"><span class="icon codicon"></span><span class="progress-ring"></span></span><span class="label"></span><span class="description"></span><span class="status"></span><span class="close codicon codicon-close" title="Kill Pane"></span>';
      const el = row;
      el.addEventListener('mousedown', (e) => {
        if (e.button === 1) {
          e.preventDefault();
          this.closePane(pane, true);
        }
      });
      el.addEventListener('click', (e) => {
        const owner = this.tabOf(pane);
        if (!owner) {
          return;
        }
        if ((e.target as HTMLElement).classList.contains('close')) {
          this.closePane(pane, true);
          return;
        }
        if (owner !== this.active) {
          this.activateTab(owner);
        }
        this.setFocus(pane, true);
      });
      el.addEventListener('dblclick', (e) => {
        if (!(e.target as HTMLElement).classList.contains('close')) {
          this.renamePaneRow(pane, el);
        }
      });
      el.addEventListener('contextmenu', (e) => {
        if ((e.target as HTMLElement).isContentEditable) {
          return;
        }
        e.preventDefault();
        const owner = this.tabOf(pane);
        if (owner && owner !== this.active) {
          this.activateTab(owner);
        }
        this.setFocus(pane, true);
        this.paneMenu(pane, e.clientX, e.clientY);
      });
      this.bindTabDrag(el, () => this.tabOf(pane));
      this.paneRows.set(pane, row);
    }
    row.querySelector<HTMLElement>('.tree')!.className = `tree tree-${pos}`;
    const label = row.querySelector<HTMLElement>('.label')!;
    const title = this.paneTitle(pane);
    if (label.contentEditable !== 'true') {
      label.textContent = title;
    }
    const desc = formatTemplate(config.tabDescription, this.paneVars(pane));
    row.querySelector<HTMLElement>('.description')!.textContent = desc;
    row.title = desc ? `${title} - ${desc}` : title;
    const icon = row.querySelector<HTMLElement>('.icon')!;
    const color = themeColorCss(pane.color ?? tab.color);
    icon.className = `icon codicon codicon-${tab.broadcast ? 'broadcast' : pane.icon ?? tab.icon ?? 'terminal'}`;
    icon.style.color = color ?? '';
    row.style.setProperty('--tab-color', color ?? 'transparent');
    const ring = row.querySelector<HTMLElement>('.progress-ring')!;
    ring.className = `progress-ring state-${pane.progress.state}`;
    ring.style.setProperty('--p', String(pane.progress.value));
    const focused = tab.focused === pane;
    row.classList.toggle('active', tab === this.active && focused);
    row.classList.toggle('attention', pane.el.classList.contains('attention') || (focused && tab.attention));
    row.classList.toggle('done-success', focused && tab.done === 'success');
    row.classList.toggle('done-error', focused && tab.done === 'error');
    row.classList.toggle('read-only', pane.readOnly);
    return row;
  }

  private renamePaneRow(pane: Pane, row: HTMLElement): void {
    const tab = this.tabOf(pane);
    if (!tab) {
      return;
    }
    this.inlineEdit(row.querySelector<HTMLElement>('.label')!, (v) => {
      if (v !== undefined) {
        pane.customTitle = v;
      }
      this.renderTitleBars(tab);
      this.renderTabBar();
      this.saveState();
    });
  }

  private paneRowsFor(tab: Tab): HTMLElement[] {
    const panes = leaves(tab.root);
    if (config.orientation !== 'vertical' || panes.length < 2) {
      return [];
    }
    return panes.map((p, i) => this.paneRow(tab, p, i === 0 ? 'first' : i === panes.length - 1 ? 'last' : 'mid'));
  }

  renderTabBar(): void {
    const nodes = [
      ...this.tabs.flatMap((tab) => {
        const el = tab.el;
        el.classList.toggle('active', tab === this.active);
        const label = el.querySelector<HTMLElement>('.label')!;
        const title = this.tabTitle(tab);
        const desc = this.tabDescription(tab);
        if (label.contentEditable !== 'true') {
          label.textContent = title;
        }
        el.querySelector<HTMLElement>('.description')!.textContent = desc;
        el.title = desc ? `${title} - ${desc}` : title;
        const icon = el.querySelector<HTMLElement>('.icon')!;
        icon.className = `icon codicon codicon-${tab.broadcast ? 'broadcast' : tab.icon ?? tab.focused.icon ?? 'terminal'}`;
        icon.style.color = themeColorCss(tab.color ?? tab.focused.color) ?? '';
        el.style.setProperty('--tab-color', themeColorCss(tab.color ?? tab.focused.color) ?? 'transparent');
        const count = leaves(tab.root).length;
        el.querySelector<HTMLElement>('.count')!.textContent = count > 1 ? String(count) : '';
        const prog = this.tabProgress(tab);
        const ring = el.querySelector<HTMLElement>('.progress-ring')!;
        ring.className = `progress-ring state-${prog.state}`;
        ring.style.setProperty('--p', String(prog.value));
        el.classList.toggle('attention', tab.attention);
        el.classList.toggle('done-success', tab.done === 'success');
        el.classList.toggle('done-error', tab.done === 'error');
        el.classList.toggle('read-only', leaves(tab.root).some((p) => p.readOnly));
        const rows = this.paneRowsFor(tab);
        return rows.length ? rows : [el];
      }),
      ...(this.tabAdd ? [this.tabAdd] : []),
    ];
    // Re-inserting nodes restarts their CSS animations: only touch the DOM when the order changed.
    const current = this.$tabs.children;
    if (current.length !== nodes.length || nodes.some((n, i) => current[i] !== n)) {
      this.$tabs.replaceChildren(...nodes);
    }
    this.syncBlink();
    this.postProgress();
    this.saveState();
  }

  /** Reports the worst progress across all tabs to the host, only when it changed. */
  private postProgress(): void {
    let best: Pane['progress'] = { state: 0, value: 0 };
    let label = '';
    for (const tab of this.tabs) {
      const p = this.tabProgress(tab);
      if (PROGRESS_RANK[p.state] > PROGRESS_RANK[best.state]) {
        best = p;
        label = this.tabTitle(tab);
      }
    }
    const key = `${best.state}:${best.value}:${label}`;
    if (key !== this.lastProgress) {
      this.lastProgress = key;
      post({ type: 'progress', state: best.state, value: best.value, label });
    }
  }

  // ---------------------------------------------------------------- tabs

  newTab(opts: SpawnOpts = {}): void {
    const base = this.focused;
    const pane = this.createPane({ cwd: opts.cwd ?? (base?.remoteCwd ? undefined : base?.cwd), profile: opts.profile, remoteCwd: opts.remoteCwd });
    this.addTab(pane, {});
    pane.start();
    this.focusActive();
  }

  /** Wraps a (new or detached) pane tree in a tab and activates it. */
  private addTab(root: LayoutNode, opts: { at?: number; focused?: Pane; snap?: TabSnap; activate?: boolean }): Tab {
    const index = ++this.tabSeq;
    const rootEl = document.createElement('div');
    rootEl.className = 'tab-root';
    this.$content.appendChild(rootEl);

    const el = document.createElement('div');
    el.className = 'tab';
    el.draggable = true;
    el.innerHTML =
      '<span class="icon-wrap"><span class="icon codicon codicon-terminal"></span><span class="progress-ring"></span></span><span class="label"></span><span class="description"></span><span class="count"></span><span class="status"></span><span class="close codicon codicon-close" title="Close"></span>';

    root.parent = null;
    const all = leaves(root);
    const focused = opts.focused ?? all[0];
    const tab: Tab = {
      id: `t${ID_PREFIX}${index}`,
      index,
      root,
      focused,
      customTitle: opts.snap?.title ?? '',
      icon: opts.snap?.icon,
      color: opts.snap?.color,
      el,
      rootEl,
      zoomed: null,
      broadcast: !!opts.snap?.broadcast,
      mru: [focused],
      attention: false,
    };
    const at = opts.at ?? (this.active ? this.tabs.indexOf(this.active) + 1 : this.tabs.length);
    this.tabs.splice(Math.max(0, Math.min(at, this.tabs.length)), 0, tab);
    this.bindTabEvents(tab);
    this.renderTab(tab);
    if (opts.activate !== false) {
      this.activateTab(tab);
    } else {
      this.renderTabBar();
    }
    return tab;
  }

  /** Builds a pane tree from a snapshot (panes created, not started). */
  private buildTree(n: NodeSnap): LayoutNode {
    if (n.kind === 'pane') {
      return this.createPane({ cwd: n.cwd, profile: n.profile, remoteCwd: n.remoteCwd, title: n.title, readOnly: n.readOnly, titleBar: n.titleBar, live: n.live, key: n.key, buffer: n.buffer, process: n.process });
    }
    const a = this.buildTree(n.a);
    const b = this.buildTree(n.b);
    const s: Split = { kind: 'split', dir: n.dir, a, b, ratio: n.ratio, el: null as unknown as HTMLElement, parent: null };
    a.parent = s;
    b.parent = s;
    return s;
  }

  private tabFromSnap(snap: TabSnap, opts: { at?: number; activate?: boolean } = {}): Tab {
    const root = this.buildTree(snap.root);
    const all = leaves(root);
    const tab = this.addTab(root, { ...opts, focused: all[snap.focused] ?? all[0], snap });
    // Start after the tree is in the DOM so panes get their size.
    all.forEach((p) => p.start());
    return tab;
  }

  private snapNode(n: LayoutNode, live: boolean): NodeSnap {
    return n.kind === 'pane'
      ? n.snapshot(live)
      : { kind: 'split', dir: n.dir, ratio: n.ratio, a: this.snapNode(n.a, live), b: this.snapNode(n.b, live) };
  }

  snapshotTab(tab: Tab, live = false): TabSnap {
    const s: TabSnap = { root: this.snapNode(tab.root, live), focused: Math.max(0, leaves(tab.root).indexOf(tab.focused)) };
    if (tab.customTitle) s.title = tab.customTitle;
    if (tab.icon) s.icon = tab.icon;
    if (tab.color) s.color = tab.color;
    if (tab.broadcast) s.broadcast = true;
    return s;
  }

  restore(snap: WindowSnap | undefined, force = false): void {
    if (!snap || (!config.restoreSession && !force)) {
      this.newTab();
      return;
    }
    snap.tabs.forEach((t, i) => this.tabFromSnap(t, { at: i, activate: i === snap.active }));
    if (!this.active && this.tabs[0]) {
      this.activateTab(this.tabs[0]);
    }
  }

  /** Receives a live tab moved from another window. */
  adoptTab(snap: TabSnap): void {
    const tab = this.tabFromSnap(snap, { at: this.tabs.length });
    post({ type: 'adopted', ids: leaves(tab.root).map((p) => p.id) });
    this.focusActive();
  }

  async moveTabToWindow(tab: Tab | null = this.active, target?: string): Promise<void> {
    if (!tab) {
      return;
    }
    const dest = target ?? (await request<string | undefined>((reqId) => ({ type: 'pickWindow', reqId })));
    if (!dest || !this.tabs.includes(tab)) {
      this.focusActive();
      return;
    }
    const snap = this.snapshotTab(tab, true);
    post({ type: 'transferTab', tab: snap, target: dest });
    // Detach without killing: the PTYs now belong to the other window.
    for (const p of leaves(tab.root)) {
      if (this.find.isFor(p)) this.find.hide();
      if (this.markMode.isFor(p)) this.markMode.exit(false);
      this.panes.delete(p.id);
      p.exited = true;
      p.dispose(false);
    }
    this.removeTab(tab);
  }

  duplicateTab(tab: Tab | null = this.active): void {
    if (tab) {
      const snap = this.snapshotTab(tab);
      // A duplicate starts empty with its own buffer key.
      snapLeaves(snap.root).forEach((p) => delete p.key);
      this.tabFromSnap(snap, { at: this.tabs.indexOf(tab) + 1 });
    }
  }

  private rememberClosed(tab: Tab): void {
    const snap = this.snapshotTab(tab);
    const panes = leaves(tab.root);
    snapLeaves(snap.root).forEach((p, i) => (p.buffer = panes[i]?.takeBuffer(true)));
    this.closed.push(snap);
    if (this.closed.length > MAX_CLOSED) {
      this.closed.shift();
    }
  }

  restoreClosedTab(): void {
    const snap = this.closed.pop();
    if (snap) {
      this.tabFromSnap(snap);
    }
  }

  private bindTabEvents(tab: Tab): void {
    const el = tab.el;
    el.addEventListener('mousedown', (e) => {
      if (e.button === 1) {
        e.preventDefault();
        this.closeTab(tab);
      }
    });
    el.addEventListener('click', (e) => {
      if ((e.target as HTMLElement).classList.contains('close')) {
        this.closeTab(tab);
      } else {
        this.activateTab(tab);
      }
    });
    el.addEventListener('dblclick', (e) => {
      if (!(e.target as HTMLElement).classList.contains('close')) {
        this.renameTab(tab);
      }
    });
    el.addEventListener('contextmenu', (e) => {
      if ((e.target as HTMLElement).isContentEditable) {
        return; // Inline rename: edit menu.
      }
      e.preventDefault();
      this.tabMenu(tab, e.clientX, e.clientY);
    });

    this.bindTabDrag(el, () => tab);
  }

  /** Drag & drop tab reorder on a tab row, or on a vertical-list pane row standing for its tab. */
  private bindTabDrag(el: HTMLElement, tabOfEl: () => Tab | undefined): void {
    el.draggable = true;
    el.addEventListener('dragstart', (e) => {
      const tab = tabOfEl();
      if (!tab) {
        return;
      }
      this.dragTab = tab;
      this.tabElements(tab).forEach((x) => x.classList.add('dragged'));
      e.dataTransfer?.setData('text/plain', tab.id);
      if (e.dataTransfer) {
        e.dataTransfer.effectAllowed = 'move';
      }
    });
    el.addEventListener('dragend', () => {
      this.dragTab = null;
      for (const x of this.$tabs.children) {
        x.classList.remove('dragged', 'drop-before', 'drop-after');
      }
    });
    el.addEventListener('dragover', (e) => {
      const tab = tabOfEl();
      if (!this.dragTab || !tab || this.dragTab === tab) {
        return;
      }
      e.preventDefault();
      const after = this.dropAfter(tab, e);
      const els = this.tabElements(tab);
      els.forEach((x) => x.classList.remove('drop-before', 'drop-after'));
      els[after ? els.length - 1 : 0].classList.add(after ? 'drop-after' : 'drop-before');
    });
    el.addEventListener('dragleave', () => {
      const tab = tabOfEl();
      tab && this.tabElements(tab).forEach((x) => x.classList.remove('drop-before', 'drop-after'));
    });
    el.addEventListener('drop', (e) => {
      const tab = tabOfEl();
      tab && this.tabElements(tab).forEach((x) => x.classList.remove('drop-before', 'drop-after'));
      if (this.dragPane) {
        return; // Handled by the document-level pane drop.
      }
      e.preventDefault();
      const moving = this.dragTab;
      if (!moving || !tab || moving === tab) {
        return;
      }
      const after = this.dropAfter(tab, e);
      this.tabs.splice(this.tabs.indexOf(moving), 1);
      this.tabs.splice(this.tabs.indexOf(tab) + (after ? 1 : 0), 0, moving);
      this.renderTabBar();
      this.focusActive();
    });
  }

  /** Elements shown for a tab in the strip: its row, or its pane rows in the vertical list. */
  private tabElements(tab: Tab): HTMLElement[] {
    const rows = leaves(tab.root).map((p) => this.paneRows.get(p)).filter((r): r is HTMLElement => !!r?.isConnected);
    return rows.length ? rows : [tab.el];
  }

  private dropAfter(tab: Tab, e: DragEvent): boolean {
    const els = this.tabElements(tab);
    const a = els[0].getBoundingClientRect();
    const b = els[els.length - 1].getBoundingClientRect();
    return config.orientation === 'vertical' ? e.clientY > (a.top + b.bottom) / 2 : e.clientX > a.left + a.width / 2;
  }

  activateTab(tab: Tab): void {
    this.active = tab;
    tab.attention = false;
    tab.done = undefined;
    this.tabMru = [tab, ...this.tabMru.filter((t) => t !== tab)];
    for (const t of this.tabs) {
      t.rootEl.classList.toggle('visible', t === tab);
    }
    this.renderTabBar();
    leaves(tab.root).forEach((p) => p.scheduleFit());
    this.focusActive();
  }

  mruTabs(): Tab[] {
    return [...this.tabMru.filter((t) => this.tabs.includes(t)), ...this.tabs.filter((t) => !this.tabMru.includes(t))];
  }

  closeTab(tab: Tab | null = this.active): void {
    if (!tab || !this.tabs.includes(tab)) {
      return;
    }
    if (this.find.visible && leaves(tab.root).some((p) => this.find.isFor(p))) {
      this.find.hide();
    }
    this.rememberClosed(tab);
    for (const p of leaves(tab.root)) {
      if (this.markMode.isFor(p)) this.markMode.exit(false);
      this.panes.delete(p.id);
      p.dispose(true);
    }
    this.removeTab(tab);
  }

  closeOtherTabs(tab: Tab | null = this.active): void {
    this.tabs.filter((t) => t !== tab).forEach((t) => this.closeTab(t));
  }

  closeTabsToRight(tab: Tab | null = this.active): void {
    if (tab) {
      this.tabs.slice(this.tabs.indexOf(tab) + 1).forEach((t) => this.closeTab(t));
    }
  }

  private removeTab(tab: Tab): void {
    const i = this.tabs.indexOf(tab);
    if (i < 0) {
      return;
    }
    this.tabs.splice(i, 1);
    this.tabMru = this.tabMru.filter((t) => t !== tab);
    tab.rootEl.remove();
    if (this.tabs.length === 0) {
      this.active = null;
      this.renderTabBar();
      this.flushState();
      post({ type: 'empty' });
      return;
    }
    if (this.active === tab) {
      this.activateTab(this.tabMru[0] ?? this.tabs[Math.min(i, this.tabs.length - 1)]);
    } else {
      this.renderTabBar();
    }
  }

  private inlineEdit(label: HTMLElement, done: (value: string | undefined) => void): void {
    label.contentEditable = 'true';
    label.focus();
    const range = document.createRange();
    range.selectNodeContents(label);
    const sel = window.getSelection();
    sel?.removeAllRanges();
    sel?.addRange(range);
    const finish = (commit: boolean) => {
      label.removeEventListener('keydown', onKey);
      label.removeEventListener('blur', onBlur);
      label.contentEditable = 'false';
      done(commit ? (label.textContent || '').trim() : undefined);
      this.focusActive();
    };
    const onKey = (e: KeyboardEvent) => {
      e.stopPropagation();
      if (e.key === 'Enter') {
        e.preventDefault();
        finish(true);
      } else if (e.key === 'Escape') {
        e.preventDefault();
        finish(false);
      }
    };
    const onBlur = () => finish(true);
    label.addEventListener('keydown', onKey);
    label.addEventListener('blur', onBlur);
  }

  renameTab(tab: Tab | null = this.active): void {
    if (!tab) {
      return;
    }
    const row = this.paneRows.get(tab.focused);
    if (row?.isConnected) {
      this.renamePaneRow(tab.focused, row); // Split tab in the vertical list: no tab row.
      return;
    }
    this.inlineEdit(tab.el.querySelector<HTMLElement>('.label')!, (v) => {
      if (v !== undefined) {
        tab.customTitle = v;
      }
      this.renderTabBar();
    });
  }

  cycleTab(delta: number): void {
    if (!this.active || this.tabs.length < 2) {
      return;
    }
    const i = this.tabs.indexOf(this.active);
    this.activateTab(this.tabs[(i + delta + this.tabs.length) % this.tabs.length]);
  }

  focusTabAt(i: number): void {
    const t = i < 0 ? this.tabs[this.tabs.length - 1] : this.tabs[i];
    if (t) {
      this.activateTab(t);
    }
  }

  moveTab(delta: number): void {
    const tab = this.active;
    if (!tab) {
      return;
    }
    const i = this.tabs.indexOf(tab);
    const j = i + delta;
    if (j < 0 || j >= this.tabs.length) {
      return;
    }
    this.tabs.splice(i, 1);
    this.tabs.splice(j, 0, tab);
    this.renderTabBar();
  }

  allPanes(): Pane[] {
    return [...this.panes.values()];
  }

  // ---------------------------------------------------------------- state

  /** Debounced: persists the session (panel serializer) and sends the tab summary to the host. */
  saveState(): void {
    if (!this.stateTimer) {
      this.stateTimer = window.setTimeout(() => this.flushState(), 300);
    }
  }

  /** Sends the scrollback of panes with new output to the host (session restore). */
  flushBuffers(): void {
    const buffers: Record<string, string> = {};
    let any = false;
    for (const p of this.panes.values()) {
      const b = p.takeBuffer();
      if (b !== undefined) {
        buffers[p.key] = b;
        any = true;
      }
    }
    if (any) {
      post({ type: 'buffers', buffers });
    }
  }

  private flushState(): void {
    clearTimeout(this.stateTimer);
    this.stateTimer = 0;
    const snapshot: WindowSnap = {
      version: 1,
      tabs: this.tabs.map((t) => this.snapshotTab(t)),
      active: this.active ? Math.max(0, this.tabs.indexOf(this.active)) : 0,
    };
    setState(snapshot);
    const tabs: TabSummary[] = this.tabs.map((t) => ({
      id: t.id,
      title: this.tabTitle(t),
      description: this.tabDescription(t),
      icon: t.icon ?? t.focused.icon,
      panes: leaves(t.root).map((p) => ({ id: p.id, title: this.paneTitle(p), cwd: p.cwd })),
    }));
    post({ type: 'state', snapshot, tabs, focusedPane: this.focused?.id });
  }
}

function applyRatio(s: Split): void {
  s.a.el.style.flex = `${s.ratio} 1 0`;
  s.b.el.style.flex = `${1 - s.ratio} 1 0`;
}

/** Quotes a directory for `cd` in the pane's shell. */
function quotePath(p: string, platform: string): string {
  if (!/[\s'"$`\\()&;|<>*?!#~]/.test(p)) {
    return p;
  }
  return platform === 'windows' ? `"${p}"` : `'${p.replace(/'/g, `'\\''`)}'`;
}

let audio: AudioContext | undefined;

function beep(): void {
  try {
    audio ??= new AudioContext();
    const osc = audio.createOscillator();
    const gain = audio.createGain();
    osc.frequency.value = 880;
    gain.gain.setValueAtTime(0.05, audio.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, audio.currentTime + 0.15);
    osc.connect(gain).connect(audio.destination);
    osc.start();
    osc.stop(audio.currentTime + 0.15);
  } catch {
    // Audio unavailable.
  }
}
