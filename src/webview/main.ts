import './canvasFontFix';
import type { ToWebview } from '../shared/protocol';
import { parseWindowSnap } from '../shared/snapshot';
import { runAction } from './actions';
import { installKeybindings, keyFor } from './keybindings';
import { Layout } from './layout';
import { applyTabSidebarWidth, installTabSidebarSash } from './sidebarSash';
import { applyStyle } from './style';
import { terminalTheme } from './theme';
import { showMenu } from './contextMenu';
import { openSettingsMenu } from './settingsMenu';
import { installToolbarMenu, renderToolbar } from './toolbar';
import { config, post, request, resolveRequest } from './vscode';
import { BUNDLED_FONTS } from '../shared/format';

const $tabs = document.getElementById('tabs')!;
const $content = document.getElementById('content')!;
const $toolbar = document.getElementById('toolbar')!;
const layout = new Layout($tabs, $content);

// `+` and profile buttons, rendered right after the last tab.
const $tabAdd = document.createElement('div');
$tabAdd.className = 'tab-add';
$tabAdd.innerHTML =
  '<button id="btn-new" class="codicon codicon-add"></button><button id="btn-profiles" class="codicon codicon-chevron-down"></button>';
layout.tabAdd = $tabAdd;
let started = false;

function applyOrientation(): void {
  document.body.classList.toggle('tabs-vertical', config.orientation === 'vertical');
  document.body.classList.toggle('tabs-horizontal', config.orientation !== 'vertical');
  document.body.classList.toggle('tabs-end', config.tabPosition === 'end');
  document.body.classList.toggle('gutter', config.decorations === 'both' || config.decorations === 'gutter');
  document.body.style.setProperty('--unfocused-opacity', String(config.unfocusedPaneOpacity));
  applyReduceMotion();
  applyTabSidebarWidth();
}

const reducedMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');

function applyReduceMotion(): void {
  const on = config.reduceMotion === 'on' || (config.reduceMotion === 'auto' && reducedMotionQuery.matches);
  document.body.classList.toggle('reduce-motion', on);
}
reducedMotionQuery.addEventListener('change', applyReduceMotion);

function setBackground(): void {
  document.body.style.setProperty('--xtermux-bg', terminalTheme().background ?? '');
}

function applyButtons(): void {
  const t = (id: string, label: string, cmd: string) => {
    const k = keyFor(cmd);
    document.getElementById(id)!.title = k ? `${label} (${k})` : label;
  };
  t('btn-new', 'New Terminal', 'newTab');
  t('btn-profiles', 'Launch Profile...', 'newTabWithProfile');
  t('btn-settings', 'Settings', 'openSettingsMenu');
}

function applyAll(): void {
  applyStyle();
  setBackground();
  layout.allPanes().forEach((p) => p.applyConfig());
  for (const t of layout.tabs) {
    // Title bar visibility depends on `xtermux.paneTitleBar`.
    layout.onMetaChange(t.focused);
  }
  layout.renderTabBar();
  renderToolbar(layout, $toolbar);
  applyButtons();
}

// Theme changes: VS Code updates CSS variables on <html> and the theme class on <body>.
const onTheme = () => {
  setBackground();
  layout.allPanes().forEach((p) => p.applyTheme());
};
new MutationObserver(onTheme).observe(document.documentElement, { attributes: true, attributeFilter: ['style', 'class'] });
new MutationObserver(onTheme).observe(document.body, { attributes: true, attributeFilter: ['class'] });

const fitAll = () => layout.allPanes().forEach((p) => p.scheduleFit());
const remeasureAll = () => layout.allPanes().forEach((p) => p.remeasure());
let lastDpr = window.devicePixelRatio;
/** DPR changes (zoom, moving the webview to another window) invalidate measurements and the glyph atlas. */
function checkDpr(): void {
  if (window.devicePixelRatio !== lastDpr) {
    lastDpr = window.devicePixelRatio;
    remeasureAll();
  }
}
/**
 * Snap the app height down to whole device pixels: with fractional scaling (e.g. 125%) the
 * viewport can end mid-pixel and the bottom pane border gets clipped. A maximized window on
 * Windows also loses its last device pixels under the screen edge (measured: 2px), so keep
 * them free there.
 */
