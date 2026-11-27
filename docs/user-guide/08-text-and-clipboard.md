# Text and clipboard

## Copy and paste

| Action | Linux / Windows | macOS |
| --- | --- | --- |
| Copy | <kbd>Ctrl+Shift+C</kbd> | <kbd>Cmd+C</kbd> |
| Paste | <kbd>Ctrl+Shift+V</kbd> | <kbd>Cmd+V</kbd> |
| Select all | <kbd>Ctrl+Shift+A</kbd> | <kbd>Cmd+A</kbd> |
| Clear | `Xtermux: Clear Terminal` | <kbd>Cmd+K</kbd> |
| Delete word left / right | <kbd>Ctrl+Backspace</kbd> / <kbd>Ctrl+Delete</kbd> | |

- `terminal.integrated.copyOnSelection` copies as you select.
- Pasting several lines asks for confirmation (`terminal.integrated.enableMultiLinePasteWarning`).
- Programs can write to the clipboard with OSC 52.

### Copy as…

- `Xtermux: Copy as HTML`: colors and styles kept, for documents and mails.
- `Xtermux: Copy as ANSI`: with escape sequences, to replay in another terminal.
- `Xtermux: Copy as Single Line`: wrapped lines joined.
- `Xtermux: Export Buffer to File…`: the whole scrollback as text.

### Paste filters

`xtermux.pasteFilters` transforms pasted text:

| Filter | Effect |
| --- | --- |
| `trimTrailingNewline` | removes trailing newlines (no accidental execution) |
| `smartQuotes` | replaces typographic quotes with `'` and `"` |
| `tabsToSpaces` | replaces tabs with spaces |
| `stripControl` | removes control characters |
| `nbsp` | replaces non-breaking spaces with spaces |

## Mark mode

`Xtermux: Toggle Mark Mode` (<kbd>Ctrl+Shift+M</kbd>, <kbd>Cmd+Shift+M</kbd>) selects text from the keyboard:

| Keys | Action |
| --- | --- |
| Arrows, <kbd>Ctrl</kbd>+arrows, <kbd>Home</kbd>, <kbd>End</kbd>, <kbd>PageUp</kbd>, <kbd>PageDown</kbd> | move |
| <kbd>Shift</kbd> + move | extend the selection |
| <kbd>B</kbd> | toggle block (rectangular) selection |
| <kbd>Enter</kbd> | copy and exit |
| <kbd>Esc</kbd> | exit |

![Mark mode](../images/mark-mode.png)

## Selection highlight

With `xtermux.highlightSelection` (default on), selecting a single-line text highlights its other occurrences.

## Search the web

`Xtermux: Search the Web for Selection` opens `xtermux.searchWebUrl` (`%s` is replaced with the selection; Google by default).

## Mouse and context menus

- **Right-click** or **middle-click** in a terminal pastes.
- **Shift+right-click** or **Ctrl+right-click** opens the terminal context menu (copy, paste, copy as, split, find…).
- Tabs, the tab strip, title bars, the toolbar and text fields have their own context menus. The native webview menu never shows, and `terminal.integrated.rightClickBehavior` is ignored.
- `terminal.integrated.wordSeparators` controls double-click word selection.

Next: [Links](09-links.md).
