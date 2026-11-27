# Notifications and progress

## Desktop notifications

Programs can request a notification with OSC 9 or OSC 777:

```sh
printf '\e]9;Build finished\a'
printf '\e]777;notify;Deploy;Production is up\a'
```

`xtermux.notifications`:

| Value | Shows notifications |
| --- | --- |
| `off` | never |
| `unfocused` (default) | when the pane is not visible or the window is not focused |
| `always` | always |

Notifications appear as VS Code notifications with a **Show** button that focuses the pane.

## Finished commands

With shell integration, a command that ran at least `xtermux.notifyCommandFinished` seconds (default `10`, `0` disables) and finishes while its pane is not visible marks its tab and sends a notification (following `xtermux.notifications`).

## Bell

- `terminal.integrated.enableBell`: plays the bell sound.
- `terminal.integrated.enableVisualBell`: flashes the pane.
- A bell in a background tab adds a bell icon to the tab; the pane border blinks (disabled by `xtermux.reduceMotion`).

## Progress

OSC 9;4 progress (used by `winget`, `dotnet`, some build tools, or your own scripts) draws a ring around the tab icon and a line at the top of the pane:

```sh
printf '\e]9;4;1;40\a'   # 40 %
printf '\e]9;4;2;40\a'   # error
printf '\e]9;4;3\a'      # indeterminate
printf '\e]9;4;4;40\a'   # paused
printf '\e]9;4;0\a'      # done
```

Next: [Appearance](13-appearance.md).
