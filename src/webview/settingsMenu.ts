import type { SettingKey, TerminalConfig } from '../shared/protocol';
import { type MenuEntry, showMenu } from './contextMenu';
import type { Layout } from './layout';
import { config, post } from './vscode';

const set = (key: SettingKey, value: unknown) => post({ type: 'setSetting', key, value });

const TAB_SIDES: [TerminalConfig['orientation'], TerminalConfig['tabPosition'], string][] = [
  ['horizontal', 'start', 'Top'],
  ['horizontal', 'end', 'Bottom'],
  ['vertical', 'start', 'Left'],
  ['vertical', 'end', 'Right'],
];

function choice<K extends keyof TerminalConfig>(
  title: string,
  key: SettingKey,
  current: TerminalConfig[K],
  options: [TerminalConfig[K], string][],
): MenuEntry[] {
  return [
    { label: title, disabled: true, run: () => undefined },
    ...options.map(([value, label]) => ({ label: `    ${label}`, checked: current === value, run: () => set(key, value) })),
  ];
}

/** "Tab Position" header plus Top / Bottom / Left / Right choices. */
export function tabPositionEntries(): MenuEntry[] {
  return [
    { label: 'Tab Position', disabled: true, run: () => undefined },
    ...TAB_SIDES.map(([orientation, position, label]) => ({
      label: `    ${label}`,
      checked: config.orientation === orientation && config.tabPosition === position,
      run: () => {
        set('tabOrientation', orientation);
        set('tabPosition', position);
      },
    })),
  ];
}

/** Quick toggles for `xtermux.*` settings; anchored under the gear button by default. */
export function openSettingsMenu(layout: Layout, x?: number, y?: number): void {
  if (x === undefined || y === undefined) {
    const r = document.getElementById('btn-settings')!.getBoundingClientRect();
    x = r.left;
    y = r.bottom;
  }
  showMenu(
    x,
    y,
    [
      ...tabPositionEntries(),
      '-',
      ...choice<'paneTitleBar'>('Pane Title Bar', 'paneTitleBar', config.paneTitleBar, [
        ['never', 'Never'],
        ['multiple', 'With Several Panes'],
        ['always', 'Always'],
      ]),
      '-',
      ...choice<'notifications'>('Notifications', 'notifications', config.notifications, [
        ['off', 'Off'],
        ['unfocused', 'When Unfocused'],
        ['always', 'Always'],
      ]),
      '-',
      { label: 'Restore Session', checked: config.restoreSession, run: () => set('restoreSession', !config.restoreSession) },
      { label: 'Highlight Selection', checked: config.highlightSelection, run: () => set('highlightSelection', !config.highlightSelection) },
      '-',
      { label: 'Customize Toolbar...', icon: 'tools', run: () => post({ type: 'command', id: 'customizeToolbar' }) },
      { label: 'Reset Toolbar', run: () => post({ type: 'command', id: 'customizeToolbar', args: { reset: true } }) },
      '-',
      { label: 'Open Settings', icon: 'settings-gear', run: () => post({ type: 'command', id: 'openSettings' }) },
    ],
    () => layout.focusActive(),
  );
}
