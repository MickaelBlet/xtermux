# Appearance

## Colors

Xtermux follows the active VS Code color theme: terminal colors (`terminal.*`, `terminalCursor.*`), tabs (`tab.*`), menus, widgets and borders. Theme changes apply live.

To change colors **inside Xtermux only**, use `xtermux.colorCustomizations` with the same color ids as `workbench.colorCustomizations`:

```jsonc
"xtermux.colorCustomizations": {
  "terminal.background": "#101418",
  "terminal.ansiRed": "#ff6b6b",
  "tab.activeBackground": "#1b2430",
  "focusBorder": "#3b8eea"
}
```

`terminal.integrated.minimumContrastRatio` and `drawBoldTextInBrightColors` are honored.

## Fonts

| Setting | Default |
| --- | --- |
| `xtermux.fontFamily` | `terminal.integrated.fontFamily`, then `editor.fontFamily` |
| `xtermux.fontSize` | `terminal.integrated.fontSize`, then `editor.fontSize` |
| `terminal.integrated.fontWeight`, `fontWeightBold`, `lineHeight`, `letterSpacing` | VS Code values |
| `xtermux.tabFontFamily`, `xtermux.tabFontSize` | VS Code UI font |

Bundled fallback fonts come after the configured font: Symbols Nerd Font Mono (Powerline and Nerd Font icons), system color emoji then Twemoji Mozilla, Noto Sans Symbols 2 / Symbols / Math. Unicode 11 widths are used.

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

Next: [Troubleshooting](14-troubleshooting.md).
