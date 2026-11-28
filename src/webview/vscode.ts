import { DEFAULT_STYLE, type FromWebview, type TerminalConfig } from '../shared/protocol';

declare function acquireVsCodeApi(): { postMessage(msg: unknown): void; setState(s: unknown): void; getState(): unknown };

const api = acquireVsCodeApi();

export function post(msg: FromWebview): void {
  api.postMessage(msg);
}

/** Persisted webview state (session restore through the panel serializer). */
export function setState(s: unknown): void {
  api.setState(s);
}

/** Window-unique prefix so PTY ids never collide across Xtermux windows. */
export const ID_PREFIX = Math.random().toString(36).slice(2, 7);

/** Live configuration pushed by the host (mutated in place). */
export const config: TerminalConfig = {
  platform: 'linux',
  windowsBuild: 0,
  orientation: 'horizontal',
  tabPosition: 'start',
  fontFamily: 'monospace',
  fontSize: 14,
  fontWeight: 'normal',
  fontWeightBold: 'bold',
  lineHeight: 1,
  letterSpacing: 0,
  cursorStyle: 'block',
  cursorStyleInactive: 'outline',
  cursorBlinking: false,
  cursorWidth: 1,
  scrollback: 1000,
  copyOnSelection: false,
  minimumContrastRatio: 4.5,
  drawBoldTextInBrightColors: true,
  fastScrollSensitivity: 5,
  mouseWheelScrollSensitivity: 1,
  smoothScrolling: false,
  altClickMovesCursor: true,
  macOptionIsMeta: false,
  wordSeparators: ' ()[]{}\',"`─‘’“”|',
  ctrlCopyPaste: true,
  gpuAcceleration: 'auto',
  enableBell: false,
  enableVisualBell: false,
  enableMultiLinePasteWarning: 'auto',
  shellIntegration: true,
  sendKeybindingsToShell: false,
  decorations: 'both',
  tabTitle: '${process}',
  tabDescription: '${cwdFolder}',
  workspaceFolder: '',
  profiles: [],
  hostname: '',
  bindings: [],
  restoreSession: true,
  tabSidebarWidth: 180,
  paneTitleBar: 'never',
  notifications: 'unfocused',
  notifyCommandFinished: 10,
  pasteFilters: [],
  highlightSelection: true,
  unfocusedPaneOpacity: 0.85,
  reduceMotion: 'auto',
  toolbar: ['toggleZoom', 'splitDown', 'splitRight', 'openSession', 'toggleTabOrientation'],
  customActions: [],
  style: DEFAULT_STYLE,
};

export const isMac = (): boolean => config.platform === 'mac';

/** Request/response helper over postMessage. */
let reqSeq = 0;
const waiting = new Map<number, (v: unknown) => void>();

export function request<T>(build: (reqId: number) => FromWebview): Promise<T> {
  const reqId = ++reqSeq;
  return new Promise<T>((resolve) => {
    waiting.set(reqId, resolve as (v: unknown) => void);
    post(build(reqId));
  });
}

export function resolveRequest(reqId: number, value: unknown): void {
  waiting.get(reqId)?.(value);
  waiting.delete(reqId);
}
