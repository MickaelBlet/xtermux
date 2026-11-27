# Key bindings

Xtermux keys are ordinary VS Code key bindings on `xtermux.*` commands, active only while a Xtermux window is focused:

```jsonc
"when": "activeWebviewPanelId == 'xtermux'"
```

## Defaults

`Mod` = <kbd>Ctrl</kbd> on Linux / Windows, <kbd>Cmd</kbd> on macOS. macOS keys in parentheses when different.

| Keys | Action |
| --- | --- |
| <kbd>Ctrl+Shift+T</kbd> | New tab |
| <kbd>Ctrl+Shift+E</kbd> / <kbd>Ctrl+Shift+O</kbd> | Split right / down (same profile and directory) |
| <kbd>Ctrl+Shift+5</kbd> (<kbd>Cmd+\\</kbd>) | Duplicate pane |
| <kbd>Ctrl+Shift+W</kbd> | Kill terminal (close pane) |
| <kbd>Ctrl+Shift+X</kbd> | Toggle pane zoom |
| <kbd>Alt+←/→/↑/↓</kbd> | Focus neighbor pane |
| <kbd>Alt+Shift+←/→/↑/↓</kbd> | Resize pane |
| <kbd>Ctrl+PageUp</kbd> / <kbd>Ctrl+PageDown</kbd> | Previous / next tab |
| <kbd>Ctrl+Tab</kbd> / <kbd>Ctrl+Shift+Tab</kbd> | Most recently used tab switcher (release <kbd>Ctrl</kbd> to switch) |
| <kbd>Ctrl+Alt+Shift+T</kbd> (<kbd>Cmd+Alt+Shift+T</kbd>) | Restore last closed tab |
| <kbd>Ctrl+Shift+M</kbd> (<kbd>Cmd+Shift+M</kbd>) | Mark mode |
| <kbd>Ctrl+Alt+R</kbd> | Run recent command |
| <kbd>Ctrl+G</kbd> | Go to recent directory |
| <kbd>Mod+↑/↓</kbd>, <kbd>Mod+Shift+↑/↓</kbd> | Scroll / select to previous / next command |
| <kbd>Mod+Home/End</kbd> | Scroll to top / bottom |
| <kbd>Ctrl+Alt+PageUp/PageDown</kbd> (<kbd>Alt+Cmd+PageUp/PageDown</kbd>) | Scroll one line |
| <kbd>Mod+F</kbd>, <kbd>F3</kbd>, <kbd>Shift+F3</kbd> | Find, next, previous |
| <kbd>Ctrl+Shift+C</kbd> / <kbd>Ctrl+Shift+V</kbd> (<kbd>Cmd+C</kbd> / <kbd>Cmd+V</kbd>) | Copy / paste |
| <kbd>Ctrl+Shift+A</kbd> (<kbd>Cmd+A</kbd>) | Select all |
| <kbd>Cmd+K</kbd> (macOS) | Clear |
| <kbd>Ctrl+Backspace</kbd> / <kbd>Ctrl+Delete</kbd> | Delete word left / right |

The complete list, with every command that has no default key, is in [Commands](commands.md).

## Rebind or remove

Use **Preferences: Open Keyboard Shortcuts** (search `xtermux`) or `keybindings.json`:

```jsonc
// keybindings.json
[
  // Add a key
  { "key": "ctrl+alt+m", "command": "xtermux.addMark", "when": "activeWebviewPanelId == 'xtermux'" },
  // Remove a default
  { "key": "ctrl+shift+e", "command": "-xtermux.splitRight" },
  // Command with arguments
  { "key": "ctrl+alt+b", "command": "xtermux.newTab", "args": { "profile": "bash" }, "when": "activeWebviewPanelId == 'xtermux'" },
  { "key": "ctrl+alt+g", "command": "xtermux.runAction", "args": { "id": "Git status" }, "when": "activeWebviewPanelId == 'xtermux'" },
  { "key": "ctrl+alt+l", "command": "xtermux.sendInput", "args": { "text": "ls -la\r" }, "when": "activeWebviewPanelId == 'xtermux'" }
]
```

Xtermux reads your `keybindings.json` so the terminal lets bound keys through to VS Code (and keeps removed defaults for the shell). It reads the **default profile's** file: keys bound only in another VS Code profile are consumed by the terminal.

## Keys left to VS Code

These keys always reach VS Code instead of the shell:

| Keys | With `terminal.integrated.sendKeybindingsToShell` |
| --- | --- |
| <kbd>F1</kbd>, <kbd>Mod+Shift+P</kbd> | kept |
| <kbd>Mod+P</kbd>, <kbd>Ctrl+`</kbd>, <kbd>Mod+,</kbd> | sent to the shell |

Every other key that is not bound to a `xtermux.*` command goes to the shell.
