# Tabs

![Tab bar with colored tabs, a bell mark and a progress ring](../images/tabs.png)

## Create and close

| Action | How |
| --- | --- |
| New tab (default profile) | `+`, <kbd>Ctrl+Shift+T</kbd>, right-click the empty tab strip |
| New tab with a profile | `⌄` next to `+`, `Xtermux: New Tab with Profile…` |
| Duplicate tab (same layout, profiles and directories) | Tab context menu, `Xtermux: Duplicate Tab` |
| Close tab | `×` on the tab, middle-click, `Xtermux: Close Tab` |
| Close others / to the right | Tab context menu |
| Restore the last closed tab (last 10, with scrollback) | <kbd>Ctrl+Alt+Shift+T</kbd> (<kbd>Cmd+Alt+Shift+T</kbd>) |

## Rename, color, icon

Right-click a tab:

![Tab context menu](../images/tab-context-menu.png)

- **Rename…** (or double-click the tab): a fixed title. Clear it to go back to the automatic title.
- **Change Color…**: one of the terminal ANSI colors of the theme; the tab gets a colored underline and icon.
- **Change Icon…**: any [codicon](https://microsoft.github.io/vscode-codicons/dist/codicon.html).

The automatic title and description follow `terminal.integrated.tabs.title` and `terminal.integrated.tabs.description` (`${process}`, `${cwdFolder}`, `${sequence}`…), like VS Code's terminal.

## Reorder and switch

- Drag a tab to reorder it, or `Xtermux: Move Tab Left / Right`.
- <kbd>Ctrl+PageDown</kbd> / <kbd>Ctrl+PageUp</kbd>: next / previous tab. `Xtermux: Focus Tab 1…9` and `Focus Last Tab` are available for your own keys.
- <kbd>Ctrl+Tab</kbd> / <kbd>Ctrl+Shift+Tab</kbd>: most-recently-used switcher. Keep <kbd>Ctrl</kbd> down, press <kbd>Tab</kbd> to move, release to switch.

![Most-recently-used tab switcher](../images/tab-switcher.png)

- `Xtermux: Search Tabs…`: a quick pick over the tabs and panes of **every** Xtermux window.

## Tab marks

| Mark | Meaning |
| --- | --- |
| Bell icon, pulsing tab | A background pane rang the bell or needs attention, until you look at it |
| Ring around the icon | Progress reported by a program (OSC 9;4), see [Notifications and progress](12-notifications.md) |
| Blue / red dot | A long command succeeded / failed while the tab was not visible |
| Pane count (`3`) | Number of panes of a split tab |

## Vertical tabs

`xtermux.tabOrientation: "vertical"` (or the toolbar button **Toggle Tab Orientation**, or gear → **Tab Position** → Left / Right) shows tabs in a sidebar. Split tabs list one row per pane, like VS Code's terminal list. Drag the sidebar edge to resize it (`xtermux.tabSidebarWidth`), double-click the edge to fit the titles.

![Vertical tabs](../images/vertical-tabs.png)

`xtermux.tabPosition` puts the tab bar at the `start` (top / left) or `end` (bottom / right).

## Broadcast input

`Xtermux: Toggle Broadcast Input to All Panes of the Tab` (tab context menu → **Broadcast Input**) sends what you type to every pane of the tab. See [Panes](04-panes.md#broadcast-input).

Next: [Panes](04-panes.md).
