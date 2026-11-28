// Screenshot scenarios: window snapshot (tabs / splits), pane contents (mock.js CONTENT names), UI interactions.
const pane = (extra = {}) => ({ kind: 'pane', ...extra });
const split = (dir, a, b, ratio = 0.5) => ({ kind: 'split', dir, ratio, a, b });
const win = (tabs, active = 0) => ({ version: 1, tabs, active });

const DEV_TABS = [
  { root: split('row', pane(), split('col', pane(), pane(), 0.55), 0.55), focused: 0, icon: 'code', color: 'terminal.ansiBlue', title: 'xtermux' },
  { root: pane(), focused: 0, title: 'build-server', icon: 'remote', color: 'terminal.ansiGreen' },
  { root: pane(), focused: 0, title: 'logs', icon: 'output', color: 'terminal.ansiYellow' },
];

/** `xtermux.*` appearance settings as the host sends them (DEFAULT_STYLE of src/shared/protocol.ts). */
const style = (extra = {}) => ({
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
  ...extra,
});

/** Colors of the `xtermux.colorCustomizations` example in docs/user-guide/13-appearance.md. */
export const CUSTOM_COLORS = {
  'terminal.background': '#2e3440',
  'terminal.foreground': '#d8dee9',
  'terminalCursor.foreground': '#d8dee9',
  'terminal.selectionBackground': '#434c5e',
  'terminal.ansiRed': '#bf616a',
  'terminal.ansiGreen': '#a3be8c',
  'terminal.ansiYellow': '#ebcb8b',
  'terminal.ansiBlue': '#81a1c1',
  'terminal.ansiMagenta': '#b48ead',
  'terminal.ansiCyan': '#88c0d0',
  'terminal.ansiBrightRed': '#bf616a',
  'terminal.ansiBrightGreen': '#a3be8c',
  'terminal.ansiBrightYellow': '#ebcb8b',
  'terminal.ansiBrightBlue': '#81a1c1',
  'terminal.ansiBrightCyan': '#8fbcbb',
  'editorGroupHeader.tabsBackground': '#242933',
  'tab.activeBackground': '#2e3440',
  'tab.inactiveBackground': '#242933',
  'focusBorder': '#88c0d0',
};

/** Center of the character `offset` of the first occurrence of `text` in a pane (DOM renderer only). */
async function textPos(page, paneIndex, text, offset = 0) {
  return page.evaluate(
    ([i, t, off]) => {
      const pane = document.querySelectorAll('.pane')[i];
      for (const row of pane.querySelectorAll('.xterm-rows > div')) {
        const col = row.textContent.indexOf(t);
        if (col < 0) continue;
        // Walk the row's text nodes to the wanted character and measure it.
        let target = col + off;
        const walker = document.createTreeWalker(row, NodeFilter.SHOW_TEXT);
        for (let n = walker.nextNode(); n; n = walker.nextNode()) {
          if (target < n.length) {
            const range = document.createRange();
            range.setStart(n, target);
            range.setEnd(n, target + 1);
            const r = range.getBoundingClientRect();
            return { x: r.left + r.width / 2, y: r.top + r.height / 2, cw: r.width };
          }
          target -= n.length;
        }
      }
      throw new Error(`text not found: ${t}`);
    },
    [paneIndex, text, offset],
  );
}

