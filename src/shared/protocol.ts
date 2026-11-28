// Messages exchanged between the extension host and the webview.

import type { TabSnap, WindowSnap } from './snapshot';

export type Orientation = 'horizontal' | 'vertical';
export type CursorStyle = 'block' | 'underline' | 'bar';
export type CursorStyleInactive = 'outline' | 'block' | 'underline' | 'bar' | 'none';

/** `xtermux.*` settings the webview settings menu may write. */
export const SETTING_KEYS = ['tabOrientation', 'tabPosition', 'paneTitleBar', 'restoreSession', 'notifications', 'highlightSelection'] as const;
export type SettingKey = (typeof SETTING_KEYS)[number];

export interface TerminalConfig {
  platform: 'linux' | 'mac' | 'windows';
  /** Windows build number (ConPTY heuristics in xterm.js); 0 elsewhere. */
  windowsBuild: number;
  orientation: Orientation;
  /** Tab bar side: `start` = top / left, `end` = bottom / right. */
  tabPosition: 'start' | 'end';
  fontFamily: string;
  fontSize: number;
  fontWeight: string;
  fontWeightBold: string;
  lineHeight: number;
  letterSpacing: number;
  cursorStyle: CursorStyle;
  cursorStyleInactive: CursorStyleInactive;
  cursorBlinking: boolean;
  cursorWidth: number;
  scrollback: number;
  copyOnSelection: boolean;
  minimumContrastRatio: number;
  drawBoldTextInBrightColors: boolean;
  fastScrollSensitivity: number;
  mouseWheelScrollSensitivity: number;
  smoothScrolling: boolean;
  altClickMovesCursor: boolean;
  macOptionIsMeta: boolean;
  wordSeparators: string;
  /** Ctrl+C (with a selection) copies and Ctrl+V pastes, on Linux and Windows. */
  ctrlCopyPaste: boolean;
  gpuAcceleration: 'auto' | 'on' | 'off';
  enableBell: boolean;
  enableVisualBell: boolean;
  enableMultiLinePasteWarning: 'auto' | 'always' | 'never';
  shellIntegration: boolean;
  sendKeybindingsToShell: boolean;
  decorations: 'both' | 'gutter' | 'overviewRuler' | 'never';
  tabTitle: string;
  tabDescription: string;
  workspaceFolder: string;
  profiles: ProfileInfo[];
  /** Local host name, to tell remote OSC 7 directories apart. */
  hostname: string;
  /** Effective `xtermux.*` keybindings: xterm lets these keys through to VS Code. */
  bindings: { command: string; chords: string[] }[];
  restoreSession: boolean;
  /** Width (px) of the vertical tab sidebar. */
  tabSidebarWidth: number;
  paneTitleBar: 'never' | 'multiple' | 'always';
  notifications: 'off' | 'unfocused' | 'always';
  notifyCommandFinished: number;
  pasteFilters: string[];
  highlightSelection: boolean;
  unfocusedPaneOpacity: number;
  reduceMotion: 'auto' | 'on' | 'off';
  toolbar: string[];
  customActions: { id: string; name: string; icon?: string }[];
  style: StyleConfig;
}

/** Appearance overrides (`xtermux.*`); 0 / empty means the built-in default. */
export interface StyleConfig {
  padding: { top: number; right: number; bottom: number; left: number };
  splitterSize: number;
  paneBorderWidth: number;
  paneBorderRadius: number;
  tabHeight: number;
  tabMaxWidth: number;
  tabFontFamily: string;
  tabFontSize: number;
  paneTitleBarHeight: number;
  /** VS Code color id (`terminal.background`) -> CSS color, Xtermux only. */
  colors: Record<string, string>;
  customCss: string;
}

export const DEFAULT_STYLE: StyleConfig = {
  padding: { top: 4, right: 0, bottom: 0, left: 6 },
  splitterSize: 4,
  paneBorderWidth: 1,
  paneBorderRadius: 6,
  tabHeight: 0,
  tabMaxWidth: 220,
  tabFontFamily: '',
  tabFontSize: 0,
  paneTitleBarHeight: 22,
  colors: {},
  customCss: '',
};

