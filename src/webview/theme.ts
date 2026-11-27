import type { ITheme } from '@xterm/xterm';

function cssVar(name: string, fallback: string): string {
  // <body>: holds `xtermux.colorCustomizations` overrides on top of the theme variables of <html>.
  const v = getComputedStyle(document.body).getPropertyValue(name).trim();
  return v || fallback;
}

export function terminalTheme(): ITheme {
  const bg = cssVar('--vscode-terminal-background', cssVar('--vscode-panel-background', cssVar('--vscode-editor-background', '#1e1e1e')));
  const fg = cssVar('--vscode-terminal-foreground', cssVar('--vscode-editor-foreground', '#cccccc'));
  const ansi = (n: string, f: string) => cssVar(`--vscode-terminal-ansi${n}`, f);
  return {
    background: bg,
    foreground: fg,
    cursor: cssVar('--vscode-terminalCursor-foreground', fg),
    cursorAccent: cssVar('--vscode-terminalCursor-background', bg),
    selectionBackground: cssVar('--vscode-terminal-selectionBackground', cssVar('--vscode-editor-selectionBackground', '#264f78')),
    selectionInactiveBackground: cssVar('--vscode-terminal-inactiveSelectionBackground', cssVar('--vscode-editor-inactiveSelectionBackground', '#3a3d41')),
    selectionForeground: cssVar('--vscode-terminal-selectionForeground', '') || undefined,
    overviewRulerBorder: cssVar('--vscode-terminalOverviewRuler-border', cssVar('--vscode-editorOverviewRuler-border', '#7f7f7f4d')),
    scrollbarSliderBackground: cssVar('--vscode-scrollbarSlider-background', 'rgba(121,121,121,0.4)'),
    scrollbarSliderHoverBackground: cssVar('--vscode-scrollbarSlider-hoverBackground', 'rgba(100,100,100,0.7)'),
    scrollbarSliderActiveBackground: cssVar('--vscode-scrollbarSlider-activeBackground', 'rgba(191,191,191,0.4)'),
    black: ansi('Black', '#000000'),
    red: ansi('Red', '#cd3131'),
    green: ansi('Green', '#0dbc79'),
    yellow: ansi('Yellow', '#e5e510'),
    blue: ansi('Blue', '#2472c8'),
    magenta: ansi('Magenta', '#bc3fbc'),
    cyan: ansi('Cyan', '#11a8cd'),
    white: ansi('White', '#e5e5e5'),
    brightBlack: ansi('BrightBlack', '#666666'),
    brightRed: ansi('BrightRed', '#f14c4c'),
    brightGreen: ansi('BrightGreen', '#23d18b'),
    brightYellow: ansi('BrightYellow', '#f5f543'),
    brightBlue: ansi('BrightBlue', '#3b8eea'),
    brightMagenta: ansi('BrightMagenta', '#d670d6'),
    brightCyan: ansi('BrightCyan', '#29b8db'),
    brightWhite: ansi('BrightWhite', '#e5e5e5'),
  };
}

let ctx: CanvasRenderingContext2D | null = null;

/** Normalizes any CSS color to #RRGGBB (alpha dropped), as required by xterm decorations. */
export function toHex6(color: string, fallback: string): string {
  if (!color) {
    return fallback;
  }
  ctx ??= document.createElement('canvas').getContext('2d');
  if (!ctx) {
    return fallback;
  }
  ctx.fillStyle = fallback;
  ctx.fillStyle = color;
  const v = ctx.fillStyle;
  if (v.startsWith('#')) {
    return v.slice(0, 7);
  }
  const m = /rgba?\((\d+),\s*(\d+),\s*(\d+)/.exec(v);
  if (!m) {
    return fallback;
  }
  return '#' + [m[1], m[2], m[3]].map((n) => Number(n).toString(16).padStart(2, '0')).join('');
}

export function colorVar(name: string, fallback: string): string {
  return toHex6(cssVar(name, ''), fallback);
}

/** Maps a theme color id like `terminal.ansiRed` to its CSS variable. */
export function themeColorCss(id: string | undefined): string | undefined {
  return id ? `var(--vscode-${id.replace(/\./g, '-')})` : undefined;
}
