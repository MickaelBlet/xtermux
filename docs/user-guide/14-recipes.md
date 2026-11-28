# Recipes

Ready-to-paste configurations for common workflows. `settings.json` and `keybindings.json` open from the Command Palette: **Preferences: Open User Settings (JSON)** and **Preferences: Open Keyboard Shortcuts (JSON)**.

Every key binding below uses `"when": "activeWebviewPanelId == 'xtermux'"`, so it only applies while a Xtermux window has focus.

## A project layout in one click

Split the tab, start the watcher on the right, the tests below it, and come back to the left pane, from a toolbar button or <kbd>Ctrl+Alt+D</kbd>:

```jsonc
// settings.json
"xtermux.actions": [
  {
    "id": "dev",
    "name": "Dev layout",
    "icon": "layout-sidebar-right",
    "actions": [
      "splitRight", { "text": "npm run watch\r" },
      "splitDown", { "text": "npm test -- --watch\r" },
      "focusLeft"
    ]
  }
],
"xtermux.toolbar": ["dev", "separator", "toggleZoom", "splitDown", "splitRight", "openSession", "toggleTabOrientation"]
```

```jsonc
// keybindings.json
{ "key": "ctrl+alt+d", "command": "xtermux.runAction", "args": { "id": "dev" }, "when": "activeWebviewPanelId == 'xtermux'" }
```

The layout is then saved with the session: after a restart, the same panes come back in the same directories (restart the watchers with **Run Recent Command…**, <kbd>Ctrl+Alt+R</kbd>, or [revive them](05-windows-and-sessions.md#reviving-programs)).

## tmux-like keys

Two-key chords with a <kbd>Ctrl+B</kbd> prefix:

```jsonc
// keybindings.json
[
  { "key": "ctrl+b v", "command": "xtermux.splitRight", "when": "activeWebviewPanelId == 'xtermux'" },
  { "key": "ctrl+b s", "command": "xtermux.splitDown", "when": "activeWebviewPanelId == 'xtermux'" },
  { "key": "ctrl+b z", "command": "xtermux.toggleZoom", "when": "activeWebviewPanelId == 'xtermux'" },
  { "key": "ctrl+b x", "command": "xtermux.closePane", "when": "activeWebviewPanelId == 'xtermux'" },
  { "key": "ctrl+b c", "command": "xtermux.newTab", "when": "activeWebviewPanelId == 'xtermux'" },
  { "key": "ctrl+b n", "command": "xtermux.nextTab", "when": "activeWebviewPanelId == 'xtermux'" },
  { "key": "ctrl+b p", "command": "xtermux.previousTab", "when": "activeWebviewPanelId == 'xtermux'" },
  { "key": "ctrl+b r", "command": "xtermux.renameTab", "when": "activeWebviewPanelId == 'xtermux'" },
  { "key": "ctrl+b m", "command": "xtermux.markMode", "when": "activeWebviewPanelId == 'xtermux'" },
  { "key": "ctrl+b h", "command": "xtermux.focusLeft", "when": "activeWebviewPanelId == 'xtermux'" },
  { "key": "ctrl+b j", "command": "xtermux.focusDown", "when": "activeWebviewPanelId == 'xtermux'" },
  { "key": "ctrl+b k", "command": "xtermux.focusUp", "when": "activeWebviewPanelId == 'xtermux'" },
  { "key": "ctrl+b l", "command": "xtermux.focusRight", "when": "activeWebviewPanelId == 'xtermux'" }
]
```

<kbd>Ctrl+B</kbd> then no longer reaches the shell (readline "backward char", or the prefix of a tmux running inside Xtermux): pick another prefix if you need it. Letters are used for the second key so the chords work on any keyboard layout.

## Run the same command on several servers

With the hosts in `~/.ssh/config` (see [generated profiles](06-profiles.md#generated-profiles)), one action opens a tab with one pane per server and turns broadcast on:

```jsonc
// settings.json
"xtermux.actions": [
  {
    "id": "fleet",
    "name": "Web fleet",
    "icon": "broadcast",
    "actions": [
      "newTab", { "text": "ssh web-1\r" },
      "splitRight", { "text": "ssh web-2\r" },
      "splitDown", { "text": "ssh web-3\r" },
      "toggleBroadcastInput"
    ]
  }
]
```

Everything typed in any pane now goes to the three servers. Make one pane read-only (`Xtermux: Toggle Read-Only`) to leave it out, toggle broadcast again to stop. See [Broadcast input](04-panes.md#broadcast-input).

## Never lose the directory over SSH

For **Split** and **Duplicate** of an SSH pane to reconnect in the same remote directory, the remote shell has to report it. Add to the remote `~/.bashrc`:

```bash
PROMPT_COMMAND='printf "\e]7;file://%s%s\a" "$HOSTNAME" "$PWD"'"${PROMPT_COMMAND:+;$PROMPT_COMMAND}"
```

The [full version](07-shell-integration.md#remote-shells-and-other-shells) also brings command decorations and **Copy Output** to remote commands.

## Know when a long job ends

```jsonc
// settings.json
"xtermux.notifyCommandFinished": 20,   // commands of 20 s or more…
"xtermux.notifications": "unfocused"   // …notify when you are not looking at them
```

Start the build, switch to another tab or window: when it ends, the tab gets a blue or red dot and VS Code shows a notification with a **Show** button. For scripts, report progress and errors yourself with OSC 9;4 and OSC 777: see [Notifications and progress](12-notifications.md).

## A safe production shell

A red tab with a lock: nothing you type reaches it until you unlock it with `Xtermux: Toggle Read-Only`.

```jsonc
// settings.json
"terminal.integrated.profiles.linux": {
  "prod": { "path": "ssh", "args": ["-t", "prod-1"], "icon": "warning", "color": "terminal.ansiRed" }
},
"xtermux.actions": [
  { "id": "prod", "name": "Production", "icon": "warning", "actions": [{ "action": "newTab", "args": { "profile": "prod" } }, "toggleReadOnly"] }
]
```

## Claude Code and other terminal agents

- <kbd>Shift+Enter</kbd> inserts a new line in the prompt instead of sending it.
- <kbd>Ctrl+V</kbd> with an image on the clipboard passes the paste to the agent (image paste).
- A running `claude` comes back after a VS Code restart: `xtermux.reviveCommands` runs `claude --continue` by default in panes where it was running.
- An agent waiting for you that rings the bell marks its tab, and one that sends OSC 9 / OSC 777 notifications shows a VS Code notification with a **Show** button.

## Copy a terminal session into an issue

1. Click the dot of the command → **Copy Command and Output**: plain text for a code block.
2. Or select the lines → `Xtermux: Copy as HTML`: colors kept, for a mail or a wiki page.
3. Or `Xtermux: Export Buffer to File…` for the whole scrollback.

## IDE-like layout

Xtermux in an editor tab next to your code, tabs on the left with one row per pane, files opened from links beside it:

```jsonc
// settings.json
"xtermux.tabOrientation": "vertical",
"xtermux.paneTitleBar": "multiple",
"xtermux.openLinksIn": "beside"
```

Then `Xtermux: Open in Editor` and drag its editor tab to the bottom or right editor group.

Next: [Troubleshooting](15-troubleshooting.md).
