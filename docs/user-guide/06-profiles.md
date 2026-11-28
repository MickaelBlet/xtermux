# Profiles

![Profile menu](../images/profile-menu.png)

## VS Code profiles

Xtermux uses VS Code's terminal profiles for the current platform:

- `terminal.integrated.profiles.linux` / `.osx` / `.windows` (path, args, env, icon, color, overrideName…)
- `terminal.integrated.defaultProfile.*`: the profile of `+` and <kbd>Ctrl+Shift+T</kbd>
- `terminal.integrated.env.*`, `terminal.integrated.cwd`

Detected shells (bash, zsh, fish, pwsh, cmd, Git Bash…) appear like in VS Code.

```jsonc
// settings.json
"terminal.integrated.profiles.linux": {
  "zsh": { "path": "zsh", "args": ["-l"] },
  "python": { "path": "python3", "icon": "snake", "color": "terminal.ansiYellow" },
  "prod-db": {
    "path": "ssh",
    "args": ["-t", "db.example.com", "psql"],
    "icon": "database",
    "color": "terminal.ansiRed"
  }
},
"terminal.integrated.defaultProfile.linux": "zsh"
```

The profile `icon` and `color` become the tab icon and color.

Open a tab with a given profile from `⌄` next to `+`, or `Xtermux: New Tab with Profile…`. In a key binding or custom action:

```jsonc
// keybindings.json
{ "key": "ctrl+alt+p", "command": "xtermux.newTab", "args": { "profile": "python" }, "when": "activeWebviewPanelId == 'xtermux'" }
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

With this `~/.ssh/config`, the profile menu lists `build-server` and `web-1` (not `*.internal`):

```text
Host build-server
  HostName 10.0.0.12
  User dev

Host web-1
  HostName web-1.example.com

Host *.internal
  User admin
```

### Remote directories

When the remote shell reports its directory (OSC 7, e.g. with VS Code shell integration or a prompt hook, see [Shell integration](07-shell-integration.md#remote-shells-and-other-shells)), **Split** and **Duplicate** on an SSH pane run `ssh -t <host>` and `cd` into that directory; on a WSL pane they use `wsl.exe -d <distro> --cd <dir>`.

Next: [Shell integration](07-shell-integration.md).
