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

Example: a shell function that reports how a long command ended.

```bash
# ~/.bashrc or ~/.zshrc: `notify make -j8`, `notify ./deploy.sh staging`
notify() {
  "$@"
  local status=$?
  if [ $status -eq 0 ]; then
    printf '\e]777;notify;%s;Succeeded\a' "$1"
  else
    printf '\e]777;notify;%s;Failed (exit %s)\a' "$1" "$status"
  fi
  return $status
}
```

## Finished commands

With shell integration, you do not even need that function: a command that ran at least `xtermux.notifyCommandFinished` seconds (default `10`, `0` disables) and finishes while its pane is not visible marks its tab with a blue (success) or red (failure) dot and sends a notification (following `xtermux.notifications`).

```jsonc
"xtermux.notifyCommandFinished": 30,   // only commands of 30 s or more
"xtermux.notifications": "always"      // also while you are looking at the pane
```

## Bell

- `terminal.integrated.enableBell`: plays the bell sound.
- `terminal.integrated.enableVisualBell`: flashes the pane.
- A bell in a background tab adds a bell icon to the tab; the pane border blinks (disabled by `xtermux.reduceMotion`).

```sh
sleep 60; printf '\a'   # ring when done, then look for the bell on the tab
```

## Progress

OSC 9;4 progress (used by `winget`, `dotnet`, some build tools, or your own scripts) is shown on the tab and on the pane:

![Progress: 64 % bar on the top left pane, indeterminate border on the bottom left pane, error ring on the "migrate" tab](../images/progress.png)

| Sequence | State | Tab | Pane |
| --- | --- | --- | --- |
| `printf '\e]9;4;1;40\a'` | normal, 40 % | blue ring, 40 % full | blue bar at the top, 40 % wide |
| `printf '\e]9;4;2;40\a'` | error | red ring | red bar |
| `printf '\e]9;4;3\a'` | indeterminate | spinning ring | a dash running around the pane border (both still with `xtermux.reduceMotion`) |
| `printf '\e]9;4;4;40\a'` | paused | yellow ring | yellow bar |
| `printf '\e]9;4;0\a'` | done | — | — |

The VS Code status bar also shows a spinner with the tab title and percentage while any tab reports progress (the most urgent one wins: error, paused, normal, indeterminate).

Example: report the progress of a loop in a script.

```bash
#!/usr/bin/env bash
files=(data/*.csv)
total=${#files[@]}
for i in "${!files[@]}"; do
  printf '\e]9;4;1;%d\a' $(( i * 100 / total ))
  if ! ./import.sh "${files[$i]}"; then
    printf '\e]9;4;2;%d\a' $(( i * 100 / total ))   # red until the next progress report
    exit 1
  fi
done
printf '\e]9;4;0\a'                                   # done: remove the progress
```

A program that exits without clearing its progress leaves the ring: run `printf '\e]9;4;0\a'` to remove it.

Next: [Appearance](13-appearance.md).
