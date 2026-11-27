# Shell integration

Xtermux injects VS Code's own shell integration scripts into bash, zsh, fish and PowerShell (`terminal.integrated.shellIntegration.enabled`). Shells configured by hand with OSC 633 (VS Code), OSC 133 (FinalTerm), OSC 7 or OSC 9;9 work too: see [Escape sequences](../reference/escape-sequences.md).

## Command decorations

Each command gets a dot in the left gutter: blue on success, red on failure, hollow while running. `terminal.integrated.shellIntegration.decorationsEnabled` controls them (`both`, `gutter`, `overviewRuler`, `never`).

Click a dot:

![Command decoration menu](../images/shell-integration.png)

- **Rerun Command**
- **Copy Command**, **Copy Output**, **Copy Command and Output**
- **Select Output**

## Command navigation

| Action | Keys |
| --- | --- |
| Scroll to previous / next command | <kbd>Ctrl+↑</kbd> / <kbd>Ctrl+↓</kbd> (<kbd>Cmd+↑/↓</kbd>) |
| Select to previous / next command | <kbd>Ctrl+Shift+↑</kbd> / <kbd>Ctrl+Shift+↓</kbd> (<kbd>Cmd+Shift+↑/↓</kbd>) |

## Recent commands and directories

- `Xtermux: Run Recent Command…` (<kbd>Ctrl+Alt+R</kbd>): commands of the current pane first, then of all windows.
- `Xtermux: Go to Recent Directory…` (<kbd>Ctrl+G</kbd>): `cd` into a directory visited before.

## Current directory

The pane directory (from OSC 633 `P;Cwd=`, OSC 7 or OSC 9;9) is used by splits, duplicates, file links, tab titles (`${cwd}`, `${cwdFolder}`) and session restore.

## Finished commands

When a command that ran at least `xtermux.notifyCommandFinished` seconds (default `10`, `0` disables) finishes while its pane is not visible, Xtermux marks the tab and, depending on `xtermux.notifications`, shows a notification. See [Notifications and progress](12-notifications.md).

Next: [Text and clipboard](08-text-and-clipboard.md).
