import type { IDecoration, IMarker } from '@xterm/xterm';
import type { KeyInterceptor } from './keybindings';
import type { Pane } from './pane';
import { config, isMac, post } from './vscode';

interface Pos {
  x: number;
  y: number;
}

const cmp = (a: Pos, b: Pos) => a.y - b.y || a.x - b.x;

/** Keyboard selection (Windows Terminal mark mode): arrows move, Shift extends, `b` toggles block mode. */
export class MarkMode implements KeyInterceptor {
  private pane: Pane | undefined;
  private cursor: Pos = { x: 0, y: 0 };
  private anchor: Pos | undefined;
  private block = false;
  private badge: HTMLElement | undefined;
  private readonly decos: { marker: IMarker; deco?: IDecoration }[] = [];

  get active(): boolean {
    return !!this.pane;
  }

  isFor(p: Pane): boolean {
    return this.pane === p;
  }

  toggle(pane: Pane): void {
    if (this.pane) {
      const same = this.pane === pane;
      this.exit(true);
      if (same) {
        return;
      }
    }
    this.pane = pane;
    const buf = pane.term.buffer.active;
    const sel = pane.term.getSelectionPosition();
    this.cursor = sel ? { x: sel.start.x, y: sel.start.y } : { x: buf.cursorX, y: buf.baseY + buf.cursorY };
    this.anchor = undefined;
    this.block = false;
    this.badge = document.createElement('div');
    this.badge.className = 'mark-badge';
    pane.el.appendChild(this.badge);
    pane.el.classList.add('mark-mode');
    this.render();
  }

  exit(clear: boolean): void {
    const p = this.pane;
    if (!p) {
      return;
    }
    this.clearDecos();
    if (clear) {
      p.term.clearSelection();
    }
    this.badge?.remove();
    this.badge = undefined;
    p.el.classList.remove('mark-mode');
    this.pane = undefined;
    p.focus();
  }

  onKeyDown(e: KeyboardEvent, bound: boolean): boolean {
    const p = this.pane;
    if (!p) {
      return false;
    }
    if (!p.el.isConnected) {
      this.exit(false);
      return false;
    }
    const mod = isMac() ? e.metaKey : e.ctrlKey;
    const nav = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End', 'PageUp', 'PageDown'];
    if (bound && !nav.includes(e.key) && e.key !== 'Escape' && e.key !== 'Enter') {
      return false;
    }
    if (e.key === 'Escape') {
      this.exit(true);
      return true;
    }
    if (e.key === 'Enter' || (mod && e.key.toLowerCase() === 'c')) {
      const text = this.text();
      if (text) {
        post({ type: 'copy', text });
      }
      this.exit(true);
      return true;
    }
    if (mod && e.key.toLowerCase() === 'a') {
      const buf = p.term.buffer.active;
      this.anchor = { x: 0, y: 0 };
      this.cursor = { x: p.term.cols - 1, y: buf.length - 1 };
      this.render();
      return true;
    }
    if (nav.includes(e.key)) {
      if (e.shiftKey) {
        this.anchor ??= { ...this.cursor };
      } else {
        this.anchor = undefined;
      }
      this.move(e.key, e.ctrlKey || e.altKey || e.metaKey);
      this.render();
      return true;
    }
    if (!e.ctrlKey && !e.metaKey && !e.altKey && e.key.toLowerCase() === 'b') {
      this.block = !this.block;
      this.anchor ??= { ...this.cursor };
      this.render();
      return true;
    }
    // Swallow printable keys so nothing reaches the shell.
    return e.key.length === 1 && !e.ctrlKey && !e.metaKey;
  }

  private lineText(y: number): string {
    return this.pane!.term.buffer.active.getLine(y)?.translateToString(false) ?? '';
  }

  private isWordChar(ch: string | undefined): boolean {
    return !!ch && ch !== ' ' && !config.wordSeparators.includes(ch);
  }