export const SCENARIOS = [
  {
    name: 'hero',
    size: { width: 1280, height: 720 },
    snapshot: win([...DEV_TABS, { root: pane(), focused: 0, title: 'package', icon: 'package' }]),
    panes: ['hero', 'git', 'tests', 'ssh', 'logs', 'progress'],
    run: async (page, h) => {
      await h.output(4, '\x07');
      await page.click('.pane >> nth=0');
    },
  },
  {
    // Animated README hero: commands with decorations, splits, zoom, bell and a progress ring.
    name: 'demo',
    gif: true,
    size: { width: 1200, height: 660 },
    snapshot: win([
      { root: pane(), focused: 0, icon: 'code', color: 'terminal.ansiBlue', title: 'xtermux' },
      DEV_TABS[1],
      DEV_TABS[2],
      { root: pane(), focused: 0, title: 'package', icon: 'package' },
    ]),
    // Spawn order: the 4 restored tabs, then the panes the splits create.
    panes: ['empty', 'ssh', 'logs', 'progress', 'git', 'empty'],
    initialPanes: 4,
    settle: 0,
    run: async (page, h) => {
      const progress = (p) => h.output(3, `\x1b]9;4;1;${p}\x07`);
      await progress(5);
      await page.click('.pane >> nth=0');
      // Park the mouse off the future splitters (hover highlights them).
      await page.mouse.move(1, 1);
      await h.frame(900);
      await h.type('npm run compile');
      await page.keyboard.press('Enter');
      await h.finish(0, 'npm run compile', 'buildFail', 2);
      await progress(20);
      await h.frame(1600);
      await h.action('splitRight');
      await page.waitForTimeout(400);
      await progress(35);
      await h.frame(1300);
      await h.action('splitDown');
      await page.waitForTimeout(400);
      await h.frame(500);
      await h.type('npm test');
      await page.keyboard.press('Enter');
      await h.finish(5, 'npm test', 'tests');
      await progress(55);
      await h.output(2, '\x07');
      await h.frame(1600);
      await h.action('toggleZoom');
      await page.waitForTimeout(200);
      await progress(70);
      await h.frame(1400);
      await h.action('toggleZoom');
      await h.action('focusLeft');
      await page.waitForTimeout(200);
      await h.frame(500);
      await h.type('npm run compile');
      await page.keyboard.press('Enter');
      await h.finish(0, 'npm run compile', 'buildOk');
      await progress(90);
      await h.frame(1200);
      await progress(100);
      await h.frame(2500);
    },
  },
  {
    name: 'tabs',
    size: { width: 1100, height: 300 },
    clip: { x: 0, y: 0, width: 1100, height: 120 },
    snapshot: win([
      ...DEV_TABS,
      { root: pane(), focused: 0, title: 'package', icon: 'package' },
      { root: pane(), focused: 0 },
    ]),
    panes: ['build', 'git', 'tests', 'ssh', 'logs', 'progress', 'empty'],
    run: async (page, h) => {
      await h.output(4, '\x07');
      await h.output(5, '\x1b]9;4;1;64\x07');
      await page.hover('.tab >> nth=3');
    },
  },
  {
    name: 'vertical-tabs',
    size: { width: 1200, height: 560 },
    config: { orientation: 'vertical', tabSidebarWidth: 220 },
    snapshot: win(DEV_TABS),
    panes: ['build', 'git', 'tests', 'ssh', 'logs'],
  },
  {
    name: 'tab-context-menu',
    size: { width: 900, height: 620 },
    snapshot: win(DEV_TABS),
    panes: ['ls', 'git', 'tests', 'ssh', 'logs'],
    run: async (page) => page.click('.tab >> nth=0', { button: 'right', position: { x: 60, y: 12 } }),
  },
  {
    name: 'profile-menu',
    size: { width: 900, height: 420 },
    snapshot: win([{ root: pane(), focused: 0 }]),
    panes: ['ls'],
    run: async (page) => page.click('#btn-profiles'),
  },
  {
    name: 'settings-menu',
    size: { width: 900, height: 540 },
    snapshot: win([{ root: pane(), focused: 0 }]),
    panes: ['ls'],
    run: async (page) => page.click('#btn-settings'),
  },
  {
    name: 'panes',
    size: { width: 1200, height: 640 },
    config: { paneTitleBar: 'always' },
    snapshot: win([
      {
        root: split('row', split('col', pane({ title: 'compile' }), pane({ title: 'tests' }), 0.5), split('col', pane({ title: 'watch' }), pane({ title: 'prod', readOnly: true }), 0.4), 0.5),
        focused: 0,
        icon: 'code',
        title: 'xtermux',
      },
    ]),
    panes: ['build', 'tests', 'watch', 'ssh'],
  },
  {
    name: 'broadcast',
    size: { width: 1200, height: 420 },
    snapshot: win([{ root: split('row', pane(), split('row', pane(), pane())), focused: 0, broadcast: true, icon: 'broadcast', title: 'fleet' }]),
    panes: [
      { content: 'web1', process: 'ssh', profile: 'web-1' },
      { content: 'web2', process: 'ssh', profile: 'web-2' },
      { content: 'web3', process: 'ssh', profile: 'web-3' },
    ],
    run: async (page) => {
      await page.click('.pane >> nth=0');
      await page.keyboard.type('sudo apt update');
    },
  },
  {
    name: 'pane-drag',
    size: { width: 1200, height: 560 },
    config: { gpuAcceleration: 'off' },
    snapshot: win([{ root: split('row', pane(), pane()), focused: 0, icon: 'code', title: 'xtermux' }, { root: pane(), focused: 0, title: 'logs' }]),
    panes: ['ls', 'git', 'logs'],
    settle: 100,
    run: async (page) => {
      const a = await page.locator('.pane >> nth=0').boundingBox();
      const b = await page.locator('.pane >> nth=1').boundingBox();
      await page.keyboard.down('Alt');
      await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
      await page.mouse.down();
      await page.mouse.move(a.x + a.width / 2 + 40, a.y + a.height / 2, { steps: 4 });
      await page.mouse.move(b.x + b.width / 2, b.y + b.height - 30, { steps: 8 });
    },
  },
  {
    name: 'shell-integration',
    size: { width: 1000, height: 520 },
    snapshot: win([{ root: pane(), focused: 0 }]),
    panes: ['build'],
    run: async (page) => {
      await page.locator('.cmd-deco').first().click();
    },
  },
  {
    name: 'links',
    size: { width: 1000, height: 280 },
    config: { gpuAcceleration: 'off' },
    snapshot: win([{ root: pane(), focused: 0 }]),
    panes: ['links'],
    run: async (page) => {
      const p = await textPos(page, 0, 'src/webview/layout.ts', 4);
      await page.keyboard.down('Control');
      await page.mouse.move(p.x - 20, p.y);
      await page.mouse.move(p.x, p.y, { steps: 3 });
      await page.waitForTimeout(900);
    },
  },
  {
    name: 'find',
    size: { width: 1000, height: 480 },
    snapshot: win([{ root: pane(), focused: 0, title: 'logs', icon: 'output' }]),
    panes: ['logs'],
    run: async (page, h) => {
      await h.action('find');
      await page.waitForTimeout(200);
      await page.keyboard.type('ERROR');
    },
  },
  {
    name: 'mark-mode',
    size: { width: 1000, height: 420 },
    snapshot: win([{ root: pane(), focused: 0 }]),
    panes: ['git'],
    run: async (page, h) => {
      await page.click('.pane >> nth=0');
      await h.action('markMode');
      await page.waitForTimeout(150);
      // Block selection of the commit hashes column.
      for (let i = 0; i < 11; i++) await page.keyboard.press('ArrowUp');
      await page.keyboard.press('Home');
      await page.keyboard.press('b');
      for (let i = 0; i < 5; i++) await page.keyboard.press('Shift+ArrowDown');
      for (let i = 0; i < 6; i++) await page.keyboard.press('Shift+ArrowRight');
    },
  },
  {
    name: 'toolbar',
    size: { width: 1100, height: 360 },
    config: {
      toolbar: ['duplicatePane', 'toggleZoom', 'separator', 'git-status', 'dev-layout', 'separator', 'openSession', 'toggleTabOrientation'],
      customActions: [
        { id: 'git-status', name: 'Git status', icon: 'git-commit' },
        { id: 'dev-layout', name: 'Dev layout', icon: 'layout-sidebar-right' },
      ],
    },
    snapshot: win([{ root: pane(), focused: 0 }]),
    panes: ['git'],
    clip: { x: 500, y: 0, width: 600, height: 36 },
  },
  {
    name: 'toolbar-menu',
    size: { width: 1100, height: 360 },
    config: {
      toolbar: ['duplicatePane', 'toggleZoom', 'separator', 'git-status', 'dev-layout', 'separator', 'openSession', 'toggleTabOrientation'],
      customActions: [
        { id: 'git-status', name: 'Git status', icon: 'git-commit' },
        { id: 'dev-layout', name: 'Dev layout', icon: 'layout-sidebar-right' },
      ],
    },
    snapshot: win([{ root: pane(), focused: 0 }]),
    panes: ['git'],
    run: async (page) => {
      await page.click('#toolbar > * >> nth=3', { button: 'right', position: { x: 4, y: 4 } });
    },
  },
  {
    name: 'tab-switcher',
    size: { width: 1100, height: 520 },
    snapshot: win([...DEV_TABS, { root: pane(), focused: 0, title: 'package', icon: 'package' }]),
    panes: ['build', 'git', 'tests', 'ssh', 'logs', 'empty'],
    run: async (page, h) => {
      for (const i of [2, 1, 3, 0]) {
        await page.click(`.tab >> nth=${i}`);
        await page.waitForTimeout(80);
      }
      await page.click('.pane >> nth=0');
      await page.keyboard.down('Control');
      await h.action('tabSwitcher');
    },
  },
  {
    // Shift+right-click inside a finished command: copy / select entries for that command.
    name: 'pane-context-menu',
    size: { width: 1000, height: 720 },
    snapshot: win([{ root: pane(), focused: 0 }]),
    panes: ['git'],
    run: async (page) => {
      const p = await textPos(page, 0, 'Restore sessions', 2);
      await page.keyboard.down('Shift');
      await page.mouse.click(p.x, p.y, { button: 'right' });
      await page.keyboard.up('Shift');
    },
  },
  {
    name: 'selection-highlight',
    size: { width: 1000, height: 440 },
    snapshot: win([{ root: pane(), focused: 0, title: 'logs', icon: 'output' }]),
    panes: ['logs'],
    run: async (page) => {
      const p = await textPos(page, 0, 'upstream timeout', 3);
      await page.mouse.dblclick(p.x, p.y);
    },
  },
  {
    // OSC 9;4: 64 % bar (top left), indeterminate border (bottom left), error ring on the "migrate" tab.
    // The focused pane is the right one: its focus border would hide the progress of the others.
    name: 'progress',
    size: { width: 1100, height: 420 },
    snapshot: win([
      { root: split('row', split('col', pane(), pane()), pane(), 0.55), focused: 2, icon: 'package', title: 'release' },
      { root: pane(), focused: 0, icon: 'database', title: 'migrate' },
      { root: pane(), focused: 0, icon: 'output', title: 'logs' },
    ]),
    panes: ['progress', 'indeterminate', 'watch', 'deployError', 'logs'],
  },
  {
    // Restored session: saved scrollback, "Restored" bar, then the relaunched shell.
    name: 'session-restore',
    size: { width: 1100, height: 400 },
    before: (page) => page.clock.setFixedTime(new Date('2026-11-27T18:42:00')),
    snapshot: win([
      { root: split('row', pane({ buffer: '@build' }), pane({ buffer: '@tests' })), focused: 0, icon: 'code', color: 'terminal.ansiBlue', title: 'xtermux' },
      { root: pane({ buffer: '@ssh' }), focused: 0, title: 'build-server', icon: 'remote', color: 'terminal.ansiGreen' },
    ]),
    panes: ['empty', 'empty', 'ssh'],
  },
  {
    name: 'theme-light',
    theme: 'light-modern',
    size: { width: 1200, height: 560 },
    snapshot: win(DEV_TABS),
    panes: ['build', 'git', 'tests', 'ssh', 'logs'],
  },
  {
    name: 'color-customizations',
    size: { width: 1200, height: 560 },
    config: { style: style({ colors: CUSTOM_COLORS }) },
    snapshot: win(DEV_TABS),
    panes: ['build', 'git', 'tests', 'ssh', 'logs'],
  },
];
