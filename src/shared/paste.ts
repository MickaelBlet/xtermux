// Paste filters applied before text reaches the shell.

export type PasteFilter = 'trimTrailingNewline' | 'smartQuotes' | 'tabsToSpaces' | 'stripControl' | 'nbsp';

export const PASTE_FILTERS: PasteFilter[] = ['trimTrailingNewline', 'smartQuotes', 'tabsToSpaces', 'stripControl', 'nbsp'];

export function filterPaste(text: string, filters: readonly string[]): string {
  let t = text;
  if (filters.includes('stripControl')) {
    // Escape sequences first, then lone C0/C1 controls (tab and newlines kept).
    t = t.replace(/\x1b\[[0-?]*[ -/]*[@-~]/g, '').replace(/\x1b\][^\x07\x1b]*(\x07|\x1b\\)/g, '');
    t = t.replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f\x80-\x9f]/g, '');
  }
  if (filters.includes('smartQuotes')) {
    t = t.replace(/[“”„‟«»]/g, '"').replace(/[‘’‚‛]/g, "'");
  }
  if (filters.includes('nbsp')) {
    t = t.replace(/[   ]/g, ' ');
  }
  if (filters.includes('tabsToSpaces')) {
    t = t.replace(/\t/g, '    ');
  }
  if (filters.includes('trimTrailingNewline')) {
    t = t.replace(/[\r\n]+$/, '');
  }
  return t;
}
