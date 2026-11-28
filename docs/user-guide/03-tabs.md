# Tabs

![Tab bar: colored tabs, a split tab with its pane count, a bell mark and a progress ring](../images/tabs.png)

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

### Automatic titles

The automatic title and description follow `terminal.integrated.tabs.title` and `terminal.integrated.tabs.description`, like VS Code's terminal:

| Variable | Value |
| --- | --- |
| `${process}` | foreground process (`zsh`, `node`, `ssh`…), else the profile name |
| `${sequence}` | title set by the program (OSC 0 / 2) |
| `${cwd}`, `${cwdFolder}` | current directory, its last folder |
| `${workspaceFolder}`, `${workspaceFolderName}` | workspace folder name |
| `${profileName}`, `${shellType}` | profile name |
| `${separator}` | ` - `, only between non-empty parts |

```jsonc
// settings.json: "node - api" for a node process in ~/work/api
"terminal.integrated.tabs.title": "${process}${separator}${cwdFolder}",
// let programs (vim, ssh, htop…) name the tab, fall back to the process
"terminal.integrated.tabs.title": "${sequence}${separator}${process}"
```

A tab shows the automatic title of its focused pane, unless the tab was renamed. A renamed pane keeps its title in its title bar.

## Reorder and switch

- Drag a tab to reorder it, or `Xtermux: Move Tab Left / Right`.
- <kbd>Ctrl+PageDown</kbd> / <kbd>Ctrl+PageUp</kbd>: next / previous tab.
- <kbd>Ctrl+Tab</kbd> / <kbd>Ctrl+Shift+Tab</kbd>: most-recently-used switcher. Keep <kbd>Ctrl</kbd> down, press <kbd>Tab</kbd> to move, release to switch.

![Most-recently-used tab switcher](../images/tab-switcher.png)

- `Xtermux: Search Tabs…`: a quick pick over the tabs and panes of **every** Xtermux window.
- `Xtermux: Focus Tab 1…9` and `Focus Last Tab` have no default keys. For example, <kbd>Alt+1</kbd>…<kbd>Alt+9</kbd> like in browsers:

```jsonc
// keybindings.json
[
  { "key": "alt+1", "command": "xtermux.focusTab1", "when": "activeWebviewPanelId == 'xtermux'" },
  { "key": "alt+2", "command": "xtermux.focusTab2", "when": "activeWebviewPanelId == 'xtermux'" },
  { "key": "alt+3", "command": "xtermux.focusTab3", "when": "activeWebviewPanelId == 'xtermux'" },
  { "key": "alt+9", "command": "xtermux.focusLastTab", "when": "activeWebviewPanelId == 'xtermux'" }
]
```

A key bound to a `xtermux.*` command no longer reaches the shell (here <kbd>Alt+1</kbd>, the readline digit argument).

## Tab marks

| Mark | Meaning |
| --- | --- |
| Bell icon, pulsing tab | A background pane rang the bell or needs attention, until you look at it |
| Ring around the icon | Progress reported by a program (OSC 9;4): blue, red on error, yellow when paused. See [Notifications and progress](12-notifications.md#progress) |
| Blue / red dot | A long command succeeded / failed while the tab was not visible |
| Pane count (`3`) | Number of panes of a split tab |

## Vertical tabs

`xtermux.tabOrientation: "vertical"` (or the toolbar button **Toggle Tab Orientation**, or gear → **Tab Position** → Left / Right) shows tabs in a sidebar. Split tabs list one row per pane, like VS Code's terminal list. Drag the sidebar edge to resize it (`xtermux.tabSidebarWidth`), double-click the edge to fit the titles.

![Vertical tabs](../images/vertical-tabs.png)

`xtermux.tabPosition` puts the tab bar at the `start` (top / left) or `end` (bottom / right):

```jsonc
// tabs on the right, 240 px wide
"xtermux.tabOrientation": "vertical",
"xtermux.tabPosition": "end",
"xtermux.tabSidebarWidth": 240
```

## Broadcast input

`Xtermux: Toggle Broadcast Input to All Panes of the Tab` (tab context menu → **Broadcast Input**) sends what you type to every pane of the tab. See [Panes](04-panes.md#broadcast-input).

Next: [Panes](04-panes.md).
