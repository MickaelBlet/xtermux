// Catalog of every Xtermux action. Each one is a `xtermux.<id>` VS Code command;
// `package.json` contributes are generated from it (`npm run gen`).

export interface ActionDef {
  id: string;
  title: string;
  icon?: string;
  /** Default keys (VS Code syntax) for Linux / Windows. */
  keys?: string[];
  /** Default keys on macOS (falls back to `keys`). */
  mac?: string[];
  /** Handled by the extension host instead of the webview. */
  host?: boolean;
  /** Hidden from the toolbar picker (needs arguments or makes no sense as a button). */
  noToolbar?: boolean;
}

const a = (id: string, title: string, extra: Omit<ActionDef, 'id' | 'title'> = {}): ActionDef => ({ id, title, ...extra });

export const ACTIONS: ActionDef[] = [
  // Windows.
  a('open', 'Open in New Window', { icon: 'multiple-windows', host: true }),
  a('openHere', 'Open in Editor', { icon: 'terminal', host: true }),
  a('newWindow', 'New Xtermux Window', { icon: 'empty-window', host: true }),
  a('toggleTabOrientation', 'Toggle Tab Orientation (Horizontal/Vertical)', { icon: 'layout', host: true }),
  a('moveTabToNewWindow', 'Move Tab to New Window', { icon: 'multiple-windows' }),
  a('moveTabToWindow', 'Move Tab to Window...', { icon: 'arrow-swap' }),
  a('searchTabs', 'Search Tabs...', { icon: 'search', host: true }),
  a('saveSessionAs', 'Save Session As...', { icon: 'save', host: true }),
  a('openSession', 'Open Session...', { icon: 'history', host: true }),

  // Tabs.
  a('newTab', 'New Tab', { icon: 'add', keys: ['ctrl+shift+t'] }),
  a('newTabWithProfile', 'New Tab with Profile...', { icon: 'chevron-down' }),
  a('duplicateTab', 'Duplicate Tab', { icon: 'copy' }),
  a('closeTab', 'Close Tab', { icon: 'close' }),
  a('closeOtherTabs', 'Close Other Tabs', { icon: 'close-all' }),
  a('closeTabsToRight', 'Close Tabs to the Right', { icon: 'close-all' }),
  a('restoreClosedTab', 'Restore Last Closed Tab', { icon: 'history', keys: ['ctrl+alt+shift+t'], mac: ['cmd+alt+shift+t'] }),
  a('nextTab', 'Next Tab', { icon: 'arrow-right', keys: ['ctrl+pagedown'] }),
  a('previousTab', 'Previous Tab', { icon: 'arrow-left', keys: ['ctrl+pageup'] }),
  a('tabSwitcher', 'Switch Tab (Most Recently Used)', { keys: ['ctrl+tab'], noToolbar: true }),
  a('tabSwitcherReverse', 'Switch Tab Backward (Most Recently Used)', { keys: ['ctrl+shift+tab'], noToolbar: true }),
  ...Array.from({ length: 9 }, (_, i) => a(`focusTab${i + 1}`, `Focus Tab ${i + 1}`, { noToolbar: true })),
  a('focusLastTab', 'Focus Last Tab', { noToolbar: true }),
  a('moveTabLeft', 'Move Tab Left', { icon: 'arrow-left' }),
  a('moveTabRight', 'Move Tab Right', { icon: 'arrow-right' }),
  a('renameTab', 'Rename Tab...', { icon: 'edit' }),
  a('changeTabColor', 'Change Tab Color...', { icon: 'symbol-color' }),
  a('changeTabIcon', 'Change Tab Icon...', { icon: 'symbol-misc' }),
  a('toggleBroadcastInput', 'Toggle Broadcast Input to All Panes of the Tab', { icon: 'broadcast' }),

  // Panes.
  a('splitRight', 'Split Right', { icon: 'split-horizontal', keys: ['ctrl+shift+e'] }),
  a('splitDown', 'Split Down', { icon: 'split-vertical', keys: ['ctrl+shift+o'] }),
  a('duplicatePane', 'Duplicate Pane', { icon: 'split-horizontal', keys: ['ctrl+shift+5'], mac: ['cmd+\\'] }),
  a('closePane', 'Kill Terminal (Close Pane)', { icon: 'trash', keys: ['ctrl+shift+w'] }),
  a('closeOtherPanes', 'Close Other Panes', { icon: 'close-all' }),
  a('focusLeft', 'Focus Pane Left', { keys: ['alt+left'], noToolbar: true }),
  a('focusRight', 'Focus Pane Right', { keys: ['alt+right'], noToolbar: true }),
  a('focusUp', 'Focus Pane Above', { keys: ['alt+up'], noToolbar: true }),
  a('focusDown', 'Focus Pane Below', { keys: ['alt+down'], noToolbar: true }),
  a('focusNextPane', 'Focus Next Pane', { noToolbar: true }),
  a('focusPreviousPane', 'Focus Previous Pane', { noToolbar: true }),
  a('focusLastPane', 'Focus Most Recently Used Pane', { noToolbar: true }),
  a('resizePaneLeft', 'Resize Pane Left', { keys: ['alt+shift+left'], noToolbar: true }),
  a('resizePaneRight', 'Resize Pane Right', { keys: ['alt+shift+right'], noToolbar: true }),
  a('resizePaneUp', 'Resize Pane Up', { keys: ['alt+shift+up'], noToolbar: true }),
  a('resizePaneDown', 'Resize Pane Down', { keys: ['alt+shift+down'], noToolbar: true }),
  a('swapPaneLeft', 'Swap Pane Left', { noToolbar: true }),
  a('swapPaneRight', 'Swap Pane Right', { noToolbar: true }),
  a('swapPaneUp', 'Swap Pane Up', { noToolbar: true }),
  a('swapPaneDown', 'Swap Pane Down', { noToolbar: true }),
  a('toggleZoom', 'Toggle Pane Zoom', { icon: 'screen-full', keys: ['ctrl+shift+x'] }),
  a('toggleSplitOrientation', 'Toggle Split Orientation', { icon: 'layout' }),
  a('movePaneToNewTab', 'Move Pane to New Tab', { icon: 'empty-window' }),
  a('movePaneToTab', 'Move Pane to Tab...', { icon: 'arrow-swap' }),
  a('renamePane', 'Rename Pane...', { icon: 'edit' }),
  a('toggleReadOnly', 'Toggle Read-Only', { icon: 'lock' }),
  a('togglePaneTitleBar', 'Toggle Pane Title Bar', { icon: 'window' }),

  // Text and clipboard.
  a('copy', 'Copy', { icon: 'copy', noToolbar: true }),
  a('paste', 'Paste', { icon: 'clippy' }),
  a('selectAll', 'Select All', { noToolbar: true }),
  a('copyAsHtml', 'Copy as HTML', { icon: 'code' }),
  a('copyAsAnsi', 'Copy as ANSI', { icon: 'symbol-color' }),
  a('copyAsSingleLine', 'Copy as Single Line', { icon: 'copy' }),
  a('exportBuffer', 'Export Buffer to File...', { icon: 'save' }),
  a('clear', 'Clear Terminal', { icon: 'clear-all', mac: ['cmd+k'] }),
  a('markMode', 'Toggle Mark Mode (Keyboard Selection)', { icon: 'whitespace', keys: ['ctrl+shift+m'], mac: ['cmd+shift+m'] }),
  a('searchWeb', 'Search the Web for Selection', { icon: 'globe' }),
  a('sendInput', 'Send Input', { noToolbar: true }),

  // Find and navigation.
  a('find', 'Find', { icon: 'search', keys: ['ctrl+f'], mac: ['cmd+f'] }),
  a('findNext', 'Find Next', { keys: ['f3'], mac: ['cmd+g', 'f3'], noToolbar: true }),
  a('findPrevious', 'Find Previous', { keys: ['shift+f3'], mac: ['cmd+shift+g', 'shift+f3'], noToolbar: true }),
  a('scrollToPreviousCommand', 'Scroll to Previous Command', { keys: ['ctrl+up'], mac: ['cmd+up'], noToolbar: true }),
  a('scrollToNextCommand', 'Scroll to Next Command', { keys: ['ctrl+down'], mac: ['cmd+down'], noToolbar: true }),
  a('selectToPreviousCommand', 'Select to Previous Command', { keys: ['ctrl+shift+up'], mac: ['cmd+shift+up'], noToolbar: true }),
  a('selectToNextCommand', 'Select to Next Command', { keys: ['ctrl+shift+down'], mac: ['cmd+shift+down'], noToolbar: true }),
  a('copyLastCommand', 'Copy Last Command', { icon: 'copy', noToolbar: true }),
  a('copyLastCommandOutput', 'Copy Last Command Output', { icon: 'copy' }),
  a('copyLastCommandAndOutput', 'Copy Last Command and Output', { icon: 'copy', noToolbar: true }),
  a('scrollToTop', 'Scroll to Top', { keys: ['ctrl+home'], mac: ['cmd+home'], noToolbar: true }),
  a('scrollToBottom', 'Scroll to Bottom', { keys: ['ctrl+end'], mac: ['cmd+end'], noToolbar: true }),
  a('scrollLineUp', 'Scroll Up (Line)', { keys: ['ctrl+alt+pageup'], mac: ['alt+cmd+pageup'], noToolbar: true }),
  a('scrollLineDown', 'Scroll Down (Line)', { keys: ['ctrl+alt+pagedown'], mac: ['alt+cmd+pagedown'], noToolbar: true }),
  a('scrollPageUp', 'Scroll Up (Page)', { mac: ['cmd+pageup'], noToolbar: true }),
  a('scrollPageDown', 'Scroll Down (Page)', { mac: ['cmd+pagedown'], noToolbar: true }),
  a('addMark', 'Add Scroll Mark', { icon: 'bookmark' }),
  a('scrollToPreviousMark', 'Scroll to Previous Mark', { icon: 'arrow-up', noToolbar: true }),
  a('scrollToNextMark', 'Scroll to Next Mark', { icon: 'arrow-down', noToolbar: true }),
  a('clearMarks', 'Clear Scroll Marks', { icon: 'clear-all' }),

  // Shell.
  a('runRecentCommand', 'Run Recent Command...', { icon: 'history', keys: ['ctrl+alt+r'], mac: ['ctrl+alt+r'] }),
  a('goToRecentDirectory', 'Go to Recent Directory...', { icon: 'folder-opened', keys: ['ctrl+g'], mac: ['ctrl+g'] }),
  a('runAction', 'Run Action...', { icon: 'play', host: true }),
  a('openSettingsMenu', 'Settings Menu', { icon: 'settings-gear' }),
  a('openSettings', 'Open Settings', { icon: 'settings', host: true }),
  a('customizeToolbar', 'Customize Toolbar...', { icon: 'gear', host: true, noToolbar: true }),
];

export const ACTION_IDS = new Set(ACTIONS.map((x) => x.id));
export const actionById = (id: string): ActionDef | undefined => ACTIONS.find((x) => x.id === id);

/** Default key list for one action on a platform. */
export function defaultKeys(def: ActionDef, mac: boolean): string[] {
  return (mac ? def.mac ?? def.keys : def.keys) ?? [];
}
