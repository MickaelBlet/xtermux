// Tab title templates (`terminal.integrated.tabs.title/description`).

/** Expands `terminal.integrated.tabs.title/description` templates. */
export function formatTemplate(tpl: string, vars: Record<string, string>): string {
  return tpl
    .split('${separator}')
    .map((seg) => seg.replace(/\$\{(\w+)\}/g, (_m, k: string) => vars[k] ?? '').trim())
    .filter(Boolean)
    .join(' - ');
}

const GENERIC = new Set(['serif', 'sans-serif', 'monospace', 'cursive', 'fantasy', 'system-ui', 'ui-monospace', 'math', 'emoji', 'fangsong']);

/**
 * Quotes each family and appends `monospace`: without a generic fallback, a missing font makes
 * Chromium use its default proportional font (narrow glyphs in wide cells).
 */
export function normalizeFontFamily(value: string): string {
  const names = (value.match(/"[^"]*"|'[^']*'|[^,]+/g) ?? [])
    .map((n) => n.trim())
    .filter((n) => n && n !== ',')
    .map((n) => n.replace(/^(["'])(.*)\1$/, '$2').trim())
    .filter(Boolean);
  const out = names.map((n) => (GENERIC.has(n.toLowerCase()) ? n.toLowerCase() : `"${n.replace(/"/g, '')}"`));
  if (!names.some((n) => GENERIC.has(n.toLowerCase()))) {
    out.push('monospace');
  }
  return out.join(', ');
}

/** Fonts shipped in `media/fonts` (declared in webview.css). */
export const BUNDLED_FONTS = ['Symbols Nerd Font Mono', 'Twemoji Mozilla', 'Noto Sans Symbols 2', 'Noto Sans Symbols', 'Noto Sans Math'];
/** Platform color emoji fonts, preferred over the bundled Twemoji. */
const SYSTEM_EMOJI_FONTS = ['Segoe UI Emoji', 'Apple Color Emoji', 'Noto Color Emoji'];
const SYMBOL_FALLBACKS = [BUNDLED_FONTS[0], ...SYSTEM_EMOJI_FONTS, ...BUNDLED_FONTS.slice(1)];

/**
 * Inserts the Nerd Font / emoji / symbol fallbacks before the first generic family of a
 * normalized list, skipping families already listed.
 */
export function withSymbolFallbacks(normalized: string): string {
  const parts = normalized.split(', ').filter(Boolean);
  const listed = new Set(parts.map((p) => p.replace(/"/g, '').toLowerCase()));
  const extra = SYMBOL_FALLBACKS.filter((f) => !listed.has(f.toLowerCase())).map((f) => `"${f}"`);
  let at = parts.findIndex((p) => !p.startsWith('"'));
  if (at < 0) {
    at = parts.length;
  }
  parts.splice(at, 0, ...extra);
  return parts.join(', ');
}

/** Moves `list[from]` before (or after) `list[to]`; returns a new array. */
export function moveItem<T>(list: readonly T[], from: number, to: number, after: boolean): T[] {
  if (from < 0 || from >= list.length || to < 0 || to >= list.length || from === to) {
    return [...list];
  }
  const out = [...list];
  const [x] = out.splice(from, 1);
  const at = (to > from ? to - 1 : to) + (after ? 1 : 0);
  out.splice(at, 0, x);
  return out;
}
