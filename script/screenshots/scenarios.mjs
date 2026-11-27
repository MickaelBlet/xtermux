// Screenshot scenarios: window snapshot (tabs / splits), pane contents (mock.js CONTENT names), UI interactions.
const pane = (extra = {}) => ({ kind: 'pane', ...extra });
const split = (dir, a, b, ratio = 0.5) => ({ kind: 'split', dir, ratio, a, b });
const win = (tabs, active = 0) => ({ version: 1, tabs, active });

const DEV_TABS = [
  { root: split('row', pane(), split('col', pane(), pane(), 0.55), 0.55), focused: 0, icon: 'code', color: 'terminal.ansiBlue', title: 'xtermux' },
  { root: pane(), focused: 0, title: 'build-server', icon: 'remote', color: 'terminal.ansiGreen' },
  { root: pane(), focused: 0, title: 'logs', icon: 'output', color: 'terminal.ansiYellow' },
];

/** Center of the first terminal cell range showing `text` (DOM renderer only). */
async function textPos(page, paneIndex, text, offset = 0) {
  return page.evaluate(
    ([i, t, off]) => {
      const pane = document.querySelectorAll('.pane')[i];
      const rows = [...pane.querySelectorAll('.xterm-rows > div')];
      const screen = pane.querySelector('.xterm-screen').getBoundingClientRect();
      const cols = pane.querySelector('.xterm-rows > div').textContent.length || 80;
      for (let r = 0; r < rows.length; r++) {
        const col = rows[r].textContent.indexOf(t);
        if (col >= 0) {
          const rr = rows[r].getBoundingClientRect();
          const cw = rr.width / Math.max(cols, rows[r].textContent.length) || 8;
          return { x: screen.left + (col + off + 0.5) * (screen.width / cols), y: rr.top + rr.height / 2, cw };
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
    snapshot: win(DEV_TABS),
    panes: ['build', 'git', 'tests', 'ssh', 'logs'],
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
        root: split('row', split('col', pane({ title: 'compile' }), pane({ title: 'tests' }), 0.5), split('col', pane({ title: 'watch' }), pane({ title: 'prod' }), 0.4), 0.5),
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
    size: { width: 1000, height: 400 },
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
      for (let i = 0; i < 3; i++) await page.keyboard.press('ArrowUp');
      await page.keyboard.press('Home');
      for (let i = 0; i < 4; i++) await page.keyboard.press('Shift+ArrowUp');
      for (let i = 0; i < 4; i++) await page.keyboard.press('Shift+Control+ArrowRight');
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
];
