import * as os from 'os';
import * as vscode from 'vscode';
import { getBindings } from './keymap';
import { listProfiles } from './profiles';
import { type CustomAction, parseCustomActions } from './shared/customActions';
import { normalizeFontFamily, withSymbolFallbacks } from './shared/format';
import { DEFAULT_STYLE } from './shared/protocol';
import type { CursorStyle, CursorStyleInactive, Orientation, StyleConfig, TerminalConfig } from './shared/protocol';

export const PLATFORM: TerminalConfig['platform'] =
  process.platform === 'darwin' ? 'mac' : process.platform === 'win32' ? 'windows' : 'linux';

const DEFAULT_WORD_SEPARATORS = ' ()[]{}\',"`─‘’“”|';

function decorationsMode(v: string | boolean): TerminalConfig['decorations'] {
  if (v === false) {
    return 'never';
  }
  return v === 'gutter' || v === 'overviewRuler' || v === 'never' ? v : 'both';
}

export const clampWidth = (w: number): number => Math.round(Math.min(600, Math.max(80, Number(w) || 180)));

/** Collects `terminal.integrated.*` (with `xtermux.*` overrides) for the webview. */
export function readConfig(): TerminalConfig {
  const tx = vscode.workspace.getConfiguration('xtermux');
  const t = vscode.workspace.getConfiguration('terminal.integrated');
  const editor = vscode.workspace.getConfiguration('editor');

  const multiLine = t.get<boolean | string>('enableMultiLinePasteWarning', 'auto');
  const gpu = t.get<string>('gpuAcceleration', 'auto');

  return {
    platform: PLATFORM,
    windowsBuild: PLATFORM === 'windows' ? Number(os.release().split('.')[2]) || 0 : 0,
    orientation: tx.get<Orientation>('tabOrientation', 'horizontal'),
    tabPosition: tx.get<string>('tabPosition', 'start') === 'end' ? 'end' : 'start',
    fontFamily: withSymbolFallbacks(normalizeFontFamily(tx.get<string>('fontFamily') || t.get<string>('fontFamily') || editor.get<string>('fontFamily') || 'monospace')),
    fontSize: tx.get<number>('fontSize') || t.get<number>('fontSize') || editor.get<number>('fontSize') || 14,
    fontWeight: String(t.get('fontWeight', 'normal')),
    fontWeightBold: String(t.get('fontWeightBold', 'bold')),
    lineHeight: t.get<number>('lineHeight', 1) || 1,
    letterSpacing: t.get<number>('letterSpacing', 0),
    cursorStyle: t.get<CursorStyle>('cursorStyle', 'block'),
    cursorStyleInactive: t.get<CursorStyleInactive>('cursorStyleInactive', 'outline'),
    cursorBlinking: t.get<boolean>('cursorBlinking', false),
    cursorWidth: t.get<number>('cursorWidth', 1),
    scrollback: t.get<number>('scrollback', 1000),
    copyOnSelection: t.get<boolean>('copyOnSelection', false),
    minimumContrastRatio: t.get<number>('minimumContrastRatio', 4.5),
    drawBoldTextInBrightColors: t.get<boolean>('drawBoldTextInBrightColors', true),
    fastScrollSensitivity: t.get<number>('fastScrollSensitivity', 5),
    mouseWheelScrollSensitivity: t.get<number>('mouseWheelScrollSensitivity', 1),
    smoothScrolling: t.get<boolean>('smoothScrolling', false),
    altClickMovesCursor: t.get<boolean>('altClickMovesCursor', true),
    macOptionIsMeta: t.get<boolean>('macOptionIsMeta', false),
    wordSeparators: tx.get<string>('wordSeparators') || t.get<string>('wordSeparators', DEFAULT_WORD_SEPARATORS),
    ctrlCopyPaste: tx.get<boolean>('ctrlCopyPaste', true),
    gpuAcceleration: gpu === 'on' || gpu === 'off' ? gpu : 'auto',
    enableBell: t.get<boolean>('enableBell', false),
    enableVisualBell: t.get<boolean>('enableVisualBell', false),
    enableMultiLinePasteWarning:
      multiLine === false ? 'never' : multiLine === 'always' || multiLine === 'never' ? multiLine : 'auto',
    shellIntegration: t.get<boolean>('shellIntegration.enabled', true),
    sendKeybindingsToShell: t.get<boolean>('sendKeybindingsToShell', false),
    decorations: decorationsMode(t.get<string | boolean>('shellIntegration.decorationsEnabled', 'both')),
    tabTitle: t.get<string>('tabs.title', '${process}'),
    tabDescription: t.get<string>('tabs.description', '${task}${separator}${local}${separator}${cwdFolder}'),
    workspaceFolder: vscode.workspace.workspaceFolders?.[0]?.uri.fsPath ?? '',
    profiles: listProfiles().map((p) => ({ name: p.name, icon: p.icon, color: p.color, isDefault: p.isDefault })),
    hostname: os.hostname(),
    bindings: getBindings(),
    restoreSession: tx.get<boolean>('restoreSession', true),
    tabSidebarWidth: clampWidth(tx.get<number>('tabSidebarWidth', 180)),
    paneTitleBar: tx.get<TerminalConfig['paneTitleBar']>('paneTitleBar', 'never'),
    notifications: tx.get<TerminalConfig['notifications']>('notifications', 'unfocused'),
    notifyCommandFinished: tx.get<number>('notifyCommandFinished', 10),
    pasteFilters: tx.get<string[]>('pasteFilters', []),
    highlightSelection: tx.get<boolean>('highlightSelection', true),
    unfocusedPaneOpacity: Math.min(1, Math.max(0.2, tx.get<number>('unfocusedPaneOpacity', 0.85))),
    reduceMotion: tx.get<TerminalConfig['reduceMotion']>('reduceMotion', 'auto'),
    toolbar: tx.get<string[]>('toolbar', ['toggleZoom', 'splitDown', 'splitRight', 'openSession', 'toggleTabOrientation']),
    customActions: readCustomActions().map((x) => ({ id: x.id, name: x.name ?? x.id, icon: x.icon })),
    style: readStyle(tx),
  };
}

