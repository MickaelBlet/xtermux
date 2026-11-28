// Pure link detection (no DOM), shared by the webview and unit tests.

export interface DetectedLink {
  kind: 'url' | 'path';
  /** Offset in the logical line (inclusive start, exclusive end). */
  start: number;
  end: number;
  text: string;
  path?: string;
  line?: number;
  col?: number;
}

const URL_RE = /\b(?:https?|ftp|file|vscode|vscode-insiders):\/\/[^\s"'<>`]+/g;

// Path: optional drive / ~ / ./ ../ prefix, segments without spaces or delimiters.
const PATH_BODY = String.raw`(?:[A-Za-z]:[\\/]|~[\\/]|\.{1,2}[\\/]|[\\/])?(?:[^\s"'\`<>()\[\]{}|:,;*?]+[\\/])*[^\s"'\`<>()\[\]{}|:,;*?]+`;
// Line/column suffixes as recognized by VS Code.
const SUFFIX = String.raw`(?::(\d+)(?:[:.](\d+))?|\((\d+)(?:,\s?(\d+))?\)|\[(\d+)(?:,\s?(\d+))?\]|",? line (\d+)(?:, col(?:umn)? (\d+))?| on line (\d+)(?: col(?:umn)? (\d+))?)?`;
const PATH_RE = new RegExp(`(${PATH_BODY})${SUFFIX}`, 'g');

// Private Use Area glyphs (Nerd Font / powerline icons) never belong to a link.
const PUA_RE = /[\uE000-\uF8FF]|[\uDB80-\uDBFF][\uDC00-\uDFFF]/g;

/** Replaces icon glyphs with spaces, keeping UTF-16 offsets unchanged. */
const blankIcons = (s: string): string => s.replace(PUA_RE, (c) => ' '.repeat(c.length));

function trimTrailing(s: string): string {
  return s.replace(/[.,;:!?'")\]}>]+$/, '');
}

function looksLikePath(p: string, hasSuffix: boolean): boolean {
  if (p.length < 2 && !hasSuffix) {
    return false;
  }
  if (/^\d+(\.\d+)*$/.test(p)) {
    return false; // version numbers, plain numbers
  }
  if (/^-/.test(p)) {
    return false; // command-line flags
  }
  return /[\\/]/.test(p) || /\.[A-Za-z0-9_-]{1,10}$/.test(p) || hasSuffix;
}

export function detectLinks(raw: string): DetectedLink[] {
  const text = blankIcons(raw);
  const out: DetectedLink[] = [];
  const taken: [number, number][] = [];

  for (const m of text.matchAll(URL_RE)) {
    const url = trimTrailing(m[0]);
    const start = m.index ?? 0;
    out.push({ kind: 'url', start, end: start + url.length, text: url });
    taken.push([start, start + url.length]);
  }

  for (const m of text.matchAll(PATH_RE)) {
    const start = m.index ?? 0;
    if (taken.some(([a, b]) => start < b && start + m[0].length > a)) {
      continue;
    }
    const nums = m.slice(2).map((n) => (n === undefined ? undefined : parseInt(n, 10)));
    const pairs: [number | undefined, number | undefined][] = [
      [nums[0], nums[1]],
      [nums[2], nums[3]],
      [nums[4], nums[5]],
      [nums[6], nums[7]],
      [nums[8], nums[9]],
    ];
    const [line, col] = pairs.find(([l]) => l !== undefined) ?? [undefined, undefined];
    let p = m[1];
    let full = m[0];
    if (line === undefined) {
      p = trimTrailing(p);
      full = p;
    }
    if (!looksLikePath(p, line !== undefined)) {
      continue;
    }
    out.push({ kind: 'path', start, end: start + full.length, text: full, path: p, line, col });
  }
  return out.sort((a, b) => a.start - b.start);
}