  private move(key: string, word: boolean): void {
    const term = this.pane!.term;
    const buf = term.buffer.active;
    const last = buf.length - 1;
    const c = this.cursor;
    switch (key) {
      case 'ArrowLeft':
        if (word) {
          const t = this.lineText(c.y);
          let x = c.x - 1;
          while (x > 0 && !this.isWordChar(t[x])) x--;
          while (x > 0 && this.isWordChar(t[x - 1])) x--;
          c.x = Math.max(0, x);
        } else if (c.x > 0) {
          c.x--;
        } else if (c.y > 0) {
          c.y--;
          c.x = term.cols - 1;
        }
        break;
      case 'ArrowRight':
        if (word) {
          const t = this.lineText(c.y);
          let x = c.x;
          while (x < term.cols - 1 && this.isWordChar(t[x])) x++;
          while (x < term.cols - 1 && !this.isWordChar(t[x])) x++;
          c.x = x;
        } else if (c.x < term.cols - 1) {
          c.x++;
        } else if (c.y < last) {
          c.y++;
          c.x = 0;
        }
        break;
      case 'ArrowUp':
        c.y = Math.max(0, c.y - 1);
        break;
      case 'ArrowDown':
        c.y = Math.min(last, c.y + 1);
        break;
      case 'PageUp':
        c.y = Math.max(0, c.y - term.rows);
        break;
      case 'PageDown':
        c.y = Math.min(last, c.y + term.rows);
        break;
      case 'Home':
        if (word) {
          c.y = 0;
        }
        c.x = 0;
        break;
      case 'End':
        if (word) {
          c.y = last;
        }
        c.x = Math.max(0, this.lineText(c.y).trimEnd().length - 1);
        break;
    }
  }

  private range(): { start: Pos; end: Pos } {
    const a = this.anchor ?? this.cursor;
    return cmp(a, this.cursor) <= 0 ? { start: a, end: this.cursor } : { start: this.cursor, end: a };
  }

  private text(): string {
    const p = this.pane!;
    if (!this.block) {
      return p.term.getSelection();
    }
    const buf = p.term.buffer.active;
    const { start, end } = this.range();
    const x0 = Math.min(start.x, end.x);
    const x1 = Math.max(start.x, end.x);
    const rows: string[] = [];
    for (let y = start.y; y <= end.y; y++) {
      rows.push((buf.getLine(y)?.translateToString(false, x0, x1 + 1) ?? '').trimEnd());
    }
    return rows.join('\n');
  }

  private clearDecos(): void {
    this.decos.forEach((d) => {
      d.deco?.dispose();
      d.marker.dispose();
    });
    this.decos.length = 0;
  }

  private render(): void {
    const p = this.pane!;
    const term = p.term;
    const buf = term.buffer.active;
    this.clearDecos();
    const { start, end } = this.range();
    if (this.block) {
      term.clearSelection();
      const x0 = Math.min(start.x, end.x);
      const x1 = Math.max(start.x, end.x);
      const cursorAbs = buf.baseY + buf.cursorY;
      // Only rows near the viewport are decorated (decorations render lazily anyway).
      const from = Math.max(start.y, buf.viewportY - term.rows);
      const to = Math.min(end.y, buf.viewportY + 2 * term.rows);
      for (let y = from; y <= to; y++) {
        const marker = term.registerMarker(y - cursorAbs);
        if (!marker) continue;
        const deco = term.registerDecoration({ marker, x: x0, width: x1 - x0 + 1, layer: 'top' });
        deco?.onRender((el) => el.classList.add('block-selection'));
        this.decos.push({ marker, deco });
      }
    } else {
      const length = (end.y - start.y) * term.cols + end.x - start.x + 1;
      term.select(start.x, start.y, length);
    }
    // Keep the cursor visible.
    const c = this.cursor;
    if (c.y < buf.viewportY) {
      term.scrollToLine(c.y);
    } else if (c.y > buf.viewportY + term.rows - 1) {
      term.scrollToLine(c.y - term.rows + 1);
    }
    if (this.badge) {
      this.badge.textContent = `Mark mode${this.block ? ' · block' : ''} — Shift+arrows select, B block, Enter copy, Esc exit`;
    }
  }
}
