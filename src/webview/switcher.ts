import type { KeyInterceptor } from './keybindings';
import type { Layout, Tab } from './layout';
import { themeColorCss } from './theme';

let ctrlDown = false;
window.addEventListener('keydown', (e) => (ctrlDown = e.ctrlKey), true);
window.addEventListener('keyup', (e) => (ctrlDown = e.ctrlKey), true);
window.addEventListener('blur', () => (ctrlDown = false));

/** Most-recently-used tab switcher (Ctrl+Tab); releasing Ctrl commits. */
export class TabSwitcher implements KeyInterceptor {
  private el: HTMLElement | undefined;
  private list: Tab[] = [];
  private index = 0;
  private readonly onKeyUp = (e: KeyboardEvent) => {
    if (e.key === 'Control' || !e.ctrlKey) {
      this.commit();
    }
  };

  constructor(private readonly layout: Layout) {}

  show(dir: 1 | -1): void {
    if (this.el) {
      this.index = (this.index + dir + this.list.length) % this.list.length;
      this.render();
      return;
    }
    this.list = this.layout.mruTabs();
    if (this.list.length < 2) {
      return;
    }
    const first = dir > 0 ? 1 : this.list.length - 1;
    if (!ctrlDown || !document.hasFocus()) {
      // Invoked from the command palette: switch right away.
      this.layout.activateTab(this.list[first]);
      return;
    }
    this.index = first;
    this.el = document.createElement('div');
    this.el.className = 'tab-switcher';
    document.body.appendChild(this.el);
    window.addEventListener('keyup', this.onKeyUp, true);
    window.addEventListener('blur', () => this.close(), { once: true });
    this.render();
  }

  private render(): void {
    const el = this.el!;
    el.replaceChildren(
      ...this.list.map((t, i) => {
        const row = document.createElement('div');
        row.className = 'item' + (i === this.index ? ' selected' : '');
        const icon = document.createElement('span');
        icon.className = `codicon codicon-${t.icon ?? t.focused.icon ?? 'terminal'}`;
        icon.style.color = themeColorCss(t.color ?? t.focused.color) ?? '';
        const label = document.createElement('span');
        label.className = 'label';
        label.textContent = this.layout.tabTitle(t);
        const desc = document.createElement('span');
        desc.className = 'description';
        desc.textContent = this.layout.tabDescription(t);
        row.append(icon, label, desc);
        row.addEventListener('mousedown', (e) => {
          e.preventDefault();
          this.index = i;
          this.commit();
        });
        return row;
      }),
    );
  }

  private commit(): void {
    const t = this.list[this.index];
    this.close();
    if (t) {
      this.layout.activateTab(t);
    }
  }

  private close(): void {
    window.removeEventListener('keyup', this.onKeyUp, true);
    this.el?.remove();
    this.el = undefined;
  }

  onKeyDown(e: KeyboardEvent, bound: boolean): boolean {
    if (!this.el || bound) {
      return false;
    }
    switch (e.key) {
      case 'Escape':
        this.close();
        this.layout.focusActive();
        return true;
      case 'Enter':
        this.commit();
        return true;
      case 'ArrowDown':
      case 'ArrowUp':
        this.show(e.key === 'ArrowDown' ? 1 : -1);
        return true;
      case 'Control':
      case 'Shift':
        return false;
      default:
        this.close();
        return false;
    }
  }
}
