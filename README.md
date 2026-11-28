# Xtermux

[![VS Code Marketplace](https://img.shields.io/visual-studio-marketplace/v/mblet.xtermux?label=VS%20Code%20Marketplace)](https://marketplace.visualstudio.com/items?itemName=mblet.xtermux)
[![Installs](https://img.shields.io/visual-studio-marketplace/i/mblet.xtermux)](https://marketplace.visualstudio.com/items?itemName=mblet.xtermux)

VS Code-like terminal manager in separate windows: tabs (horizontal or vertical), split panes, shell integration, links, find, mark mode and session restore — rendered with xterm.js. Shells are spawned with the `node-pty` bundled with VS Code (no native module shipped) and VS Code's own shell integration scripts are injected (bash, zsh, fish, pwsh). Requires VS Code ≥ 1.85.

![Xtermux: commands with decorations, splitting panes, zooming a pane, a bell mark and a progress ring in the tab bar](docs/images/demo.gif)

## Highlights

- **Windows**: as many Xtermux windows as you want (auxiliary windows or editor tabs); tabs move between them with their running processes and scrollback.
- **Tabs**: drag & drop, rename, color, icon, duplicate, restore closed tabs, MRU switcher, search across windows, progress ring, bell marks, vertical tabs.
- **Panes**: split, zoom, resize, swap, title bars, drag & drop (title bar or <kbd>Alt</kbd>+drag), read-only, broadcast input.
- **Sessions**: windows, layouts and scrollback restored when VS Code reopens; named and recent sessions; programs revived (`claude --continue`).
- **Shell integration**: command decorations, copy a command's output, command navigation, recent commands and directories, notification when a long command finishes unseen.
- **Text**: mark mode (keyboard and block selection), copy as HTML / ANSI / single line, paste filters, selection highlight, find.
- **Links**: <kbd>Ctrl</kbd>+click on URLs, `path:line:col` file links (tsc, gcc, Python, .NET, Node.js stack traces) and folders.
- **Progress and notifications**: OSC 9;4 progress on tabs, panes and the status bar; OSC 9 / 777 notifications.
- **Terminal apps**: <kbd>Shift+Enter</kbd> new lines and image paste for Claude Code and other TUIs, kitty keyboard protocol basics, Sixel and iTerm images.
- **Profiles**: `terminal.integrated.profiles`, plus generated profiles for `~/.ssh/config` hosts and WSL distributions.
- **Customizable**: every action is a `xtermux.*` command; custom actions, toolbar buttons, VS Code key bindings and chords; colors follow the VS Code theme, with Xtermux-only overrides.

## Quick start

1. Install from the [VS Code Marketplace](https://marketplace.visualstudio.com/items?itemName=mblet.xtermux) (Extensions view: search `Xtermux`, or `code --install-extension mblet.xtermux`). From a local build: `code --install-extension xtermux-<version>.vsix`.
2. Open: Xtermux icon in the activity bar, or `Xtermux: Open in New Window` / `Open in Editor` from the Command Palette.
3. Use it:

| Keys | Action |
| --- | --- |
| <kbd>Ctrl+Shift+T</kbd> | New tab |
| <kbd>Ctrl+Shift+E</kbd> / <kbd>Ctrl+Shift+O</kbd> | Split right / down |
| <kbd>Alt+←/→/↑/↓</kbd> | Focus neighbor pane |
| <kbd>Ctrl+Shift+X</kbd> | Zoom pane |
| <kbd>Ctrl+Shift+W</kbd> | Close pane |
| <kbd>Ctrl+Tab</kbd> | Most recently used tab |
| <kbd>Ctrl+F</kbd> (<kbd>Cmd+F</kbd>) | Find |
| <kbd>Ctrl+Shift+M</kbd> (<kbd>Cmd+Shift+M</kbd>) | Mark mode |

Default keys only apply while a Xtermux window is focused. All keys: [Key bindings](docs/reference/keybindings.md).

Custom actions and toolbar:

```jsonc
// settings.json
"xtermux.actions": [
  { "id": "git-status", "name": "Git status", "icon": "git-commit", "text": "git status\r" },
  { "id": "dev", "name": "Dev layout", "icon": "layout-sidebar-right", "actions": ["splitRight", { "text": "npm run watch\r" }, "focusLeft"] }
],
"xtermux.toolbar": ["dev", "git-status", "separator", "toggleZoom", "splitDown", "splitRight", "openSession"]
```

More in the [recipes](docs/user-guide/14-recipes.md): tmux-like keys, SSH fleet with broadcast input, safe production shell, Claude Code tips.

## Documentation

- [User guide](docs/README.md#user-guide): [getting started](docs/user-guide/02-getting-started.md), [tabs](docs/user-guide/03-tabs.md), [panes](docs/user-guide/04-panes.md), [windows and sessions](docs/user-guide/05-windows-and-sessions.md), [profiles](docs/user-guide/06-profiles.md), [shell integration](docs/user-guide/07-shell-integration.md), [text and clipboard](docs/user-guide/08-text-and-clipboard.md), [links](docs/user-guide/09-links.md), [find](docs/user-guide/10-find-and-navigation.md), [custom actions and toolbar](docs/user-guide/11-custom-actions-and-toolbar.md), [notifications and progress](docs/user-guide/12-notifications.md), [appearance](docs/user-guide/13-appearance.md), [recipes](docs/user-guide/14-recipes.md), [troubleshooting](docs/user-guide/15-troubleshooting.md)
- Reference: [commands](docs/reference/commands.md), [key bindings](docs/reference/keybindings.md), [settings](docs/reference/settings.md), [terminal.integrated settings](docs/reference/terminal-integrated.md), [escape sequences](docs/reference/escape-sequences.md)
- [Screenshots](docs/README.md#screenshots)

## Development

- `npm run compile` — host (`tsc`) + check generated contributes and reference docs + webview bundle (`esbuild`, `src/webview` → `media/webview.js`).
- `npm run gen` — regenerates `package.json` commands / keybindings and `docs/reference/commands.md` / `settings.md` from `src/shared/actions.ts` (the action catalog) and `package.json`.
- `npm test` — unit tests (links, OSC, templates, keys, keybindings.json, snapshots, paste filters, SSH config, action catalog).
- `npm run screenshots [-- <name>…]` — renders `docs/images/*.png` (and the `demo.gif` animation, needs `ffmpeg`) from the real webview bundle with a fake extension host and the Dark Modern or Light Modern theme (`script/screenshots/`: one scenario per image in `scenarios.mjs`, scripted shell output in `mock.js`; Playwright + Chromium: `npx playwright install chromium` if missing; fonts from `XTERMUX_SHOT_FONTS`, else Cascadia Mono / Segoe UI from the Windows fonts folder, else DejaVu).
- `./script/build.sh` — builds the `.vsix`.

## Disclaimer

This repository was largely vibe-coded (written with AI assistance). Expect bugs; please [report them](https://github.com/MickaelBlet/xtermux/issues).
