# Panes

A tab holds a tree of panes split horizontally or vertically.

![Four panes with title bars](../images/panes.png)

## Split

| Action | Keys |
| --- | --- |
| Split right / down (same profile and directory) | <kbd>Ctrl+Shift+E</kbd> / <kbd>Ctrl+Shift+O</kbd> |
| Duplicate pane along its longer side | <kbd>Ctrl+Shift+5</kbd> (<kbd>Cmd+\\</kbd>) |
| Close pane (kills its process) | <kbd>Ctrl+Shift+W</kbd> |
| Close other panes | `Xtermux: Close Other Panes` |

A new pane starts in the directory of the focused pane when shell integration reports it. Duplicating an SSH or WSL pane reconnects in its remote directory (see [Profiles](06-profiles.md)).

## Focus, resize, swap

| Action | Keys |
| --- | --- |
| Focus the neighbor pane | <kbd>Alt+←/→/↑/↓</kbd> |
| Focus next / previous / most recently used pane | `Xtermux: Focus Next Pane`, `Focus Previous Pane`, `Focus Most Recently Used Pane` |
| Resize | <kbd>Alt+Shift+←/→/↑/↓</kbd>, or drag the splitter |
| Swap with the neighbor | `Xtermux: Swap Pane Left / Right / Up / Down` |
| Zoom (maximize inside the tab) | <kbd>Ctrl+Shift+X</kbd>, or the zoom button of the title bar |
| Toggle the orientation of the parent split | `Xtermux: Toggle Split Orientation` |

Unfocused panes are dimmed (`xtermux.unfocusedPaneOpacity`, `1` disables it).

## Move panes

- `Xtermux: Move Pane to New Tab` / `Move Pane to Tab…`.
- **Drag & drop**: drag a pane by its title bar, or hold <kbd>Alt</kbd> and drag inside the terminal. Drop on a pane edge to dock there, in its center to swap, on a tab header to move into that tab, on the empty tab strip to make a new tab. <kbd>Esc</kbd> cancels.

![Alt+drag a pane onto the bottom half of another pane](../images/pane-drag.png)

A plain <kbd>Alt</kbd>+click (without dragging) still reaches the terminal (`terminal.integrated.altClickMovesCursor`).

## Title bar

`xtermux.paneTitleBar`:

| Value | Title bar shown |
| --- | --- |
| `never` (default) | never |
| `multiple` | when the tab has several panes (and is not zoomed) |
| `always` | always |

`Xtermux: Toggle Pane Title Bar` overrides the setting for one pane. The title bar shows the pane title (double-click to rename, or `Xtermux: Rename Pane…`), a zoom and a close button, and is a drag handle.

## Read-only

`Xtermux: Toggle Read-Only` blocks keyboard input and paste in the pane (typing flashes the pane). Terminal reports requested by programs (cursor position, colors…) are still answered.

## Broadcast input

`Xtermux: Toggle Broadcast Input to All Panes of the Tab` sends keystrokes and pastes of the focused pane to every pane of the tab. Broadcast panes get a dashed border.

![Broadcast input to three SSH panes](../images/broadcast.png)

Next: [Windows and sessions](05-windows-and-sessions.md).