const clamp = (v: unknown, min: number, max: number, def: number): number => {
  const n = Number(v);
  return Number.isFinite(n) ? Math.round(Math.min(max, Math.max(min, n))) : def;
};

function readStyle(tx: vscode.WorkspaceConfiguration): StyleConfig {
  const d = DEFAULT_STYLE;
  const pad = tx.get<Partial<StyleConfig['padding']>>('terminalPadding') ?? {};
  const side = (k: keyof StyleConfig['padding']) => clamp(pad[k], 0, 100, d.padding[k]);
  const rawColors = tx.get<Record<string, unknown>>('colorCustomizations') ?? {};
  const colors: Record<string, string> = {};
  for (const [id, c] of Object.entries(rawColors)) {
    if (typeof c === 'string' && c.trim() && /^[\w.-]+$/.test(id)) {
      colors[id] = c.trim();
    }
  }
  return {
    padding: { top: side('top'), right: side('right'), bottom: side('bottom'), left: side('left') },
    splitterSize: clamp(tx.get('splitterSize'), 1, 20, d.splitterSize),
    paneBorderWidth: clamp(tx.get('paneBorderWidth'), 0, 6, d.paneBorderWidth),
    paneBorderRadius: clamp(tx.get('paneBorderRadius'), 0, 30, d.paneBorderRadius),
    tabHeight: clamp(tx.get('tabHeight'), 0, 80, d.tabHeight),
    tabMaxWidth: clamp(tx.get('tabMaxWidth'), 60, 1000, d.tabMaxWidth),
    tabFontFamily: tx.get<string>('tabFontFamily', '').trim(),
    tabFontSize: clamp(tx.get('tabFontSize'), 0, 40, d.tabFontSize),
    paneTitleBarHeight: clamp(tx.get('paneTitleBarHeight'), 14, 60, d.paneTitleBarHeight),
    colors,
    customCss: tx.get<string>('customCss', ''),
  };
}

export function readCustomActions(): CustomAction[] {
  return parseCustomActions(vscode.workspace.getConfiguration('xtermux').get<unknown>('actions', []));
}

/** Normalized process name for `xtermux.reviveCommands` lookups. */
export const reviveKey = (name: string): string => name.trim().toLowerCase().replace(/\.exe$/, '');

/** Command to relaunch a restored pane whose saved foreground process was `name`. */
export function reviveCommand(name: string | undefined): string | undefined {
  if (!name) {
    return undefined;
  }
  const map = vscode.workspace.getConfiguration('xtermux').get<Record<string, unknown>>('reviveCommands', {});
  const key = reviveKey(name);
  for (const [k, v] of Object.entries(map ?? {})) {
    if (reviveKey(k) === key && typeof v === 'string' && v.trim()) {
      return v;
    }
  }
  return undefined;
}
