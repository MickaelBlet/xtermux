# Custom actions and toolbar

## Custom actions

`xtermux.actions` defines your own actions. Each has a `name` (also its id unless `id` is set), an optional `icon` ([codicon](https://microsoft.github.io/vscode-codicons/dist/codicon.html)) and `description`, and **one** of:

| Field | Runs |
| --- | --- |
| `text` | sends the text to the focused pane (end with `\r` to execute it) |
| `action` + `args` | a Xtermux action (`xtermux.*` id without the prefix) or another custom action (by id) |
| `actions` | steps in order: an action id, `{ "text": "…" }`, or `{ "action": "…", "args": … }` |

```jsonc
// settings.json
"xtermux.actions": [
  // Type and run a command.
  { "id": "git-status", "name": "Git status", "icon": "git-commit", "text": "git status\r" },

  // Split, start the watcher on the right, come back to the left pane.
  {
    "id": "dev-layout",
    "name": "Dev layout",
    "icon": "layout-sidebar-right",
    "actions": ["splitRight", { "text": "npm run watch\r" }, "focusLeft"]
  },

  // Stop what runs in the pane (Ctrl+C) and start it again.
  { "id": "restart", "name": "Restart dev server", "icon": "debug-restart", "actions": [{ "text": "\u0003" }, { "text": "npm run dev\r" }] },

  // A Xtermux action with arguments: a new tab with a profile.
  { "id": "bash", "name": "New bash tab", "icon": "terminal-bash", "action": "newTab", "args": { "profile": "bash" } },

  // Open a production shell that does not take input until you unlock it.
  { "id": "prod", "name": "Prod (read-only)", "icon": "lock", "actions": [{ "action": "newTab", "args": { "profile": "prod-db" } }, "toggleReadOnly"] },

  // Custom actions can call each other.
  { "id": "morning", "name": "Morning setup", "actions": ["dev-layout", "git-status"] }
]
```

Escape sequences in `text`: `\r` is Enter, `\u0003` is <kbd>Ctrl+C</kbd>, `\u001b` is <kbd>Esc</kbd>, `\t` is <kbd>Tab</kbd>.

Run them with `Xtermux: Run Action…` (a quick pick of all custom actions), from the toolbar, or with a key:

```jsonc
// keybindings.json
{ "key": "ctrl+alt+g", "command": "xtermux.runAction", "args": { "id": "git-status" }, "when": "activeWebviewPanelId == 'xtermux'" }
```

`Xtermux: Send Input` sends literal text without defining an action:

```jsonc
{ "key": "ctrl+alt+l", "command": "xtermux.sendInput", "args": { "text": "ls -la\r" }, "when": "activeWebviewPanelId == 'xtermux'" }
```

## Toolbar

The toolbar sits at the end of the tab bar, before the gear button.

![Toolbar with built-in and custom buttons](../images/toolbar.png)

`xtermux.toolbar` lists its buttons: Xtermux action ids (see the **Toolbar** column of [Commands](../reference/commands.md)), custom action ids (or names) and `"separator"`. The toolbar above comes from:

```jsonc
"xtermux.toolbar": ["duplicatePane", "toggleZoom", "separator", "git-status", "dev-layout", "separator", "openSession", "toggleTabOrientation"]
```

The default is `["toggleZoom", "splitDown", "splitRight", "openSession", "toggleTabOrientation"]`; `[]` hides the toolbar (the gear stays).

From the window:

- drag a button to reorder;
- right-click a button: **Move Left / Right**, **Add Separator**, **Remove from Toolbar**, **Customize Toolbar…** (a pick list of every action), **Reset Toolbar**.

![Toolbar button context menu](../images/toolbar-menu.png)

Changes made from the window are written to `xtermux.toolbar` in your user settings.

## Settings menu

The gear opens quick toggles for the most used settings: tab position, pane title bar, notifications, session restore, selection highlight, toolbar, and **Open Settings**.

![Settings menu](../images/settings-menu.png)

## Key bindings

Every built-in and custom action can get a key in `keybindings.json`, including two-key chords. See [Key bindings](../reference/keybindings.md) and the [tmux-like keys recipe](14-recipes.md#tmux-like-keys).

Next: [Notifications and progress](12-notifications.md).
