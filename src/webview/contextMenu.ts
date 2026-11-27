export interface MenuItem {
  label: string;
  icon?: string;
  /** CSS color for the icon (color pickers). */
  iconColor?: string;
  keybinding?: string;
  disabled?: boolean;
  checked?: boolean;
  run: () => void;
}

export type MenuEntry = MenuItem | '-';

let current: { el: HTMLElement; close: (refocus: boolean) => void } | undefined;

export function closeMenu(): void {
  current?.close(false);
}

/**
 * Shows a VS Code-like context menu at the given client coordinates.
 * `keepFocus` leaves focus (and the selection) in the current text field.
 */
export function showMenu(x: number, y: number, entries: MenuEntry[], onClose?: () => void, opts: { keepFocus?: boolean } = {}): void {
  closeMenu();
  const el = document.createElement('div');
  el.className = 'context-menu';
  el.tabIndex = -1;
  const items: { row: HTMLElement; item: MenuItem }[] = [];

  for (const e of entries) {
    if (e === '-') {
      const sep = document.createElement('div');
      sep.className = 'separator';
      el.appendChild(sep);
      continue;
    }
    const row = document.createElement('div');
    row.className = 'item' + (e.disabled ? ' disabled' : '');
    const icon = document.createElement('span');
    icon.className = `icon codicon ${e.checked ? 'codicon-check' : e.icon ? `codicon-${e.icon}` : ''}`;
    if (e.iconColor) {
      icon.style.color = e.iconColor;
    }
    const label = document.createElement('span');
    label.className = 'label';
    label.textContent = e.label;
    const kb = document.createElement('span');
    kb.className = 'keybinding';
    kb.textContent = e.keybinding ?? '';
    row.append(icon, label, kb);
    if (!e.disabled) {
      row.addEventListener('mouseenter', () => select(items.findIndex((i) => i.row === row)));
      row.addEventListener('mouseup', (ev) => {
        ev.preventDefault();
        activate(e);
      });
      items.push({ row, item: e });
    }
    el.appendChild(row);
  }

  let selected = -1;
  const select = (i: number) => {
    items[selected]?.row.classList.remove('selected');
    selected = i;
    items[selected]?.row.classList.add('selected');
  };
  const activate = (item: MenuItem) => {
    close(true);
    item.run();
  };

  const onDown = (ev: MouseEvent) => {
    if (!el.contains(ev.target as Node)) {
      close(true);
    }
  };
  const onKey = (ev: KeyboardEvent) => {
    ev.stopPropagation();
    ev.preventDefault();
    if (ev.key === 'Escape') {
      close(true);
    } else if (ev.key === 'ArrowDown') {
      select((selected + 1) % items.length);
    } else if (ev.key === 'ArrowUp') {
      select((selected - 1 + items.length) % items.length);
    } else if (ev.key === 'Enter' && items[selected]) {
      activate(items[selected].item);
    }
  };
  const close = (refocus: boolean) => {
    if (current?.el !== el) {
      return;
    }
    current = undefined;
    window.removeEventListener('mousedown', onDown, true);
    window.removeEventListener('keydown', onKey, true);
    window.removeEventListener('blur', onBlur);
    el.remove();
    if (refocus) {
      onClose?.();
    }
  };
  const onBlur = () => close(false);

  document.body.appendChild(el);
  // Keep the menu inside the viewport.
  const r = el.getBoundingClientRect();
  el.style.left = `${Math.max(0, Math.min(x, window.innerWidth - r.width - 4))}px`;
  el.style.top = `${Math.max(0, Math.min(y, window.innerHeight - r.height - 4))}px`;
  window.addEventListener('mousedown', onDown, true);
  window.addEventListener('keydown', onKey, true);
  window.addEventListener('blur', onBlur);
  if (opts.keepFocus) {
    el.addEventListener('mousedown', (ev) => ev.preventDefault());
  } else {
    el.focus();
  }
  current = { el, close };
}