const MAXIMIZED_BOTTOM_CLIP = 2;
function snapAppHeight(): void {
  const dpr = window.devicePixelRatio || 1;
  const h = document.documentElement.getBoundingClientRect().height;
  const maximized = outerWidth >= screen.availWidth && outerHeight >= screen.availHeight;
  const devicePx = Math.floor(h * dpr) - (maximized ? MAXIMIZED_BOTTOM_CLIP : 0);
  // Set on #app, not <html>: <html> style changes trigger the theme observer.
  document.getElementById('app')?.style.setProperty('height', `${devicePx / dpr}px`);
}
snapAppHeight();
window.addEventListener('resize', () => {
  snapAppHeight();
  checkDpr();
  fitAll();
});
document.fonts?.addEventListener('loadingdone', remeasureAll);
void document.fonts?.ready.then(remeasureAll);
// Canvas/WebGL text does not trigger @font-face downloads: load the bundled fallbacks up front
// (each completion fires 'loadingdone', which rebuilds the glyph atlas).
BUNDLED_FONTS.forEach((f) => void document.fonts?.load(`14px "${f}"`).catch(() => undefined));
document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && (checkDpr(), fitAll()));
(function watchDpr() {
  matchMedia(`(resolution: ${window.devicePixelRatio}dppx)`).addEventListener(
    'change',
    () => {
      snapAppHeight();
      checkDpr();
      fitAll();
      watchDpr();
    },
    { once: true },
  );
})();
/** Panels are often created, then moved to an auxiliary window: re-measure once things settle. */
const settle = () => [300, 1500].forEach((ms) => setTimeout(remeasureAll, ms));

window.addEventListener('message', (ev: MessageEvent<ToWebview>) => {
  const m = ev.data;
  switch (m.type) {
    case 'config': {
      const { type: _t, ...rest } = m;
      Object.assign(config, rest);
      applyOrientation();
      applyAll();
      break;
    }
    case 'restore':
      if (!started) {
        started = true;
        layout.restore(parseWindowSnap(m.snapshot), m.force === true);
        settle();
      }
      break;
    case 'adoptTab': {
      started = true;
      // Live tab from another Xtermux window (carries PTY ids and buffers).
      if (m.tab?.root) {
        layout.adoptTab(m.tab);
        settle();
      }
      break;
    }
    case 'action':
      runAction(layout, m.name, m.args);
      break;
    case 'response':
      resolveRequest(m.reqId, m.value);
      break;
    case 'output':
      layout.panes.get(m.id)?.term.write(m.data);
      break;
    case 'exit':
      layout.onPaneExit(m.id);
      break;
    case 'paste':
      void layout.panes.get(m.id)?.paste(m.text);
      break;
    case 'pasteConfirmed':
      resolveRequest(m.reqId, m.ok);
      break;
    case 'linksResolved':
      resolveRequest(m.reqId, m.links);
      break;
    case 'processName': {
      const p = layout.panes.get(m.id);
      if (p) {
        p.processName = m.name;
        layout.onMetaChange(p);
      }
      break;
    }
    case 'spawned': {
      const p = layout.panes.get(m.id);
      if (p) {
        p.profile = m.profile;
        p.icon = m.icon;
        p.color = m.color;
        p.initialCwd = m.cwd;
        p.si.nonce = m.nonce;
        layout.onMetaChange(p);
      }
      break;
    }
  }
});

installKeybindings(layout, [layout.markMode, layout.switcher]);
installToolbarMenu(layout, document.getElementById('tabbar-actions')!);
installTabSidebarSash(layout, document.getElementById('tabbar')!);

$tabAdd.querySelector('#btn-new')!.addEventListener('click', () => layout.newTab());
$tabAdd.querySelector('#btn-profiles')!.addEventListener('click', (e) => layout.profileMenu(e.currentTarget as HTMLElement));
document.getElementById('btn-settings')!.addEventListener('click', () => openSettingsMenu(layout));

/** Cut / Copy / Paste / Select All for text fields (find input, inline rename). */
function editMenu(field: HTMLElement, x: number, y: number): void {
  const selected = () => (field instanceof HTMLInputElement ? field.value.slice(field.selectionStart ?? 0, field.selectionEnd ?? 0) : String(window.getSelection() ?? ''));
  const hasSel = !!selected();
  const copy = () => post({ type: 'copy', text: selected() });
  showMenu(
    x,
    y,
    [
      { label: 'Cut', disabled: !hasSel, run: () => (copy(), document.execCommand('delete')) },
      { label: 'Copy', icon: 'copy', disabled: !hasSel, run: copy },
      {
        label: 'Paste',
        icon: 'clippy',
        run: () => void request<string>((reqId) => ({ type: 'readClipboard', reqId })).then((text) => {
          field.focus();
          document.execCommand('insertText', false, text.replace(/\r?\n/g, ' '));
        }),
      },
      '-',
      { label: 'Select All', run: () => (field instanceof HTMLInputElement ? field.select() : document.execCommand('selectAll')) },
    ],
    () => field.focus(),
    { keepFocus: true },
  );
}

// Never show the native webview menu: specific handlers ran first (and called preventDefault).
document.addEventListener('contextmenu', (e) => {
  if (e.defaultPrevented) {
    return;
  }
  e.preventDefault();
  const target = e.target as HTMLElement;
  const field = target.closest<HTMLElement>('input, textarea, [contenteditable="true"]');
  if (field) {
    editMenu(field, e.clientX, e.clientY);
  } else {
    layout.stripMenu(e.clientX, e.clientY);
  }
});
window.addEventListener('focus', () => {
  checkDpr();
  layout.focusActive();
  post({ type: 'focused' });
});

post({ type: 'ready' });
