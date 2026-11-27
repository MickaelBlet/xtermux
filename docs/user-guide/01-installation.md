# Installation

## Requirements

- VS Code **1.85** or later (desktop). Xtermux does not ship a native module: shells are spawned with the `node-pty` that comes with VS Code.
- Linux, macOS or Windows. On Windows, generated WSL profiles need `wsl.exe`; generated SSH profiles need an OpenSSH client (`ssh` / `ssh.exe`).

## Install the `.vsix`

From the command line:

```sh
code --install-extension xtermux-0.3.0.vsix
```

Or in VS Code: **Extensions** view → `…` menu → **Install from VSIX…** and pick the file.

To build the package yourself, see [Development](../../README.md#development).

## Remote windows (SSH, WSL, Dev Containers)

Xtermux runs where its extension host runs. In a remote window (Remote - SSH, WSL, Dev Containers), install it in the remote, as for any workspace extension: shells, profiles, `~/.ssh/config` and file links are then those of the remote machine.

## Uninstall

Extensions view → Xtermux → **Uninstall**.

Next: [Getting started](02-getting-started.md).
