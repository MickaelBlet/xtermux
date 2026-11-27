// Renders the documentation screenshots (docs/images/*.png) from the real webview bundle
// (media/webview.js) with a fake extension host (mock.js) and the Dark Modern theme.
// Usage: npm run screenshots [-- name...]   Fonts: XTERMUX_SHOT_FONTS=<dir with CascadiaMono.ttf + segoeui.ttf>.
import { createServer } from 'node:http';
import { existsSync, mkdirSync, readFileSync, statSync } from 'node:fs';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { SCENARIOS } from './scenarios.mjs';

const root = fileURLToPath(new URL('../..', import.meta.url));
const out = join(root, 'docs', 'images');
mkdirSync(out, { recursive: true });

function findFont(names) {
  const dirs = [process.env.XTERMUX_SHOT_FONTS, '/mnt/c/Windows/Fonts', 'C:/Windows/Fonts', '/Library/Fonts', '/usr/share/fonts/truetype/dejavu'];
  for (const d of dirs) {
    for (const n of names) {
      if (d && existsSync(join(d, n))) return join(d, n);
    }
  }
  return undefined;
}
const FONTS = {
  'mono.ttf': findFont(['CascadiaMono.ttf', 'CascadiaCode.ttf', 'DejaVuSansMono.ttf']),
  'ui.ttf': findFont(['segoeui.ttf', 'DejaVuSans.ttf']),
};

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.ttf': 'font/ttf', '.svg': 'image/svg+xml', '.png': 'image/png' };
const server = createServer((req, res) => {
  const url = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  let file = url.startsWith('/__fonts/') ? FONTS[url.slice(9)] : normalize(join(root, url));
  if (!file || (!url.startsWith('/__fonts/') && !file.startsWith(root)) || !existsSync(file) || statSync(file).isDirectory()) {
    res.writeHead(404).end();
    return;
  }
  res.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream' });
  res.end(readFileSync(file));
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${server.address().port}`;

const BASE_CONFIG = {
  platform: 'linux',
  fontFamily: "'Shot Mono', monospace",
  fontSize: 13,
  lineHeight: 1.15,
  hostname: 'workstation',
  workspaceFolder: '/home/dev/projects/xtermux',
  cursorBlinking: false,
  // Headless WebGL (SwiftShader) is flaky for panes created hidden: the DOM renderer is deterministic.
  gpuAcceleration: 'off',
  reduceMotion: 'on',
  profiles: [
    { name: 'zsh', icon: 'terminal', isDefault: true },
    { name: 'bash', icon: 'terminal-bash', isDefault: false },
    { name: 'pwsh', icon: 'terminal-powershell', isDefault: false },
    { name: 'build-server', icon: 'remote', isDefault: false },
    { name: 'Ubuntu-24.04', icon: 'terminal-ubuntu', isDefault: false },
  ],
};

const only = process.argv.slice(2);
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
let failed = 0;
for (const s of SCENARIOS) {
  if (only.length && !only.includes(s.name)) continue;
  const size = s.size ?? { width: 1100, height: 620 };
  const page = await browser.newPage({ viewport: size, deviceScaleFactor: 2 });
  page.on('pageerror', (e) => console.error(`[${s.name}] page error:`, e.message));
  const shot = { config: { ...BASE_CONFIG, ...s.config }, snapshot: s.snapshot, panes: s.panes ?? [] };
  await page.addInitScript((v) => (window.__SHOT__ = v), shot);
  try {
    await page.goto(`${base}/script/screenshots/harness.html`);
    await page.evaluate(() => Promise.all([document.fonts.load("13px 'Shot Mono'"), document.fonts.load("13px 'Shot UI'")]));
    await page.waitForFunction((n) => window.__shot.spawned.length >= n, (s.panes ?? []).length || 1);
    await page.waitForTimeout(700);
    if (s.run) await s.run(page, helpers(page));
    await page.waitForTimeout(s.settle ?? 300);
    await page.screenshot({ path: join(out, `${s.name}.png`), clip: s.clip });
    console.log(`✔ ${s.name}`);
  } catch (e) {
    failed++;
    console.error(`✘ ${s.name}: ${e.message}`);
  }
  await page.close();
}
await browser.close();
server.close();
process.exit(failed ? 1 : 0);

function helpers(page) {
  return {
    action: (name, args) => page.evaluate(([n, a]) => window.__shot.send({ type: 'action', name: n, args: a }), [name, args]),
    output: (paneIndex, data) => page.evaluate(([i, d]) => window.__shot.send({ type: 'output', id: window.__shot.spawned[i].id, data: d }), [paneIndex, data]),
    send: (msg) => page.evaluate((m) => window.__shot.send(m), msg),
    wait: (ms) => page.waitForTimeout(ms),
  };
}
