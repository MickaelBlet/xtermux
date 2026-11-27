import type { IDisposable, ILink, Terminal } from '@xterm/xterm';
import type { OpenLinkTarget, ResolvedLink } from '../shared/protocol';
import { detectLinks } from '../shared/linkParser';
import { isMac, post, request } from './vscode';

const CACHE_TTL = 10_000;
const cache = new Map<string, { at: number; value: Promise<ResolvedLink> }>();

function resolvePaths(paths: string[], cwd: string | undefined): Promise<ResolvedLink[]> {
  const now = Date.now();
  const missing: string[] = [];
  const results = paths.map((p) => {
    const key = `${cwd ?? ''}\0${p}`;
    const hit = cache.get(key);
    if (hit && now - hit.at < CACHE_TTL) {
      return hit.value;
    }
    missing.push(p);
    return undefined;
  });
  if (missing.length) {
    const batch = request<ResolvedLink[]>((reqId) => ({ type: 'resolveLinks', reqId, cwd, paths: missing }));
    missing.forEach((p, i) => {
      cache.set(`${cwd ?? ''}\0${p}`, { at: now, value: batch.then((r) => r[i]) });
    });
  }
  return Promise.all(paths.map((p, i) => results[i] ?? cache.get(`${cwd ?? ''}\0${p}`)!.value));
}

/** Logical (unwrapped) line containing buffer line `y` (0-based). */
function logicalLine(term: Terminal, y: number): { text: string; startY: number; cols: number } {
  const buf = term.buffer.active;
  let start = y;
  while (start > 0 && buf.getLine(start)?.isWrapped) {
    start--;
  }
  let end = y;
  while (buf.getLine(end + 1)?.isWrapped) {
    end++;
  }
  let text = '';
  for (let i = start; i <= end; i++) {
    text += buf.getLine(i)?.translateToString(i === end) ?? '';
  }
  return { text, startY: start, cols: term.cols };
}

let tooltip: HTMLElement | undefined;

function showTooltip(ev: MouseEvent, text: string): void {
  tooltip ??= Object.assign(document.createElement('div'), { className: 'link-tooltip' });
  tooltip.textContent = text;
  document.body.appendChild(tooltip);
  tooltip.style.left = `${ev.clientX + 8}px`;
  tooltip.style.top = `${ev.clientY + 16}px`;
}

function hideTooltip(): void {
  tooltip?.remove();
}

function modifierPressed(ev: MouseEvent): boolean {
  return isMac() ? ev.metaKey : ev.ctrlKey;
}

/** Registers VS Code-like links: Ctrl/Cmd+click on URLs, files (with line:col) and folders. */
export function registerLinks(term: Terminal, getCwd: () => string | undefined): IDisposable {
  const mod = `${isMac() ? 'cmd' : 'ctrl'} + click`;
  const hint = `Follow link (${mod})`;
  return term.registerLinkProvider({
    provideLinks(y1, callback) {
      const { text, startY, cols } = logicalLine(term, y1 - 1);
      // Only report links that touch the requested row.
      const rowStart = (y1 - 1 - startY) * cols;
      const rowEnd = rowStart + cols;
      const found = detectLinks(text).filter((l) => l.start < rowEnd && l.end > rowStart);
      if (!found.length) {
        callback(undefined);
        return;
      }
      const toPos = (off: number) => ({ x: (off % cols) + 1, y: startY + Math.floor(off / cols) + 1 });
      const make = (start: number, end: number, label: string, target: OpenLinkTarget, tip: string): ILink => ({
        range: { start: toPos(start), end: toPos(end - 1) },
        text: label,
        decorations: { underline: true, pointerCursor: true },
        activate(ev) {
          if (modifierPressed(ev)) {
            hideTooltip();
            post({ type: 'openLink', target, cwd: getCwd() });
          }
        },
        hover(ev) {
          showTooltip(ev, tip);
        },
        leave() {
          hideTooltip();
        },
      });

      const cwd = getCwd();
      const paths = found.filter((l) => l.kind === 'path').map((l) => l.path!);
      void resolvePaths(paths, cwd).then((resolved) => {
        const byPath = new Map(resolved.map((r) => [r.path, r]));
        const links: ILink[] = [];
        for (const l of found) {
          if (l.kind === 'url') {
            links.push(make(l.start, l.end, l.text, { kind: 'url', uri: l.text }, hint));
            continue;
          }
          const r = byPath.get(l.path!);
          if (r?.resolved) {
            const target: OpenLinkTarget = r.isDir
              ? { kind: 'dir', path: r.resolved }
              : { kind: 'file', path: r.resolved, line: l.line, col: l.col };
            const tip = r.isDir ? `Open folder in explorer (${mod})` : `Open file in editor (${mod})`;
            links.push(make(l.start, l.end, l.text, target, tip));
          } else if (l.path!.length > 2) {
            // Unresolved: search the workspace like VS Code's word links.
            links.push(make(l.start, l.end, l.text, { kind: 'search', text: l.path! }, `Search workspace (${mod})`));
          }
        }
        callback(links.length ? links : undefined);
      });
    },
  });
}
