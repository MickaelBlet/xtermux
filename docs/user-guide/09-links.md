# Links

Hold <kbd>Ctrl</kbd> (<kbd>Cmd</kbd> on macOS) and click a link. Links are underlined on hover, with a tooltip.

![File link with line number under the mouse](../images/links.png)

## What is detected

| Kind | Examples | Opens |
| --- | --- | --- |
| URLs | `https://…`, `http://…` | browser (VS Code's external opener) |
| Files | `src/app.ts`, `./a.ts:12`, `a.ts:12:5`, `a.ts(12,5)`, `"a.ts", line 12` | editor, at the line and column |
| Folders | `./media/fonts/`, `/var/log` | reveals the folder in the Explorer when it is in the workspace, otherwise opens it in a new VS Code window |

Relative paths are resolved against the pane's current directory (from shell integration), then the workspace folder. A path that does not exist opens **Quick Open** prefilled with it.

## Where files open

`xtermux.openLinksIn`:

- `mainWindow` (default): in the main VS Code window, which is brought to front.
- `beside`: in the editor group next to the Xtermux editor tab.

Next: [Find and navigation](10-find-and-navigation.md).
