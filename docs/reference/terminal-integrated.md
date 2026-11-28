# terminal.integrated settings

Xtermux honors these VS Code terminal settings. Changes apply live.

| Area | Settings |
| --- | --- |
| Profiles | `terminal.integrated.profiles.*`, `defaultProfile.*`, `env.*`, `cwd` |
| Font | `fontFamily`, `fontSize`, `fontWeight`, `fontWeightBold`, `lineHeight`, `letterSpacing` (overridable with `xtermux.fontFamily` / `xtermux.fontSize`) |
| Cursor | `cursorStyle`, `cursorStyleInactive`, `cursorBlinking`, `cursorWidth` |
| Buffer | `scrollback` |
| Colors | `minimumContrastRatio`, `drawBoldTextInBrightColors` |
| Scrolling | `mouseWheelScrollSensitivity`, `fastScrollSensitivity`, `smoothScrolling` |
| Mouse and selection | `copyOnSelection`, `altClickMovesCursor`, `wordSeparators` (overridable with `xtermux.wordSeparators`) |
| Keyboard | `macOptionIsMeta`, `sendKeybindingsToShell` |
| Rendering | `gpuAcceleration` |
| Bell | `enableBell`, `enableVisualBell` |
| Paste | `enableMultiLinePasteWarning` |
| Shell integration | `shellIntegration.enabled`, `shellIntegration.decorationsEnabled` |
| Tabs | `tabs.title`, `tabs.description` |

All names above are relative to `terminal.integrated.`.

## Not used

- `terminal.integrated.rightClickBehavior`: Xtermux has its own mouse behavior (see [Text and clipboard](../user-guide/08-text-and-clipboard.md#mouse-and-context-menus)).
- Terminal color settings: colors come from the theme (`workbench.colorCustomizations` applies), or from `xtermux.colorCustomizations` for Xtermux only.
- Settings of VS Code's terminal panel itself (`tabs.enabled`, `tabs.location`, split behavior, persistent sessions…): Xtermux has its own equivalents in [Settings](settings.md).
