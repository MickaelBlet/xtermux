# Getting started

## Open Xtermux

Any of these opens a Xtermux window:

- The **Xtermux** icon in the activity bar → **Open in New Window** (an auxiliary VS Code window), **Open in Editor** (an editor tab), or **Open Session…**.
- The Command Palette (`F1`): `Xtermux: Open in New Window`, `Xtermux: Open in Editor`, `Xtermux: New Xtermux Window`.

When VS Code restarts, the Xtermux windows of the previous session come back with their tabs, splits and scrollback (see [Windows and sessions](05-windows-and-sessions.md)).

## Tour

![Xtermux window](../images/hero.png)

- **Tab bar** (top by default): one tab per terminal layout. A tab shows its icon, title and color; a split tab shows a pane count. `+` opens a new tab with the default profile, `⌄` opens the [profile menu](06-profiles.md).
- **Toolbar** (right): buttons for any command, then the gear that opens the settings menu. See [Custom actions and toolbar](11-custom-actions-and-toolbar.md).
- **Panes**: the focused pane has a colored border; others are slightly dimmed.
- **Command decorations** (left gutter): a dot per command, blue on success and red on failure, when shell integration is active. Click one for its menu. See [Shell integration](07-shell-integration.md).

## First steps

| Do | Keys |
| --- | --- |
| New tab | <kbd>Ctrl+Shift+T</kbd> |
| Split right / down | <kbd>Ctrl+Shift+E</kbd> / <kbd>Ctrl+Shift+O</kbd> |
| Move focus between panes | <kbd>Alt+←/→/↑/↓</kbd> |
| Zoom the focused pane | <kbd>Ctrl+Shift+X</kbd> |
| Close the pane | <kbd>Ctrl+Shift+W</kbd> |
| Next / previous tab | <kbd>Ctrl+PageDown</kbd> / <kbd>Ctrl+PageUp</kbd> |
| Find | <kbd>Ctrl+F</kbd> (<kbd>Cmd+F</kbd>) |
| Copy / paste | <kbd>Ctrl+Shift+C</kbd> / <kbd>Ctrl+Shift+V</kbd> (<kbd>Cmd+C</kbd> / <kbd>Cmd+V</kbd>) |

Every action is a VS Code command named `xtermux.*`: search `Xtermux:` in the Command Palette for the full list, or see [Commands](../reference/commands.md). Default keys only apply while a Xtermux window has focus, so they never clash with the editor.

## Settings

Xtermux reads most `terminal.integrated.*` settings (profiles, fonts, cursor, scrollback…) and adds its own `xtermux.*` settings. Open them with the gear → **Open Settings**, or `Xtermux: Open Settings`. Changes apply live.

Next: [Tabs](03-tabs.md).
