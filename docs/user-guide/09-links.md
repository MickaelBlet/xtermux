# Links

Hold <kbd>Ctrl</kbd> (<kbd>Cmd</kbd> on macOS) and click a link. Links are underlined on hover, with a tooltip.

![File link with line number under the mouse](../images/links.png)

## What is detected

| Kind | Examples | Opens |
| --- | --- | --- |
| URLs | `https://…`, `http://…`, `ftp://…`, `file://…`, `vscode://…` | browser or handler (VS Code's external opener) |
| Files | `src/app.ts`, `./a.ts:12`, `a.ts:12:5`, `a.ts(12,5)`, `a.ts[12,5]`, `"a.ts", line 12`, `a.ts on line 12` | editor, at the line and column |
| Folders | `./media/fonts/`, `/var/log` | reveals the folder in the Explorer when it is in the workspace, otherwise opens it in a new VS Code window |

So the usual tool outputs are clickable as they are:

```text
src/webview/layout.ts:412:7 - error TS2345: …          tsc, eslint, grep -n, ripgrep
main.c:27:5: warning: unused variable 'x'             gcc, clang
  File "app/models.py", line 88, in save              Python tracebacks
src\Program.cs(14,9): error CS1002: ; expected        MSBuild, dotnet
    at render (src/webview/pane.ts:214:9)              Node.js stack traces
```

Relative paths are resolved against the pane's current directory (from shell integration), then the workspace folder. A path that does not exist opens **Quick Open** prefilled with it. Nerd Font / Powerline icons stuck to a path in a prompt are not part of the link.

## Where files open

`xtermux.openLinksIn`:

- `mainWindow` (default): in the main VS Code window, which is brought to front.
- `beside`: in the editor group next to the Xtermux editor tab.

```jsonc
// Xtermux in an editor tab on the left, files opening on the right
"xtermux.openLinksIn": "beside"
```

Next: [Find and navigation](10-find-and-navigation.md).
