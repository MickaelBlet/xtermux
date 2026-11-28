# Appearance

## Colors

Xtermux follows the active VS Code color theme: terminal colors (`terminal.*`, `terminalCursor.*`), tabs (`tab.*`), menus, widgets and borders. Theme changes apply live. The same window with **Light Modern**:

![Xtermux with the Light Modern theme](../images/theme-light.png)

`workbench.colorCustomizations` changes VS Code and Xtermux together. To change colors **inside Xtermux only**, use `xtermux.colorCustomizations` with the same color ids. For example, a Nord-inspired palette on top of Dark Modern:

```jsonc
"xtermux.colorCustomizations": {
  "terminal.background": "#2e3440",
  "terminal.foreground": "#d8dee9",
  "terminalCursor.foreground": "#d8dee9",
  "terminal.selectionBackground": "#434c5e",
  "terminal.ansiRed": "#bf616a",
  "terminal.ansiGreen": "#a3be8c",
  "terminal.ansiYellow": "#ebcb8b",
  "terminal.ansiBlue": "#81a1c1",
  "terminal.ansiMagenta": "#b48ead",
  "terminal.ansiCyan": "#88c0d0",
  "terminal.ansiBrightRed": "#bf616a",
  "terminal.ansiBrightGreen": "#a3be8c",
  "terminal.ansiBrightYellow": "#ebcb8b",
  "terminal.ansiBrightBlue": "#81a1c1",
  "terminal.ansiBrightCyan": "#8fbcbb",
  "editorGroupHeader.tabsBackground": "#242933",
  "tab.activeBackground": "#2e3440",
  "tab.inactiveBackground": "#242933",
  "focusBorder": "#88c0d0"
}
```

![The same window with the colorCustomizations above](../images/color-customizations.png)

Useful ids beyond `terminal.*`: `editorGroupHeader.tabsBackground` (tab bar), `tab.activeBackground` / `tab.inactiveBackground` / `tab.activeForeground`, `focusBorder` (focused pane border), `panel.border`, `sideBar.background` (vertical tabs), `terminalCommandDecoration.successBackground` / `errorBackground` (command dots), `progressBar.background`.

`terminal.integrated.minimumContrastRatio` and `drawBoldTextInBrightColors` are honored.

## Fonts

| Setting | Default |
| --- | --- |
| `xtermux.fontFamily` | `terminal.integrated.fontFamily`, then `editor.fontFamily` |
| `xtermux.fontSize` | `terminal.integrated.fontSize`, then `editor.fontSize` |
| `terminal.integrated.fontWeight`, `fontWeightBold`, `lineHeight`, `letterSpacing` | VS Code values |
| `xtermux.tabFontFamily`, `xtermux.tabFontSize` | VS Code UI font |

Bundled fallback fonts come after the configured font: Symbols Nerd Font Mono (Powerline and Nerd Font icons), system color emoji then Twemoji Mozilla, Noto Sans Symbols 2 / Symbols / Math. Unicode 11 widths are used. Prompt themes (Powerlevel10k, Starship, Oh My Posh) therefore render without installing a Nerd Font.

```jsonc
// a bigger font in Xtermux than in VS Code's own terminal
"xtermux.fontFamily": "'JetBrains Mono', monospace",
"xtermux.fontSize": 14,
"terminal.integrated.lineHeight": 1.1
```

## Sizes

| Setting | Default | |
| --- | --- | --- |
| `xtermux.terminalPadding` | `{ top: 4, right: 0, bottom: 0, left: 6 }` | px around the text (the decoration gutter adds 10 px) |
| `xtermux.splitterSize` | `4` | px between panes |
| `xtermux.paneBorderWidth` | `1` | focus / broadcast / bell border |
| `xtermux.paneBorderRadius` | `6` | pane corner radius |
| `xtermux.tabHeight` | `0` | `0`: 30 px horizontal, 26 px vertical |
| `xtermux.tabMaxWidth` | `220` | horizontal tabs |
| `xtermux.paneTitleBarHeight` | `22` | |
| `xtermux.unfocusedPaneOpacity` | `0.85` | `1` disables dimming |

```jsonc
// compact: square panes, thin splitters, smaller tabs, no dimming
"xtermux.paneBorderRadius": 0,
"xtermux.splitterSize": 2,
"xtermux.tabHeight": 24,
"xtermux.terminalPadding": { "top": 2, "right": 0, "bottom": 0, "left": 4 },
"xtermux.unfocusedPaneOpacity": 1
```

## Cursor

`terminal.integrated.cursorStyle`, `cursorStyleInactive`, `cursorBlinking`, `cursorWidth`.

## Custom CSS

`xtermux.customCss` is appended after the built-in styles:

```jsonc
"xtermux.customCss": ".tab.active { font-weight: bold; } .pane-title { font-style: italic; }"
```

Class names are not a stable API and may change between versions.

## Motion

`xtermux.reduceMotion`: `auto` follows the OS setting, `on` disables animations (blinking bell border, attention highlight), `off` forces them.

## Renderer

xterm.js renders with WebGL and falls back to the DOM renderer when WebGL is not available (`terminal.integrated.gpuAcceleration`: `auto`, `on`, `off`). Sixel and iTerm inline images are supported.

Next: [Recipes](14-recipes.md).
