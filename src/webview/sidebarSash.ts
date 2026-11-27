import type { Layout } from './layout';
import { config, post } from './vscode';

const MIN = 80;
const MAX = 600;
const clamp = (w: number) => Math.round(Math.min(MAX, Math.max(MIN, w)));

let dragging = false;

export function applyTabSidebarWidth(): void {
  if (!dragging) {
    document.body.style.setProperty('--tab-sidebar-width', `${clamp(config.tabSidebarWidth)}px`);
  }
}

/** Drag handle on the inner edge of the vertical tab list; double-click fits the longest title. */
export function installTabSidebarSash(layout: Layout, tabbar: HTMLElement): void {
  const sash = document.createElement('div');
  sash.id = 'tab-sash';
  sash.title = 'Drag to resize, double-click to fit';
  tabbar.appendChild(sash);
  const fitAll = () => layout.allPanes().forEach((p) => p.scheduleFit());
  const set = (w: number) => {
    document.body.style.setProperty('--tab-sidebar-width', `${w}px`);
    fitAll();
  };
  const commit = (w: number) => {
    config.tabSidebarWidth = w;
    post({ type: 'setTabSidebarWidth', width: w });
  };

  sash.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) {
      return;
    }
    e.preventDefault();
    sash.setPointerCapture(e.pointerId);
    dragging = true;
    document.body.classList.add('resizing-tabs');
    const r = tabbar.getBoundingClientRect();
    const end = config.tabPosition === 'end';
    let width = clamp(tabbar.offsetWidth);
    const move = (ev: PointerEvent) => {
      width = clamp(end ? r.right - ev.clientX : ev.clientX - r.left);
      set(width);
    };
    const up = () => {
      sash.removeEventListener('pointermove', move);
      sash.removeEventListener('pointerup', up);
      sash.removeEventListener('pointercancel', up);
      dragging = false;
      document.body.classList.remove('resizing-tabs');
      commit(width);
      layout.focusActive();
    };
    sash.addEventListener('pointermove', move);
    sash.addEventListener('pointerup', up);
    sash.addEventListener('pointercancel', up);
  });

  sash.addEventListener('dblclick', () => {
    // Measure each tab's natural width (labels shrink when the bar is narrow).
    let need = MIN;
    for (const tab of tabbar.querySelectorAll<HTMLElement>('.tab')) {
      const label = tab.querySelector<HTMLElement>('.label');
      const extra = tab.offsetWidth - (label?.offsetWidth ?? 0);
      need = Math.max(need, extra + (label?.scrollWidth ?? 0) + 8);
    }
    const w = clamp(need);
    set(w);
    commit(w);
    layout.focusActive();
  });
}
