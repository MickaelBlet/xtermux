// Renders the documentation screenshots (docs/images/*.png) from the real webview bundle
// (media/webview.js) with a fake extension host (mock.js) and the Dark Modern theme.
// Scenarios (scenarios.mjs) may set `theme` (theme-<name>.css, default dark-modern) and `before(page)` (runs before load).
// `initialPanes`: panes spawned on load when `run` creates more. `gif: true` scenarios render docs/images/<name>.gif instead: `run` captures frames with `h.frame(holdMs)` (needs ffmpeg).
// Usage: npm run screenshots [-- name...]   Fonts: XTERMUX_SHOT_FONTS=<dir with CascadiaMono.ttf + segoeui.ttf>.
import { createServer } from 'node:http';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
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
  const page = await browser.newPage({ viewport: size, deviceScaleFactor: s.gif ? 1 : 2 });
  const frames = s.gif ? { dir: mkdtempSync(join(tmpdir(), 'xtermux-gif-')), list: [] } : undefined;
  page.on('pageerror', (e) => console.error(`[${s.name}] page error:`, e.message));
  const shot = { theme: s.theme, config: { ...BASE_CONFIG, ...s.config }, snapshot: s.snapshot, panes: s.panes ?? [] };
  await page.addInitScript((v) => (window.__SHOT__ = v), shot);
  try {
    if (s.before) await s.before(page);
    await page.goto(`${base}/script/screenshots/harness.html`);
    await page.evaluate(() => Promise.all([document.fonts.load("13px 'Shot Mono'"), document.fonts.load("13px 'Shot UI'")]));
    await page.waitForFunction((n) => window.__shot.spawned.length >= n, s.initialPanes ?? ((s.panes ?? []).length || 1));
    await page.waitForTimeout(700);
    if (s.run) await s.run(page, helpers(page, frames));
    await page.waitForTimeout(s.settle ?? 300);
    if (frames) writeGif(frames, join(out, `${s.name}.gif`));
    else await page.screenshot({ path: join(out, `${s.name}.png`), clip: s.clip });
    console.log(`✔ ${s.name}`);
  } catch (e) {
    failed++;
    console.error(`✘ ${s.name}: ${e.message}`);
  }
  if (frames) rmSync(frames.dir, { recursive: true, force: true });
  await page.close();
}
await browser.close();
server.close();
process.exit(failed ? 1 : 0);

/** Frames (PNG + hold time) → looping GIF with one palette for the whole animation. */
function writeGif(frames, file) {
  if (!frames.list.length) throw new Error('no frames captured');
  const last = frames.list[frames.list.length - 1].file;
  const list = frames.list.map((f) => `file '${f.file}'\nduration ${(f.hold / 1000).toFixed(3)}`).join('\n') + `\nfile '${last}'\n`;
  writeFileSync(join(frames.dir, 'list.txt'), list);
  const vf = 'split[a][b];[a]palettegen=max_colors=128:stats_mode=full[p];[b][p]paletteuse=dither=none:diff_mode=rectangle';
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'concat', '-safe', '0', '-i', join(frames.dir, 'list.txt'), '-vf', vf, '-vsync', 'vfr', '-loop', '0', file]);
}

function helpers(page, frames) {
  /** Captures a GIF frame shown for `hold` ms (gif scenarios). */
  const frame = async (hold = 100) => {
    if (!frames) return;
    const file = join(frames.dir, `${String(frames.list.length).padStart(4, '0')}.png`);
    await page.waitForTimeout(40);
    await page.screenshot({ path: file });
    frames.list.push({ file, hold });
  };
  return {
    frame,
    /** Types `text` in the focused pane, one frame per character. */
    type: async (text, hold = 70) => {
      for (const ch of text) {
        await page.keyboard.type(ch);
        await frame(hold);
      }
    },
    finish: (paneIndex, line, out, exit) =>
      page.evaluate(([i, l, o, e]) => window.__shot.send({ type: 'output', id: window.__shot.spawned[i].id, data: window.__shot.finish(l, o, e) }), [paneIndex, line, out, exit]),
    action: (name, args) => page.evaluate(([n, a]) => window.__shot.send({ type: 'action', name: n, args: a }), [name, args]),
    output: (paneIndex, data) => page.evaluate(([i, d]) => window.__shot.send({ type: 'output', id: window.__shot.spawned[i].id, data: d }), [paneIndex, data]),
    send: (msg) => page.evaluate((m) => window.__shot.send(m), msg),
    wait: (ms) => page.waitForTimeout(ms),
  };
}
