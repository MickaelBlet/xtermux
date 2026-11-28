# AGENTS.md

This file provides guidance to AI coding agents working with code in this repository.

Xtermux: VS Code extension providing a terminal manager (tabs, splits, shell integration, links, find, mark mode, session restore) in webview panels, often moved to auxiliary windows. Rendered with xterm.js. Requires VS Code ≥ 1.85.

## Commands

- `npm run compile` — vendor CSS/fonts → `tsc -p .` (host) → `--check` that generated contributes/docs are up to date → typecheck webview (`tsc -p src/webview`) → esbuild bundle `src/webview/main.ts` → `media/webview.js`.
- `npm run watch` — host tsc watch + webview esbuild watch.
- `npm test` — compiles, then `node --test out/test/*.test.js`.
- Single test file: `npm run compile && node --test out/test/shared.test.js`; single test: add `--test-name-pattern "<name>"`.
- `npm run gen` — regenerates `package.json` `contributes.commands`/`keybindings` and `docs/reference/commands.md` / `settings.md`. Run after editing `src/shared/actions.ts` or settings in `package.json`, otherwise `compile` fails the `--check`.
- `npm run screenshots [-- <name>…]` — renders `docs/images/*.png` via Playwright with a fake host (`script/screenshots/`).
- `./script/build.sh` — builds the `.vsix`.

## Architecture

Three code zones with separate tsconfigs:

- `src/*.ts` — extension host (CommonJS, Node). `extension.ts` creates the `Manager` (`panel.ts`), which owns all `XtermuxPanel` webviews, PTYs, buffer replay for tab moves between windows, and session persistence. New windows = `createWebviewPanel` + `workbench.action.moveEditorToNewWindow`.
- `src/webview/*.ts` — browser code bundled by esbuild (ESM, DOM, `noEmit` typecheck). `main.ts` entry; `layout.ts` (largest file) holds tabs, split tree, drag & drop; `pane.ts` wraps one xterm.js `Terminal`; `vscode.ts` is the postMessage/request bridge.
- `src/shared/*.ts` — pure logic imported by both sides and by tests (no `vscode`, no DOM). Put testable logic here.

Key cross-cutting pieces:

- **Protocol**: `src/shared/protocol.ts` defines `FromWebview` / `ToWebview` message unions and the config objects pushed to the webview. Any new host↔webview interaction goes through it.
- **Action catalog**: `src/shared/actions.ts` is the single source of truth for every `xtermux.<id>` command (title, icon, default keys, `host` flag). `host: true` actions run in the extension host; others are forwarded to the focused webview (`Manager.sendAction` → `src/webview/actions.ts`). Custom actions (`xtermux.actions` setting) are step lists dispatched in `src/commands.ts`.
- **Keybindings**: webviews swallow keys, so `src/keymap.ts` reads catalog defaults + the user's `keybindings.json` and sends effective bindings to the webview, which matches chords itself (`src/webview/keybindings.ts`, plus local clipboard/line-edit keys there).
- **PTY**: `src/ptyHost.ts` loads the `node-pty` shipped inside VS Code (`vscode.env.appRoot`); no native module is bundled. `src/shellIntegration.ts` injects VS Code's own shell integration scripts; the webview parses OSC 633/7/9/777 (`src/shared/osc.ts`, `src/webview/shellIntegration.ts`).
- **Sessions/snapshots**: `src/shared/snapshot.ts` (layout + scrollback serialization) and `src/sessions.ts` (stored/named/recent sessions).
- **Config**: `src/config.ts` reads `xtermux.*` and honored `terminal.integrated.*` settings; colors come from the VS Code theme (`src/webview/theme.ts`) with `xtermux.colorCustomizations` overrides.

## Scope

Features are ported from a separate Tauri app. VS Code owns editor/theme concerns: use VS Code settings, commands and keybindings; don't add editor, color-scheme files, custom settings UI, or tray/quake features.

## Docs

User docs in `docs/` (user guide + reference). `docs/reference/commands.md` and `settings.md` are generated — edit the sources, then `npm run gen`. Update the relevant user-guide page when changing user-visible behavior.
