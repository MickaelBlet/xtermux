# Installation

## Requirements

- VS Code **1.85** or later (desktop). Xtermux does not ship a native module: shells are spawned with the `node-pty` that comes with VS Code.
- Linux, macOS or Windows. On Windows, generated WSL profiles need `wsl.exe`; generated SSH profiles need an OpenSSH client (`ssh` / `ssh.exe`).

## Install the `.vsix`

From the command line:

```sh
code --install-extension xtermux-0.1.0.vsix
```

Or in VS Code: **Extensions** view → `…` menu → **Install from VSIX…** and pick the file.

## Build the package yourself

```sh
git clone https://github.com/MickaelBlet/xtermux.git
cd xtermux
./script/build.sh                      # npm ci if needed, compile, vsce package
code --install-extension xtermux-*.vsix
```

The other scripts (watch, tests, screenshots) are listed in [Development](../../README.md#development).

## Remote windows (SSH, WSL, Dev Containers)

Xtermux runs where its extension host runs. In a remote window (Remote - SSH, WSL, Dev Containers), install it in the remote, as for any workspace extension: shells, profiles, `~/.ssh/config` and file links are then those of the remote machine.

## Check that it works

1. Command Palette (`F1`) → `Xtermux: Open in Editor`: an editor tab opens with your default shell.
2. Run `ls`: a blue dot appears in the left gutter next to the command. That dot means shell integration is active (command decorations, splits in the same directory, recent commands). No dot: see [Troubleshooting](15-troubleshooting.md#faq).

## Uninstall

Extensions view → Xtermux → **Uninstall**.

Next: [Getting started](02-getting-started.md).
