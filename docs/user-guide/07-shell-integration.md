# Shell integration

Xtermux injects VS Code's own shell integration scripts into bash, zsh, fish and PowerShell (`terminal.integrated.shellIntegration.enabled`). Shells configured by hand with OSC 633 (VS Code), OSC 133 (FinalTerm), OSC 7 or OSC 9;9 work too: see [Remote shells and other shells](#remote-shells-and-other-shells) and [Escape sequences](../reference/escape-sequences.md).

## Command decorations

Each command gets a dot in the left gutter: blue on success, red on failure, hollow while running. `terminal.integrated.shellIntegration.decorationsEnabled` controls them (`both`, `gutter`, `overviewRuler`, `never`).

Click a dot:

![Command decoration menu](../images/shell-integration.png)

- **Rerun Command**
- **Copy Command**, **Copy Output**, **Copy Command and Output**
- **Select Output**

The copied lines flash briefly. The copy and select entries also appear in the pane context menu (<kbd>Shift</kbd>+right-click) when you click inside a finished command's block:

![Pane context menu inside a command: Copy Command, Copy Output, Select Output](../images/pane-context-menu.png)

**Copy Last Command**, **Copy Last Command Output** and **Copy Last Command and Output** (`xtermux.copyLastCommand*`, no default keys) act on the focused pane's latest command:

```jsonc
// keybindings.json: copy the output of the last command, e.g. to paste a stack trace
{ "key": "ctrl+alt+c", "command": "xtermux.copyLastCommandOutput", "when": "activeWebviewPanelId == 'xtermux'" }
```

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

## Remote shells and other shells

The scripts are injected into local shells only. On an SSH host, or for a shell VS Code does not support, a few prompt hooks give the same features (decorations, command navigation, copy output, remote directory for **Split** / **Duplicate**):

```bash
# ~/.bashrc on the remote host (bash 4.4+)
__xtermux_prompt() {
  local status=$?
  printf '\e]133;D;%s\a\e]7;file://%s%s\a\e]133;A\a' "$status" "$HOSTNAME" "$PWD"
}
PROMPT_COMMAND="__xtermux_prompt${PROMPT_COMMAND:+;$PROMPT_COMMAND}"
PS1="$PS1"'\[\e]133;B\a\]'
PS0=$'\e]133;C\a'
```

```zsh
# ~/.zshrc on the remote host
__xtermux_precmd() { printf '\e]133;D;%s\a\e]7;file://%s%s\a\e]133;A\a' "$?" "$HOST" "$PWD"; }
__xtermux_preexec() { printf '\e]133;C\a'; }
precmd_functions=(__xtermux_precmd $precmd_functions)
preexec_functions+=(__xtermux_preexec)
PS1="$PS1"$'%{\e]133;B\a%}'
```

`133;A` / `B` / `C` / `D` mark the prompt, the command line, its output and its end (with the exit code); `7` reports the directory. Without OSC 633 `E`, the command text is read from the screen.

Only the directory is needed for **Split** / **Duplicate** to reconnect in the same remote directory:

```bash
PROMPT_COMMAND='printf "\e]7;file://%s%s\a" "$HOSTNAME" "$PWD"'
```

Next: [Text and clipboard](08-text-and-clipboard.md).
