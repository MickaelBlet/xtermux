# Troubleshooting

## Limitations

- Restored sessions relaunch shells: running processes are not kept across VS Code restarts (scrollback is; tabs moved between windows keep both). Use `xtermux.reviveCommands` to restart some programs.
- User key bindings are read from the default profile's `keybindings.json` (best effort): `xtermux.*` keys bound only in another VS Code profile are consumed by the terminal instead of running the command.
- **Copy as HTML** falls back to copying the HTML source when the webview cannot write rich clipboard content.
- VS Code's terminal API (`vscode.window.terminals`, tasks, debug consoles) does not see Xtermux panes.
- The kitty keyboard protocol is only partly supported (see [Escape sequences](../reference/escape-sequences.md#keyboard)).

## FAQ

**A key does nothing in Xtermux / reaches the shell instead of running a command.**
Default keys only apply while a Xtermux window is focused. Check `keybindings.json` for a removal (`"-xtermux.…"`), or a binding in another VS Code profile (see above). Keys not bound to a `xtermux.*` command go to the shell, except those left to VS Code (see [Key bindings](../reference/keybindings.md)).

**A shell shortcut no longer works (Ctrl+B, Alt+1…).**
The key is bound to a `xtermux.*` command, possibly as the first key of a chord. Remove or change that binding in `keybindings.json`.

**Ctrl+C copies instead of interrupting the program.**
It only copies when text is selected: press <kbd>Esc</kbd> (or click) to clear the selection first. `xtermux.ctrlCopyPaste: false` always sends <kbd>Ctrl+C</kbd> / <kbd>Ctrl+V</kbd> to the shell.

**`F1` / `Ctrl+Shift+P` do not open the Command Palette.**
`terminal.integrated.sendKeybindingsToShell` is on: only `F1` and `Mod+Shift+P` are kept for VS Code then.

**No command decorations, no recent commands, splits do not keep the directory.**
Shell integration is not active. Check `terminal.integrated.shellIntegration.enabled`, and that your shell is bash, zsh, fish or PowerShell. Over SSH, or with another shell, add the prompt hooks of [Remote shells and other shells](07-shell-integration.md#remote-shells-and-other-shells).

**Shift+Enter sends the prompt instead of adding a new line.**
Xtermux sends `ESC CR` for <kbd>Shift+Enter</kbd> (or `CSI 13;2u` to programs using the kitty keyboard protocol). A program that reads neither sees a plain <kbd>Enter</kbd>; check its own key settings (some offer <kbd>Alt+Enter</kbd> or `\` + <kbd>Enter</kbd>).

**Pasting an image does nothing.**
Without text on the clipboard, Xtermux sends a raw <kbd>Ctrl+V</kbd> to the program, which must read the clipboard itself (Claude Code does). Shells ignore it.

**A progress ring stays on a tab.**
The program exited without clearing its OSC 9;4 progress. Run `printf '\e]9;4;0\a'` in that pane.

**Blurry or garbled text, missing glyphs.**
Try `terminal.integrated.gpuAcceleration: "off"` (DOM renderer). For icons in prompts, the bundled Symbols Nerd Font is used automatically after your font.

**Windows do not come back after a restart.**
Check `xtermux.restoreSession`. Older sessions are still available from `Xtermux: Open Session…`.

**Ctrl+click on a file opens Quick Open.**
The path could not be resolved: the pane directory is unknown (no shell integration) or the file does not exist.

**Files open in the main window, not next to Xtermux.**
Set `xtermux.openLinksIn: "beside"` (it applies to Xtermux in an editor tab).
