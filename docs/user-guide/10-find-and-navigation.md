# Find and navigation

## Find

<kbd>Ctrl+F</kbd> (<kbd>Cmd+F</kbd>) opens the find widget of the focused pane. Matches are highlighted in the text and in the overview ruler.

![Find widget](../images/find.png)

| Keys | Action |
| --- | --- |
| <kbd>Enter</kbd>, <kbd>F3</kbd> (<kbd>Cmd+G</kbd>) | next match |
| <kbd>Shift+Enter</kbd>, <kbd>Shift+F3</kbd> (<kbd>Cmd+Shift+G</kbd>) | previous match |
| <kbd>Alt+C</kbd> / <kbd>Alt+W</kbd> / <kbd>Alt+R</kbd> | match case / whole word / regular expression |
| <kbd>Esc</kbd> | close |

Regular expression examples: `ERROR|WARN`, `id=1[0-9a-f]{3}`, `\b5\d\d\b` (HTTP 5xx codes).

## Scrolling

| Action | Linux / Windows | macOS |
| --- | --- | --- |
| Top / bottom | <kbd>Ctrl+Home</kbd> / <kbd>Ctrl+End</kbd> | <kbd>Cmd+Home</kbd> / <kbd>Cmd+End</kbd> |
| One line | <kbd>Ctrl+Alt+PageUp</kbd> / <kbd>Ctrl+Alt+PageDown</kbd> | <kbd>Alt+Cmd+PageUp/PageDown</kbd> |
| One page | `Xtermux: Scroll Up (Page)` / `Down (Page)` | <kbd>Cmd+PageUp/PageDown</kbd> |
| Previous / next command | <kbd>Ctrl+↑</kbd> / <kbd>Ctrl+↓</kbd> | <kbd>Cmd+↑</kbd> / <kbd>Cmd+↓</kbd> |

Mouse wheel speed: `terminal.integrated.mouseWheelScrollSensitivity`, `fastScrollSensitivity` (with <kbd>Alt</kbd>), `smoothScrolling`.

## Scroll marks

Bookmarks in the scrollback, shown in the overview ruler:

- `Xtermux: Add Scroll Mark` (also in the pane context menu)
- `Xtermux: Scroll to Previous Mark` / `Next Mark`
- `Xtermux: Clear Scroll Marks`

These commands have no default keys. For example:

```jsonc
// keybindings.json
[
  { "key": "ctrl+alt+m", "command": "xtermux.addMark", "when": "activeWebviewPanelId == 'xtermux'" },
  { "key": "ctrl+alt+k", "command": "xtermux.scrollToPreviousMark", "when": "activeWebviewPanelId == 'xtermux'" },
  { "key": "ctrl+alt+j", "command": "xtermux.scrollToNextMark", "when": "activeWebviewPanelId == 'xtermux'" }
]
```

Typical use: add a mark before starting a long test run, then jump back to it to read the output from the start.

Next: [Custom actions and toolbar](11-custom-actions-and-toolbar.md).
