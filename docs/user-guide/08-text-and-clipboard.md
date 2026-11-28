# Text and clipboard

## Copy and paste

| Action | Linux / Windows | macOS |
| --- | --- | --- |
| Copy | <kbd>Ctrl+Shift+C</kbd>, <kbd>Ctrl+Insert</kbd>, <kbd>Ctrl+C</kbd> with a selection | <kbd>Cmd+C</kbd> |
| Paste | <kbd>Ctrl+Shift+V</kbd>, <kbd>Shift+Insert</kbd>, <kbd>Ctrl+V</kbd> | <kbd>Cmd+V</kbd> |
| Select all | <kbd>Ctrl+Shift+A</kbd> | <kbd>Cmd+A</kbd> |
| Clear the selection | <kbd>Esc</kbd> | <kbd>Esc</kbd> |
| Clear | `Xtermux: Clear Terminal` | <kbd>Cmd+K</kbd> |
| Delete word left / right | <kbd>Ctrl+Backspace</kbd> / <kbd>Ctrl+Delete</kbd> | <kbd>Alt+Backspace</kbd> / <kbd>Alt+Delete</kbd> |
| Delete to line start | | <kbd>Cmd+Backspace</kbd> |
| Line start / end | | <kbd>Cmd+←</kbd> / <kbd>Cmd+→</kbd> |

- `xtermux.ctrlCopyPaste` (default on) enables <kbd>Ctrl+C</kbd> / <kbd>Ctrl+V</kbd>: <kbd>Ctrl+C</kbd> copies only when text is selected, otherwise it interrupts the program as usual. Turn it off to always send them to the shell (<kbd>Ctrl+V</kbd>: literal next).
- `terminal.integrated.copyOnSelection` copies as you select.
- `xtermux.wordSeparators` (else `terminal.integrated.wordSeparators`) sets the characters that end a word on double-click and in mark mode.
- Pasting several lines asks for confirmation (`terminal.integrated.enableMultiLinePasteWarning`).
- Programs can write to the clipboard with OSC 52.

### Pasting images

When the clipboard holds no text (an image, a file), paste sends a raw <kbd>Ctrl+V</kbd> to the program, like Windows Terminal. Programs that read the clipboard themselves get it: for example, paste a screenshot into Claude Code with <kbd>Ctrl+V</kbd>.

### Copy as…

- `Xtermux: Copy as HTML`: colors and styles kept, for documents and mails.
- `Xtermux: Copy as ANSI`: with escape sequences, to replay in another terminal or keep a colored log.
- `Xtermux: Copy as Single Line`: the selection with its lines joined by spaces, e.g. a long command wrapped by the terminal.
- `Xtermux: Export Buffer to File…`: the whole scrollback as text.

**Copy as HTML** and **Copy as ANSI** copy the selected lines, or the whole buffer when nothing is selected.

### Paste filters

`xtermux.pasteFilters` transforms pasted text:

| Filter | Effect |
| --- | --- |
| `trimTrailingNewline` | removes trailing newlines (no accidental execution) |
| `smartQuotes` | replaces typographic quotes with `'` and `"` |
| `tabsToSpaces` | replaces tabs with spaces |
| `stripControl` | removes control characters |
| `nbsp` | replaces non-breaking spaces with spaces |

```jsonc
// commands copied from a web page or a chat: no “smart quotes”, no hidden spaces, no auto-run
"xtermux.pasteFilters": ["smartQuotes", "nbsp", "trimTrailingNewline"]
```

## Mark mode

`Xtermux: Toggle Mark Mode` (<kbd>Ctrl+Shift+M</kbd>, <kbd>Cmd+Shift+M</kbd>) selects text from the keyboard, starting at the cursor:

| Keys | Action |
| --- | --- |
| Arrows, <kbd>Home</kbd>, <kbd>End</kbd>, <kbd>PageUp</kbd>, <kbd>PageDown</kbd> | move |
| <kbd>Ctrl</kbd> / <kbd>Alt</kbd> + <kbd>←/→</kbd> | move by word |
| <kbd>Shift</kbd> + move | extend the selection |
| <kbd>B</kbd> | toggle block (rectangular) selection |
| <kbd>Ctrl+A</kbd> (<kbd>Cmd+A</kbd>) | select the whole buffer |
| <kbd>Enter</kbd>, <kbd>Ctrl+C</kbd> (<kbd>Cmd+C</kbd>) | copy and exit |
| <kbd>Esc</kbd> | exit |

Example: copy a column. Here, the commit hashes of a `git log --oneline`: arrows to the first hash, <kbd>B</kbd>, <kbd>Shift+↓</kbd> × 5, <kbd>Shift+→</kbd> × 6, <kbd>Enter</kbd>.

![Mark mode: block selection of a column](../images/mark-mode.png)

## Selection highlight

With `xtermux.highlightSelection` (default on), selecting a single-line text highlights its other occurrences and marks all of them on the overview ruler (when the ruler is shown, see `terminal.integrated.shellIntegration.decorationsEnabled`). Double-click a word in a log to see where else it appears:

![Every occurrence of the selected word highlighted, with ruler marks](../images/selection-highlight.png)

## Search the web

`Xtermux: Search the Web for Selection` opens `xtermux.searchWebUrl` (`%s` is replaced with the selection; Google by default).

```jsonc
"xtermux.searchWebUrl": "https://duckduckgo.com/?q=%s"
```

## Keyboard for terminal apps

- <kbd>Shift+Enter</kbd> sends `ESC CR`, which TUIs such as Claude Code read as "new line" instead of "submit". Programs that enable the kitty keyboard protocol get `CSI 13;2u` instead (see [Escape sequences](../reference/escape-sequences.md#keyboard)).
- <kbd>Alt</kbd> as Meta on macOS: `terminal.integrated.macOptionIsMeta`.
- Keys bound to VS Code (Command Palette…) never reach the shell: see [Key bindings](../reference/keybindings.md#keys-left-to-vs-code).

## Mouse and context menus

- **Right-click** or **middle-click** in a terminal pastes.
- **Shift+right-click** or **Ctrl+right-click** opens the terminal context menu (copy, paste, copy as, command entries, find, mark mode, split…).
- Tabs, the tab strip, title bars, the toolbar and text fields have their own context menus. The native webview menu never shows, and `terminal.integrated.rightClickBehavior` is ignored.
- Double-click selects a word, triple-click a line.

Next: [Links](09-links.md).
