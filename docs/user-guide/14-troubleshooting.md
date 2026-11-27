# Troubleshooting

## Limitations

- Restored sessions relaunch shells: running processes are not kept across VS Code restarts (scrollback is; tabs moved between windows keep both). Use `xtermux.reviveCommands` to restart some programs.
- User key bindings are read from the default profile's `keybindings.json` (best effort): `xtermux.*` keys bound only in another VS Code profile are consumed by the terminal instead of running the command.
- **Copy as HTML** falls back to copying the HTML source when the webview cannot write rich clipboard content.
- VS Code's terminal API (`vscode.window.terminals`, tasks, debug consoles) does not see Xtermux panes.

## FAQ

**A key does nothing in Xtermux / reaches the shell instead of running a command.**
Default keys only apply while a Xtermux window is focused. Check `keybindings.json` for a removal (`"-xtermux.…"`), or a binding in another VS Code profile (see above). Keys not bound to a `xtermux.*` command go to the shell, except those left to VS Code (see [Key bindings](../reference/keybindings.md)).

**`F1` / `Ctrl+Shift+P` do not open the Command Palette.**
`terminal.integrated.sendKeybindingsToShell` is on: only `F1` and `Mod+Shift+P` are kept for VS Code then.

**No command decorations, no recent commands, splits do not keep the directory.**
Shell integration is not active. Check `terminal.integrated.shellIntegration.enabled`, and that your shell is bash, zsh, fish or PowerShell, or that it emits OSC 633 / 133 and OSC 7 itself. See [Shell integration](07-shell-integration.md).

**Blurry or garbled text, missing glyphs.**
Try `terminal.integrated.gpuAcceleration: "off"` (DOM renderer). For icons in prompts, the bundled Symbols Nerd Font is used automatically after your font.

**Windows do not come back after a restart.**
Check `xtermux.restoreSession`. Older sessions are still available from `Xtermux: Open Session…`.

**Ctrl+click on a file opens Quick Open.**
The path could not be resolved: the pane directory is unknown (no shell integration) or the file does not exist.
