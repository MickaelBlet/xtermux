import type { IDecoration, IMarker, Terminal } from '@xterm/xterm';
import { colorVar } from './theme';
import { config } from './vscode';

const MAX_MATCHES = 500;

/** Highlights every other occurrence of a single-line selection. */
export class SelectionHighlighter {
  private readonly items: { marker: IMarker; deco?: IDecoration }[] = [];
  private timer = 0;

  constructor(private readonly term: Terminal) {}

  schedule(): void {
    clearTimeout(this.timer);
    this.timer = window.setTimeout(() => this.run(), 150);
  }

  private run(): void {
    this.clear();
    if (!config.highlightSelection || !this.term.hasSelection() || !this.term.element) {
      return;
    }
    const text = this.term.getSelection();
    if (text.length < 2 || text.length > 200 || /[\r\n]/.test(text) || !text.trim()) {
      return;
    }
    const pos = this.term.getSelectionPosition();
    const buf = this.term.buffer.active;
    const cursorAbs = buf.baseY + buf.cursorY;
    const color = colorVar('--vscode-editorOverviewRuler-selectionHighlightForeground', '#a0a0a0cc');
    for (let y = 0; y < buf.length && this.items.length < MAX_MATCHES; y++) {
      const line = buf.getLine(y)?.translateToString(true);
      if (!line) {
        continue;
      }
      for (let x = line.indexOf(text); x >= 0 && this.items.length < MAX_MATCHES; x = line.indexOf(text, x + 1)) {
        const selected = pos?.start.y === y && pos.start.x === x;
        const marker = this.term.registerMarker(y - cursorAbs);
        if (!marker) {
          continue;
        }
        const deco = this.term.registerDecoration({
          marker,
          x,
          width: text.length,
          layer: 'top',
          overviewRulerOptions: { color, position: 'center' },
        });
        // The selection itself only gets a ruler mark.
        deco?.onRender((el) => el.classList.toggle('sel-highlight', !selected));
        this.items.push({ marker, deco });
      }
    }
  }

  clear(): void {
    for (const i of this.items) {
      i.deco?.dispose();
      i.marker.dispose();
    }
    this.items.length = 0;
  }

  dispose(): void {
    clearTimeout(this.timer);
    this.clear();
  }
}
