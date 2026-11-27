# Escape sequences

Besides what xterm.js supports (VT100 to xterm, 256 / true colors, mouse modes, bracketed paste, alternate screen, synchronized output…), Xtermux handles:

## Shell integration

| Sequence | Meaning |
| --- | --- |
| `OSC 633 ; A` / `B` / `C` / `D [; exit]` | prompt start, command start, command executed, command finished (VS Code) |
| `OSC 633 ; E ; <command> ; <nonce>` | command line (trusted only with the nonce Xtermux gives the shell) |
| `OSC 633 ; P ; Cwd=<path>` | current directory |
| `OSC 133 ; A` / `B` / `C` / `D [; exit]` | FinalTerm prompt marks |
| `OSC 7 ; file://<host><path>` | current directory (a foreign host marks a remote directory, used by SSH profiles) |
| `OSC 9 ; 9 ; <path>` | current directory (ConEmu / Windows Terminal) |

VS Code's shell integration scripts emit OSC 633 for bash, zsh, fish and PowerShell; they are injected automatically when `terminal.integrated.shellIntegration.enabled` is on.

## Notifications and progress

| Sequence | Meaning |
| --- | --- |
| `OSC 9 ; <message>` | desktop notification (iTerm2 / Windows Terminal) |
| `OSC 777 ; notify ; <title> ; <body>` | desktop notification (urxvt / Ghostty) |
| `OSC 9 ; 4 ; <state> ; <percent>` | progress: `0` none, `1` normal, `2` error, `3` indeterminate, `4` paused |
| `BEL` | bell |

## Clipboard and images

| Sequence | Meaning |
| --- | --- |
| `OSC 52 ; c ; <base64>` | write to the clipboard (reading is not allowed) |
| Sixel (`DCS … q`) | inline images |
| `OSC 1337 ; File=…` | iTerm2 inline images |