export interface ProfileInfo {
  name: string;
  icon?: string;
  color?: string;
  isDefault: boolean;
}

export interface LinkCandidate {
  /** Raw path text as found in the terminal. */
  path: string;
}

export interface ResolvedLink {
  path: string;
  /** Absolute resolved path, undefined when it does not exist. */
  resolved?: string;
  isDir?: boolean;
}

export type OpenLinkTarget =
  | { kind: 'url'; uri: string }
  | { kind: 'file'; path: string; line?: number; col?: number }
  | { kind: 'dir'; path: string }
  | { kind: 'search'; text: string }
  | { kind: 'web'; query: string };

export interface QuickPickItemMsg {
  label: string;
  description?: string;
  detail?: string;
  separator?: boolean;
  picked?: boolean;
}

export interface TabSummary {
  id: string;
  title: string;
  description: string;
  icon?: string;
  panes: { id: string; title: string; cwd?: string }[];
}

export type FromWebview =
  | { type: 'ready' }
  | { type: 'spawn'; id: string; cols: number; rows: number; cwd?: string; profile?: string; remoteCwd?: string; revive?: string }
  | { type: 'input'; id: string; data: string }
  | { type: 'resize'; id: string; cols: number; rows: number }
  | { type: 'kill'; id: string }
  | { type: 'copy'; text: string }
  | { type: 'requestPaste'; id: string }
  | { type: 'confirmPaste'; reqId: number; lines: number }
  | { type: 'resolveLinks'; reqId: number; cwd?: string; paths: string[] }
  | { type: 'openLink'; target: OpenLinkTarget; cwd?: string }
  | { type: 'setOrientation'; orientation: Orientation }
  | { type: 'setTabSidebarWidth'; width: number }
  /** Writes `xtermux.toolbar` (drag & drop reorder, toolbar context menu). */
  | { type: 'setToolbar'; ids: string[] }
  /** Writes one whitelisted `xtermux.*` setting (settings menu). */
  | { type: 'setSetting'; key: SettingKey; value: unknown }
  | { type: 'readClipboard'; reqId: number }
  | { type: 'empty' }
  /** Session state for restore + summary for tab search / window pickers. */
  | { type: 'state'; snapshot: WindowSnap; tabs: TabSummary[]; focusedPane?: string }
  /** Scrollback of panes whose content changed, by buffer key (session restore). */
  | { type: 'buffers'; buffers: Record<string, string> }
  /** Runs a `xtermux.*` command (toolbar buttons for host actions, custom actions). */
  | { type: 'command'; id: string; args?: unknown }
  | { type: 'quickPick'; reqId: number; title?: string; placeholder?: string; items: QuickPickItemMsg[]; canPickMany?: boolean; history?: 'command' | 'directory' }
  | { type: 'pickWindow'; reqId: number }
  | { type: 'transferTab'; tab: TabSnap; target: string }
  | { type: 'adopted'; ids: string[] }
  | { type: 'history'; kind: 'command' | 'directory'; value: string }
  | { type: 'notify'; paneId: string; title: string; body: string }
  /** Window-wide OSC 9;4 progress (state 0 clears it), shown in VS Code's status bar. */
  | { type: 'progress'; state: number; value: number; label: string }
  | { type: 'saveFile'; reqId: number; name: string; content: string }
  | { type: 'focused' };

export type ToWebview =
  | ({ type: 'config' } & TerminalConfig)
  | { type: 'output'; id: string; data: string }
  | { type: 'exit'; id: string; code: number }
  | { type: 'paste'; id: string; text: string }
  | { type: 'pasteConfirmed'; reqId: number; ok: boolean }
  | { type: 'linksResolved'; reqId: number; links: ResolvedLink[] }
  | { type: 'processName'; id: string; name: string }
  | { type: 'spawned'; id: string; profile: string; icon?: string; color?: string; nonce: string; cwd: string }
  | { type: 'action'; name: string; args?: unknown }
  /** Generic response to a webview request (`quickPick`, `pickWindow`, `saveFile`). */
  | { type: 'response'; reqId: number; value: unknown }
  | { type: 'adoptTab'; tab: TabSnap }
  | { type: 'restore'; snapshot: WindowSnap | undefined; force?: boolean };
