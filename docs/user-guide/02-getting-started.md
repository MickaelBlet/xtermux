# Getting started

## Open Xtermux

Any of these opens a Xtermux window:

- The **Xtermux** icon in the activity bar → **Open in New Window** (an auxiliary VS Code window), **Open in Editor** (an editor tab), or **Open Session…**.
- The Command Palette (`F1`): `Xtermux: Open in New Window`, `Xtermux: Open in Editor`, `Xtermux: New Xtermux Window`.

When VS Code restarts, the Xtermux windows of the previous session come back with their tabs, splits and scrollback (see [Windows and sessions](05-windows-and-sessions.md)).

## Tour

![Xtermux window: a split tab, a tab with a bell mark and a tab reporting progress](../images/hero.png)

- **Tab bar** (top by default): one tab per terminal layout. A tab shows its icon, title and color; a split tab shows its pane count (`xtermux 3`). Marks tell what happens in background tabs: here `logs` rang the bell and `package` reports progress (ring around the icon). `+` opens a new tab with the default profile, `⌄` opens the [profile menu](06-profiles.md).
- **Toolbar** (right): by default Toggle Zoom, Split Down, Split Right, Open Session and Toggle Tab Orientation, then the gear that opens the settings menu. See [Custom actions and toolbar](11-custom-actions-and-toolbar.md).
- **Panes**: the focused pane has a colored border; the others are slightly dimmed.
- **Command decorations** (left gutter): a dot per command, blue on success and red on failure, when shell integration is active. Click one for its menu. See [Shell integration](07-shell-integration.md).
- **Overview ruler** (right edge): command, find and selection marks over the whole scrollback.

## Example: a project layout in one minute

1. `Xtermux: Open in New Window`. A window opens with one tab in your workspace folder.
2. <kbd>Ctrl+Shift+E</kbd>: split right. The new pane starts in the same directory. Run `npm run watch`.
3. <kbd>Ctrl+Shift+O</kbd>: split the right pane down. Run `npm test`.
4. <kbd>Alt+←</kbd>: back to the left pane, to run commands.
5. Right-click the tab → **Rename…** (`my-project`), **Change Color…**, **Change Icon…**.
6. Close VS Code and reopen it: the window comes back with the same tab, splits, titles and scrollback, and new shells in the same directories.

To get this layout with one click instead, turn it into a [custom action](11-custom-actions-and-toolbar.md#custom-actions) or see the [recipes](14-recipes.md#a-project-layout-in-one-click).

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
| Copy / paste | <kbd>Ctrl+Shift+C</kbd> / <kbd>Ctrl+Shift+V</kbd>, or <kbd>Ctrl+C</kbd> (with a selection) / <kbd>Ctrl+V</kbd> (<kbd>Cmd+C</kbd> / <kbd>Cmd+V</kbd>) |

Every action is a VS Code command named `xtermux.*`: search `Xtermux:` in the Command Palette for the full list, or see [Commands](../reference/commands.md). Default keys only apply while a Xtermux window has focus, so they never clash with the editor.

## Mouse

| Do | Mouse |
| --- | --- |
| Paste | right-click or middle-click in a terminal |
| Terminal context menu | <kbd>Shift</kbd>+right-click or <kbd>Ctrl</kbd>+right-click |
| Open a link or a file | <kbd>Ctrl</kbd>+click (<kbd>Cmd</kbd>+click) |
| Move a pane | drag its title bar, or <kbd>Alt</kbd>+drag inside it |
| Reorder tabs | drag them |
| Rename a tab | double-click it |
| Close a tab | middle-click it |

## Settings

Xtermux reads most `terminal.integrated.*` settings (profiles, fonts, cursor, scrollback…) and adds its own `xtermux.*` settings. Open them with the gear → **Open Settings**, or `Xtermux: Open Settings`. Changes apply live.

A typical start:

```jsonc
// settings.json
{
  "terminal.integrated.fontFamily": "'Cascadia Code', monospace",
  "terminal.integrated.fontSize": 13,
  "xtermux.paneTitleBar": "multiple",      // title bars when a tab is split
  "xtermux.tabOrientation": "vertical",    // tabs in a sidebar
  "xtermux.notifyCommandFinished": 30       // notify when a 30 s+ command ends unseen
}
```

Next: [Tabs](03-tabs.md).
