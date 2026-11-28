# Changelog

All notable changes to this project are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [0.1.1] - 2026-11-28

### Changed

- Packaging: `npm run deliver` (used by `script/build.sh`) rewrites README links to GitHub (`main`); homepage points to the README.

## [0.1.0] - 2026-11-28

### Added

- Terminal manager in webview panels (auxiliary windows or editor tabs), rendered with xterm.js; shells spawned with the `node-pty` bundled with VS Code.
- Windows: any number of Xtermux windows; tabs move between them with their running processes and scrollback.
- Tabs: horizontal or vertical, drag & drop, rename, color, icon, duplicate, restore closed tabs, MRU switcher, search across windows, progress ring, bell marks.
- Panes: split, zoom, resize, swap, title bars, drag & drop (title bar or <kbd>Alt</kbd>+drag), read-only, broadcast input.
- Sessions: windows, layouts and scrollback restored on reopen; named and recent sessions; programs revived (e.g. `claude --continue`).
- Shell integration (bash, zsh, fish, pwsh) via VS Code's scripts: command decorations, copy command output, command navigation, recent commands and directories, notification when a long command finishes unseen.
- Text: mark mode (keyboard and block selection), copy as HTML / ANSI / single line, paste filters, selection highlight, find.
- Links: <kbd>Ctrl</kbd>+click URLs, `path:line:col` file links (tsc, gcc, Python, .NET, Node.js stack traces) and folders.
- Progress and notifications: OSC 9;4 progress on tabs, panes and status bar; OSC 9 / 777 notifications.
- Terminal apps: <kbd>Shift+Enter</kbd> new lines and image paste for TUIs, kitty keyboard protocol basics, Sixel and iTerm images.
- Profiles: `terminal.integrated.profiles`, plus generated profiles for `~/.ssh/config` hosts and WSL distributions.
- Customization: every action is a `xtermux.*` command; custom actions, toolbar buttons, VS Code key bindings and chords; colors follow the VS Code theme with `xtermux.colorCustomizations` overrides.
- Copy Last Command / Output / Command and Output commands; command copy entries in the pane context menu; copied lines flash briefly.
- `xtermux.ctrlCopyPaste` setting (<kbd>Ctrl+C</kbd> / <kbd>Ctrl+V</kbd> on Linux and Windows) and `xtermux.wordSeparators`.
- `xtermux.colorCustomizations` schema listing every overridable theme color.
- Window progress mirrored in VS Code's status bar; indeterminate pane progress runs around the pane border.
- Selection highlight marks in the overview ruler.
- Extension icon and light/dark panel icons; published as `mblet.xtermux`.
- User guide, recipes, reference docs, screenshots and demo in `docs/`.

### Fixed

- Arrow keys from remote sessions (Citrix) sending numpad or empty key codes.
- Tab progress spinner restarting on tab bar re-render.
- Nerd Font / powerline icons included in links, and link ranges shifted by wide or astral characters.
- Bottom pane border clipped with fractional scaling or a maximized window.
- Middle-click closing a tab or pane pasting into the terminal under the cursor.
- zsh repeated command-executed marks breaking command output ranges.
- Tab bell / attention marks not cleared on the tab bar when the pane gets input or focus.

[Unreleased]: https://github.com/MickaelBlet/xtermux/compare/v0.1.1...HEAD
[0.1.1]: https://github.com/MickaelBlet/xtermux/compare/v0.1.0...v0.1.1
[0.1.0]: https://github.com/MickaelBlet/xtermux/releases/tag/v0.1.0
