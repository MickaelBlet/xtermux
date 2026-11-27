import { actionById } from '../shared/actions';
import { moveItem } from '../shared/format';
import { runAction } from './actions';
import { type MenuEntry, showMenu } from './contextMenu';
import { keyFor } from './keybindings';
import type { Layout } from './layout';
import { config, post } from './vscode';

const setToolbar = (ids: string[]) => post({ type: 'setToolbar', ids });

let dragIndex = -1;

/** Renders `xtermux.toolbar` buttons (drag to reorder, right-click to edit). */
export function renderToolbar(layout: Layout, el: HTMLElement): void {
  el.replaceChildren(
    ...config.toolbar.map((id, i) => {
      let b: HTMLElement;
      if (id === 'separator') {
        b = document.createElement('span');
        b.className = 'toolbar-separator';
      } else {
        const def = actionById(id);
        const custom = config.customActions.find((c) => c.id === id);
        b = document.createElement('button');
        b.className = `codicon codicon-${def?.icon ?? custom?.icon ?? 'play'}`;
        const key = keyFor(id);
        b.title = (def?.title ?? custom?.name ?? id) + (key ? ` (${key})` : '');
        b.addEventListener('click', () => runAction(layout, id));
      }
      b.draggable = true;
      b.addEventListener('contextmenu', (e) => {
        e.preventDefault();
        itemMenu(layout, i, e.clientX, e.clientY);
      });
      b.addEventListener('dragstart', (e) => {
        dragIndex = i;
        b.classList.add('dragged');
        e.dataTransfer?.setData('text/x-xtermux-toolbar', String(i));
        if (e.dataTransfer) {
          e.dataTransfer.effectAllowed = 'move';
        }
      });
      b.addEventListener('dragend', () => {
        dragIndex = -1;
        el.querySelectorAll('.dragged, .drop-before, .drop-after').forEach((x) => x.classList.remove('dragged', 'drop-before', 'drop-after'));
      });
      b.addEventListener('dragover', (e) => {
        if (dragIndex < 0 || dragIndex === i) {
          return;
        }
        e.preventDefault();
        const after = dropAfter(b, e);
        b.classList.toggle('drop-before', !after);
        b.classList.toggle('drop-after', after);
      });
      b.addEventListener('dragleave', () => b.classList.remove('drop-before', 'drop-after'));
      b.addEventListener('drop', (e) => {
        b.classList.remove('drop-before', 'drop-after');
        if (dragIndex < 0 || dragIndex === i) {
          return;
        }
        e.preventDefault();
        setToolbar(moveItem(config.toolbar, dragIndex, i, dropAfter(b, e)));
      });
      return b;
    }),
  );
}

function dropAfter(el: HTMLElement, e: DragEvent): boolean {
  const r = el.getBoundingClientRect();
  return e.clientX > r.left + r.width / 2;
}

function toolbarEntries(): MenuEntry[] {
  return [
    { label: 'Customize Toolbar...', icon: 'tools', run: () => post({ type: 'command', id: 'customizeToolbar' }) },
    { label: 'Reset Toolbar', run: () => post({ type: 'command', id: 'customizeToolbar', args: { reset: true } }) },
  ];
}

function itemMenu(layout: Layout, i: number, x: number, y: number): void {
  const ids = config.toolbar;
  const without = ids.filter((_, j) => j !== i);
  showMenu(
    x,
    y,
    [
      { label: 'Move Left', icon: 'arrow-left', disabled: i === 0, run: () => setToolbar(moveItem(ids, i, i - 1, false)) },
      { label: 'Move Right', icon: 'arrow-right', disabled: i === ids.length - 1, run: () => setToolbar(moveItem(ids, i, i + 1, true)) },
      { label: 'Add Separator', run: () => setToolbar([...ids.slice(0, i + 1), 'separator', ...ids.slice(i + 1)]) },
      { label: ids[i] === 'separator' ? 'Remove Separator' : 'Remove from Toolbar', icon: 'close', run: () => setToolbar(without) },
      '-',
      ...toolbarEntries(),
    ],
    () => layout.focusActive(),
  );
}

/** Right click on the tab bar actions area outside the buttons. */
export function installToolbarMenu(layout: Layout, actionsEl: HTMLElement): void {
  actionsEl.addEventListener('contextmenu', (e) => {
    if (e.defaultPrevented) {
      return;
    }
    e.preventDefault();
    showMenu(e.clientX, e.clientY, toolbarEntries(), () => layout.focusActive());
  });
}
