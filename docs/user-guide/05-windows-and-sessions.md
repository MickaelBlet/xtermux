# Windows and sessions

## Several windows

You can open as many Xtermux windows as you want, as auxiliary VS Code windows (`Xtermux: Open in New Window`, `New Xtermux Window`) or as editor tabs (`Open in Editor`). An editor-tab Xtermux can be dragged out of the main window like any editor.

Tabs move between windows **with their running processes and scrollback**:

- `Xtermux: Move Tab to New Window`
- `Xtermux: Move Tab to Window…` (pick the target window)
- Tab context menu → **Move to New Window** / **Move to Window…**

`Xtermux: Search Tabs…` lists the tabs and panes of every window and focuses the one you pick.

Example: keep a build running in a tab, move it to its own window on a second screen with **Move to New Window**, then bring it back later with **Move to Window…**: the build never stops.

## Session restore

With `xtermux.restoreSession` (default `true`), Xtermux windows come back when VS Code reopens the workspace, with:

- tabs, splits and their ratios, titles, colors, icons;
- profiles, current directories, read-only and broadcast state;
- scrollback (last 5000 lines, saved every 5 seconds), followed by a `[Restored <date>]` bar.

![Restored panes: saved scrollback, the Restored bar, then a new shell](../images/session-restore.png)

Shells are relaunched: processes do not survive a VS Code restart.

### Reviving programs

`xtermux.reviveCommands` maps a process name to a command run in the restored pane when that process was in the foreground when the session was saved. It also applies to **Restore Last Closed Tab**. The default revives Claude Code with `claude --continue`.

```jsonc
"xtermux.reviveCommands": {
  "claude": "claude --continue",   // the default
  "nvim": "nvim -S Session.vim",   // vim session saved with :mksession
  "htop": "htop",
  "less": ""                       // "" disables an entry
}
```

Names are case-insensitive and `.exe` is ignored. The command runs in the pane's restored directory.

## Saved and recent sessions

Every session is saved automatically (layout and scrollback) as `Session <date of last use>`, and kept after its windows close: the last 20 are kept. A session ends when its last Xtermux window closes.

- `Xtermux: Save Session As…`: saves the current windows under a name.
- `Xtermux: Open Session…` (toolbar button by default): opens a recent session (from any workspace) or a named one, as extra windows. The trash button of an entry deletes it.

**Open Session…** works even when `xtermux.restoreSession` is off.

Example: save a `deploy` session with one tab per environment (`staging`, `prod`, each with its SSH panes and titles), close it, and reopen it with **Open Session…** → `deploy` whenever you deploy.

Next: [Profiles](06-profiles.md).
