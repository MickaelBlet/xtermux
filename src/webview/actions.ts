import { actionById } from '../shared/actions';
import type { Layout } from './layout';
import { openSettingsMenu } from './settingsMenu';
import { post } from './vscode';

type Handler = (l: Layout, args: any) => unknown;

const pane = (fn: (p: NonNullable<Layout['focused']>, l: Layout) => void): Handler => (l) => l.focused && fn(l.focused, l);

const HANDLERS: Record<string, Handler> = {
  // Windows / tabs.
  moveTabToNewWindow: (l) => l.moveTabToWindow(l.active, 'new'),
  moveTabToWindow: (l) => l.moveTabToWindow(l.active),
  newTab: (l, a) => l.newTab(a?.profile ? { profile: String(a.profile) } : {}),
  newTabWithProfile: (l) => l.pickProfile(),
  duplicateTab: (l) => l.duplicateTab(),
  closeTab: (l) => l.closeTab(),
  closeOtherTabs: (l) => l.closeOtherTabs(),
  closeTabsToRight: (l) => l.closeTabsToRight(),
  restoreClosedTab: (l) => l.restoreClosedTab(),
  nextTab: (l) => l.cycleTab(1),
  previousTab: (l) => l.cycleTab(-1),
  tabSwitcher: (l) => l.switcher.show(1),
  tabSwitcherReverse: (l) => l.switcher.show(-1),
  focusLastTab: (l) => l.focusTabAt(-1),
  moveTabLeft: (l) => l.moveTab(-1),
  moveTabRight: (l) => l.moveTab(1),
  renameTab: (l) => l.renameTab(),
  changeTabColor: (l) => l.active && l.colorMenu(l.active),
  changeTabIcon: (l) => l.active && l.iconMenu(l.active),
  toggleBroadcastInput: (l) => l.toggleBroadcast(),

  // Panes.
  splitRight: (l) => l.split('row'),
  splitDown: (l) => l.split('col'),
  duplicatePane: (l) => l.duplicatePane(),
  closePane: pane((p, l) => l.closePane(p, true)),
  closeOtherPanes: (l) => l.closeOtherPanes(),
  focusLeft: (l) => l.focusDirection('left'),
  focusRight: (l) => l.focusDirection('right'),
  focusUp: (l) => l.focusDirection('up'),
  focusDown: (l) => l.focusDirection('down'),
  focusNextPane: (l) => l.focusPaneCycle(1),
  focusPreviousPane: (l) => l.focusPaneCycle(-1),
  focusLastPane: (l) => l.focusLastPane(),
  resizePaneLeft: (l) => l.resizePane('left'),
  resizePaneRight: (l) => l.resizePane('right'),
  resizePaneUp: (l) => l.resizePane('up'),
  resizePaneDown: (l) => l.resizePane('down'),
  swapPaneLeft: (l) => l.swapPane('left'),
  swapPaneRight: (l) => l.swapPane('right'),
  swapPaneUp: (l) => l.swapPane('up'),
  swapPaneDown: (l) => l.swapPane('down'),
  toggleZoom: (l) => l.toggleZoom(),
  toggleSplitOrientation: (l) => l.toggleSplitOrientation(),
  movePaneToNewTab: (l) => l.movePaneToNewTab(),
  movePaneToTab: (l) => l.pickTabForPane(),
  renamePane: (l) => l.renamePane(),
  toggleReadOnly: (l) => l.toggleReadOnly(),
  togglePaneTitleBar: (l) => l.togglePaneTitleBar(),
  openSettingsMenu: (l) => openSettingsMenu(l),
  focusPane: (l, a) => typeof a?.id === 'string' && l.focusPaneById(a.id),

  // Text.
  copy: pane((p) => p.copy()),
  paste: pane((p) => p.requestPaste()),
  selectAll: pane((p) => p.term.selectAll()),
  copyAsHtml: (l) => l.copyAs(l.focused, 'html'),
  copyAsAnsi: (l) => l.copyAs(l.focused, 'ansi'),
  copyAsSingleLine: (l) => l.copyAs(l.focused, 'line'),
  exportBuffer: (l) => l.exportBuffer(l.focused),
  clear: pane((p) => p.clear()),
  markMode: pane((p, l) => l.markMode.toggle(p)),
  searchWeb: (l) => l.searchWeb(l.focused),

  // Find / navigation.
  find: (l) => l.showFind(),
  findNext: (l) => (l.find.visible ? l.find.findNext() : l.showFind()),
  findPrevious: (l) => (l.find.visible ? l.find.findPrevious() : l.showFind()),
  scrollToPreviousCommand: pane((p) => p.si.scrollToCommand(-1)),
  scrollToNextCommand: pane((p) => p.si.scrollToCommand(1)),
  selectToPreviousCommand: pane((p) => p.si.selectToCommand(-1)),
  selectToNextCommand: pane((p) => p.si.selectToCommand(1)),
  copyLastCommand: pane((p, l) => l.copyCommand(p, p.si.lastCommand(), 'command')),
  copyLastCommandOutput: pane((p, l) => l.copyCommand(p, p.si.lastCommand(), 'output')),
  copyLastCommandAndOutput: pane((p, l) => l.copyCommand(p, p.si.lastCommand(), 'both')),
  scrollToTop: pane((p) => p.term.scrollToTop()),
  scrollToBottom: pane((p) => p.term.scrollToBottom()),
  scrollLineUp: pane((p) => p.term.scrollLines(-1)),
  scrollLineDown: pane((p) => p.term.scrollLines(1)),
  scrollPageUp: pane((p) => p.term.scrollPages(-1)),
  scrollPageDown: pane((p) => p.term.scrollPages(1)),
  addMark: pane((p) => p.addMark()),
  scrollToPreviousMark: pane((p) => p.scrollToMark(-1)),
  scrollToNextMark: pane((p) => p.scrollToMark(1)),
  clearMarks: pane((p) => p.clearMarks()),

  // Shell.
  runRecentCommand: (l) => l.runRecent('command'),
  goToRecentDirectory: (l) => l.runRecent('directory'),
};

HANDLERS.sendInput = (l, a) => {
  const text = typeof a === 'string' ? a : typeof a?.text === 'string' ? a.text : '';
  if (l.focused && text) {
    l.input(l.focused, text);
  }
};

for (let i = 1; i <= 9; i++) {
  HANDLERS[`focusTab${i}`] = (l) => l.focusTabAt(i - 1);
}

/** Runs a webview action; host-only and custom actions go through VS Code commands. */
export function runAction(l: Layout, name: string, args?: unknown): void {
  const h = HANDLERS[name];
  if (h) {
    void h(l, args);
  } else if (actionById(name)) {
    post({ type: 'command', id: name, args });
  } else {
    post({ type: 'command', id: 'runAction', args: { id: name } });
  }
}

export const hasHandler = (name: string): boolean => name in HANDLERS;
