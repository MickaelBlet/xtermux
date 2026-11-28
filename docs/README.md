# Xtermux documentation

Xtermux is a VS Code extension that opens a terminal manager in its own windows: tabs (horizontal or vertical), split panes, shell integration, links, find, mark mode and session restore, rendered with xterm.js. It uses the `node-pty` bundled with VS Code and VS Code's own shell integration scripts, and it follows your VS Code theme, settings, commands and key bindings.

![Xtermux: a split tab with command decorations, a bell mark and a progress ring in the tab bar](images/hero.png)

## Where to start

| You want to… | Read |
| --- | --- |
| Install Xtermux | [Installation](user-guide/01-installation.md) |
| Learn the basics in five minutes | [Getting started](user-guide/02-getting-started.md) |
| Copy a ready-made setup | [Recipes](user-guide/14-recipes.md) |
| Look up a command, key or setting | [Reference](#reference) |
| Something does not work | [Troubleshooting](user-guide/15-troubleshooting.md) |

## User guide

1. [Installation](user-guide/01-installation.md): requirements, installing or building the `.vsix`, remote / WSL
2. [Getting started](user-guide/02-getting-started.md): opening Xtermux, UI tour, a first layout, mouse
3. [Tabs](user-guide/03-tabs.md): create, rename, color, icon, title templates, reorder, switch, marks, vertical tabs
4. [Panes](user-guide/04-panes.md): split, focus, resize, zoom, swap, move, title bar, drag & drop, read-only, broadcast
5. [Windows and sessions](user-guide/05-windows-and-sessions.md): several windows, moving tabs, session restore, reviving programs, saved sessions
6. [Profiles](user-guide/06-profiles.md): `terminal.integrated.profiles`, generated SSH and WSL profiles
7. [Shell integration](user-guide/07-shell-integration.md): command decorations, copy output, command navigation, recent commands, remote shells
8. [Text and clipboard](user-guide/08-text-and-clipboard.md): copy / paste, image paste, copy as HTML / ANSI, paste filters, mark mode, selection highlight, keys for TUIs
9. [Links](user-guide/09-links.md): URLs, files with line / column, folders
10. [Find and navigation](user-guide/10-find-and-navigation.md): find widget, scrolling, scroll marks
11. [Custom actions and toolbar](user-guide/11-custom-actions-and-toolbar.md): `xtermux.actions`, `xtermux.toolbar`, settings menu
12. [Notifications and progress](user-guide/12-notifications.md): OSC 9 / 777, finished commands, bell, OSC 9;4 progress
13. [Appearance](user-guide/13-appearance.md): theme colors, Xtermux-only colors, fonts, sizes, custom CSS, renderer
14. [Recipes](user-guide/14-recipes.md): project layout in one click, tmux-like keys, SSH fleet, production shell, Claude Code…
15. [Troubleshooting](user-guide/15-troubleshooting.md): limitations and FAQ

## Reference

- [Commands](reference/commands.md): every `xtermux.*` command with its default keys (generated)
- [Key bindings](reference/keybindings.md): default keymap, terminal keys, rebinding, chords, keys left to VS Code
- [Settings](reference/settings.md): every `xtermux.*` setting (generated)
- [terminal.integrated settings](reference/terminal-integrated.md): VS Code terminal settings Xtermux honors
- [Escape sequences](reference/escape-sequences.md): supported OSC sequences, images, clipboard, keyboard protocol

## Screenshots

| | |
| --- | --- |
| [![Vertical tabs](images/vertical-tabs.png)](user-guide/03-tabs.md#vertical-tabs) **Vertical tabs**, one row per pane | [![Panes with title bars](images/panes.png)](user-guide/04-panes.md) **Panes** with title bars, a read-only pane |
| [![Command decoration menu](images/shell-integration.png)](user-guide/07-shell-integration.md) **Command decorations** and their menu | [![Pane context menu](images/pane-context-menu.png)](user-guide/07-shell-integration.md#command-decorations) **Copy a command's output** from the context menu |
| [![Broadcast input](images/broadcast.png)](user-guide/04-panes.md#broadcast-input) **Broadcast input** to SSH panes | [![Pane drag and drop](images/pane-drag.png)](user-guide/04-panes.md#move-panes) **Drag & drop** panes |
| [![Session restore](images/session-restore.png)](user-guide/05-windows-and-sessions.md#session-restore) **Session restore** with scrollback | [![Progress](images/progress.png)](user-guide/12-notifications.md#progress) **Progress** on tabs and panes |
| [![Links](images/links.png)](user-guide/09-links.md) **File links** with line and column | [![Find](images/find.png)](user-guide/10-find-and-navigation.md) **Find** with ruler marks |
| [![Mark mode](images/mark-mode.png)](user-guide/08-text-and-clipboard.md#mark-mode) **Mark mode**, block selection | [![Selection highlight](images/selection-highlight.png)](user-guide/08-text-and-clipboard.md#selection-highlight) **Selection highlight** |
| [![Tab switcher](images/tab-switcher.png)](user-guide/03-tabs.md#reorder-and-switch) **Tab switcher** (most recently used) | [![Profile menu](images/profile-menu.png)](user-guide/06-profiles.md) **Profiles**, generated SSH and WSL |
| [![Light theme](images/theme-light.png)](user-guide/13-appearance.md#colors) **Follows the VS Code theme** | [![Custom colors](images/color-customizations.png)](user-guide/13-appearance.md#colors) **Xtermux-only colors** |
