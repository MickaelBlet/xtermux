import type { ISearchOptions, SearchAddon } from '@xterm/addon-search';
import { colorVar } from './theme';

export interface FindTarget {
  el: HTMLElement;
  search: SearchAddon;
  focus(): void;
}

/** VS Code-like find widget, shared by all panes (attached to the focused one). */
export class FindWidget {
  private readonly el: HTMLElement;
  private readonly input: HTMLInputElement;
  private readonly count: HTMLElement;
  private readonly toggles: Record<'caseSensitive' | 'wholeWord' | 'regex', HTMLElement>;
  private readonly opts = { caseSensitive: false, wholeWord: false, regex: false };
  private target: FindTarget | undefined;
  private resultSub: { dispose(): void } | undefined;

  constructor() {
    this.el = document.createElement('div');
    this.el.className = 'find-widget';
    this.el.innerHTML = `
      <input type="text" placeholder="Find" spellcheck="false">
      <span class="toggle codicon codicon-case-sensitive" title="Match Case (Alt+C)"></span>
      <span class="toggle codicon codicon-whole-word" title="Match Whole Word (Alt+W)"></span>
      <span class="toggle codicon codicon-regex" title="Use Regular Expression (Alt+R)"></span>
      <span class="count">No results</span>
      <span class="btn codicon codicon-arrow-up" title="Previous Match (Shift+Enter)"></span>
      <span class="btn codicon codicon-arrow-down" title="Next Match (Enter)"></span>
      <span class="btn codicon codicon-close" title="Close (Escape)"></span>`;
    this.input = this.el.querySelector('input')!;
    this.count = this.el.querySelector('.count')!;
    const [cs, ww, rx] = [...this.el.querySelectorAll<HTMLElement>('.toggle')];
    this.toggles = { caseSensitive: cs, wholeWord: ww, regex: rx };
    for (const [k, t] of Object.entries(this.toggles) as [keyof typeof this.opts, HTMLElement][]) {
      t.addEventListener('mousedown', (e) => {
        e.preventDefault();
        this.toggle(k);
      });
    }
    const [prev, next, close] = [...this.el.querySelectorAll<HTMLElement>('.btn')];
    prev.addEventListener('mousedown', (e) => (e.preventDefault(), this.findPrevious()));
    next.addEventListener('mousedown', (e) => (e.preventDefault(), this.findNext()));
    close.addEventListener('mousedown', (e) => (e.preventDefault(), this.hide()));

    this.input.addEventListener('input', () => this.find(true));
    this.input.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.key === 'Enter' || e.key === 'F3') {
        e.preventDefault();
        e.shiftKey ? this.findPrevious() : this.findNext();
      } else if (e.key === 'Escape') {
        e.preventDefault();
        this.hide();
      } else if (e.altKey && !e.ctrlKey && !e.metaKey) {
        const k = ({ c: 'caseSensitive', w: 'wholeWord', r: 'regex' } as const)[e.key.toLowerCase() as 'c' | 'w' | 'r'];
        if (k) {
          e.preventDefault();
          this.toggle(k);
        }
      }
    });
  }

  get visible(): boolean {
    return !!this.el.parentElement;
  }

  isFor(t: FindTarget): boolean {
    return this.visible && this.target === t;
  }

  show(target: FindTarget, initial?: string): void {
    if (this.target !== target) {
      this.detach();
      this.target = target;
      this.resultSub = target.search.onDidChangeResults(({ resultIndex, resultCount }) => {
        this.count.textContent =
          resultCount === 0 ? 'No results' : resultIndex >= 0 ? `${resultIndex + 1} of ${resultCount}` : `?? of ${resultCount}`;
        this.el.classList.toggle('no-results', resultCount === 0 && !!this.input.value);
      });
    }
    target.el.appendChild(this.el);
    if (initial) {
      this.input.value = initial;
    }
    this.input.focus();
    this.input.select();
    if (this.input.value) {
      this.find(true);
    }
  }

  hide(): void {
    const t = this.target;
    this.detach();
    this.el.remove();
    t?.focus();
  }

  private detach(): void {
    this.target?.search.clearDecorations();
    this.resultSub?.dispose();
    this.resultSub = undefined;
    this.target = undefined;
  }

  private toggle(k: keyof typeof this.opts): void {
    this.opts[k] = !this.opts[k];
    this.toggles[k].classList.toggle('checked', this.opts[k]);
    this.find(true);
  }

  private options(incremental: boolean): ISearchOptions {
    return {
      ...this.opts,
      incremental,
      decorations: {
        matchBackground: colorVar('--vscode-terminal-findMatchHighlightBackground', '#623315'),
        matchBorder: colorVar('--vscode-terminal-findMatchHighlightBorder', '#623315'),
        matchOverviewRuler: colorVar('--vscode-editorOverviewRuler-findMatchForeground', '#d186167e'),
        activeMatchBackground: colorVar('--vscode-terminal-findMatchBackground', '#515c6a'),
        activeMatchBorder: colorVar('--vscode-terminal-findMatchBorder', '#74879f'),
        activeMatchColorOverviewRuler: colorVar('--vscode-editorOverviewRuler-findMatchForeground', '#d18616'),
      },
    };
  }

  private find(incremental: boolean): void {
    if (!this.target) {
      return;
    }
    if (!this.input.value) {
      this.target.search.clearDecorations();
      this.count.textContent = 'No results';
      this.el.classList.remove('no-results');
      return;
    }
    this.target.search.findNext(this.input.value, this.options(incremental));
  }

  findNext(): void {
    if (this.target && this.input.value) {
      this.target.search.findNext(this.input.value, this.options(false));
    }
  }

  findPrevious(): void {
    if (this.target && this.input.value) {
      this.target.search.findPrevious(this.input.value, this.options(false));
    }
  }
}
