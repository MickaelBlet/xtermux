# Profiles

![Profile menu](../images/profile-menu.png)

## VS Code profiles

Xtermux uses VS Code's terminal profiles for the current platform:

- `terminal.integrated.profiles.linux` / `.osx` / `.windows` (path, args, env, icon, color, overrideName…)
- `terminal.integrated.defaultProfile.*`: the profile of `+` and <kbd>Ctrl+Shift+T</kbd>
- `terminal.integrated.env.*`, `terminal.integrated.cwd`

Detected shells (bash, zsh, fish, pwsh, cmd, Git Bash…) appear like in VS Code.

Open a tab with a given profile from `⌄` next to `+`, or `Xtermux: New Tab with Profile…`. In a key binding or custom action:

```jsonc
{ "key": "ctrl+alt+b", "command": "xtermux.newTab", "args": { "profile": "bash" }, "when": "activeWebviewPanelId == 'xtermux'" }
```

## Generated profiles

`xtermux.generatedProfiles` (both on by default) adds:

| Key | Profiles | Platform |
| --- | --- | --- |
| `ssh` | one per `Host` of `~/.ssh/config` (and its `Include` files), wildcards excluded | all |
| `wsl` | one per installed WSL distribution | Windows |

```jsonc
"xtermux.generatedProfiles": { "ssh": true, "wsl": false }
```

### Remote directories

When the remote shell reports its directory (OSC 7, e.g. with VS Code shell integration or a `PROMPT_COMMAND`), **Split** and **Duplicate** on an SSH pane run `ssh -t <host>` and `cd` into that directory; on a WSL pane they use `wsl.exe -d <distro> --cd <dir>`.

Next: [Shell integration](07-shell-integration.md).
