# Custom actions and toolbar

## Custom actions

`xtermux.actions` defines your own actions. Each has a `name` (also its id unless `id` is set), an optional `icon` (codicon) and `description`, and **one** of:

| Field | Runs |
| --- | --- |
| `text` | sends the text to the focused pane (end with `\r` to execute it) |
| `action` + `args` | a Xtermux action (`xtermux.*` id without the prefix) or another custom action |
| `actions` | steps in order: an action id, `{ "text": "…" }`, or `{ "action": "…", "args": … }` |

```jsonc
// settings.json
"xtermux.actions": [
  { "name": "Git status", "icon": "git-commit", "text": "git status\r" },
  { "name": "Dev layout", "icon": "layout-sidebar-right", "actions": ["splitRight", { "text": "npm run watch\r" }, "focusLeft"] },
  { "id": "bash", "name": "New bash tab", "action": "newTab", "args": { "profile": "bash" } }
]
```

Run them with `Xtermux: Run Action…` (a quick pick of all custom actions), from the toolbar, or with a key:

```jsonc
// keybindings.json
{ "key": "ctrl+alt+g", "command": "xtermux.runAction", "args": { "id": "Git status" }, "when": "activeWebviewPanelId == 'xtermux'" }
```

`Xtermux: Send Input` sends literal text without defining an action:

```jsonc
{ "key": "ctrl+alt+l", "command": "xtermux.sendInput", "args": { "text": "ls -la\r" }, "when": "activeWebviewPanelId == 'xtermux'" }
```

## Toolbar

The toolbar sits at the end of the tab bar, before the gear button.

![Toolbar with built-in and custom buttons](../images/toolbar.png)

`xtermux.toolbar` lists its buttons: Xtermux action ids, custom action ids (or names) and `"separator"`.

```jsonc
"xtermux.toolbar": ["duplicatePane", "toggleZoom", "separator", "git-status", "dev-layout", "separator", "openSession", "toggleTabOrientation"]
```

From the window:

- drag a button to reorder;
- right-click a button: **Move Left / Right**, **Add Separator**, **Remove from Toolbar**, **Customize Toolbar…** (a pick list of every action), **Reset Toolbar**.

![Toolbar button context menu](../images/toolbar-menu.png)

## Settings menu

The gear opens quick toggles for the most used settings: tab position, pane title bar, notifications, session restore, selection highlight, toolbar, and **Open Settings**.

![Settings menu](../images/settings-menu.png)

Next: [Notifications and progress](12-notifications.md).
