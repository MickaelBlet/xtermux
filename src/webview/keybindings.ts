import { eventToChord, isModifierOnly, keyLabel, normalizeKeybinding } from '../shared/keys';
import type { Layout } from './layout';
import { config, isMac } from './vscode';

type Action = (l: Layout) => void;

interface LocalBinding {
  /** VS Code syntax; `mod` = cmd on macOS, ctrl elsewhere. */
  key: string;
  when?: 'mac' | 'notMac' | 'ctrlCopyPaste';
  needsSelection?: boolean;
  run: Action;
}

const send = (data: string): Action => (l) => l.focused && l.input(l.focused, data);
const si = (fn: (p: NonNullable<Layout['focused']>) => void): Action => (l) => l.focused && fn(l.focused);

/**
 * Keys handled inside the webview (not VS Code commands): clipboard and line-editing keys
 * that depend on the selection or platform conventions.
 */
const LOCAL: LocalBinding[] = [
  { key: 'ctrl+shift+c', when: 'notMac', run: si((p) => p.copy()) },
  { key: 'ctrl+shift+v', when: 'notMac', run: si((p) => p.requestPaste()) },
  { key: 'shift+insert', when: 'notMac', run: si((p) => p.requestPaste()) },
  { key: 'ctrl+insert', when: 'notMac', run: si((p) => p.copy()) },
  { key: 'ctrl+c', when: 'ctrlCopyPaste', needsSelection: true, run: si((p) => (p.copy(), p.term.clearSelection())) },
  { key: 'ctrl+v', when: 'ctrlCopyPaste', run: si((p) => p.requestPaste()) },
  { key: 'cmd+c', when: 'mac', run: si((p) => p.copy()) },
  { key: 'cmd+v', when: 'mac', run: si((p) => p.requestPaste()) },
  { key: 'ctrl+shift+a', when: 'notMac', run: si((p) => p.term.selectAll()) },
  { key: 'cmd+a', when: 'mac', run: si((p) => p.term.selectAll()) },
  { key: 'escape', needsSelection: true, run: si((p) => p.term.clearSelection()) },
  // Word deletion like VS Code.
  { key: 'ctrl+backspace', when: 'notMac', run: send('\x17') },
  { key: 'ctrl+delete', when: 'notMac', run: send('\x1bd') },
  { key: 'alt+backspace', when: 'mac', run: send('\x17') },
  { key: 'cmd+backspace', when: 'mac', run: send('\x15') },
  { key: 'alt+delete', when: 'mac', run: send('\x1bd') },
  { key: 'cmd+left', when: 'mac', run: send('\x01') },
  { key: 'cmd+right', when: 'mac', run: send('\x05') },
];

/** Keys left to VS Code (command palette, quick open...), as `commandsToSkipShell` does. */
const PASSTHROUGH = ['f1', 'mod+shift+p', 'mod+p', 'ctrl+`', 'mod+,'];
/** Passthrough kept even with `sendKeybindingsToShell`. */
const PASSTHROUGH_MIN = ['f1', 'mod+shift+p'];

const norm = (k: string) => normalizeKeybinding(k.replace(/\bmod\b/g, isMac() ? 'cmd' : 'ctrl'))[0];

function platformOk(b: LocalBinding): boolean {
  switch (b.when) {
    case 'mac':
      return isMac();
    case 'notMac':
      return !isMac();
    case 'ctrlCopyPaste':
      return !isMac() && config.ctrlCopyPaste;
    default:
      return true;
  }
}

/** Shortcut label of a `xtermux.<id>` command, for menus and tooltips. */
export function keyFor(id: string): string | undefined {
  const b = config.bindings.find((x) => x.command === `xtermux.${id}`);
  return b ? keyLabel(b.chords, isMac()) : undefined;
}

let chordPending = false;
let decided: { e: KeyboardEvent; pass: boolean } | undefined;
/** Whether the last keydown went to VS Code: its keypress must not reach the shell either. */
let lastKeydownPassed = false;

/** True when the key belongs to a VS Code command (Xtermux binding or passthrough). */
function computePass(e: KeyboardEvent, update: boolean): boolean {
  if (isModifierOnly(e)) {
    return false;
  }
  if (chordPending) {
    if (update) {
      chordPending = false;
    }
    return true;
  }
  const k = eventToChord(e);
  for (const b of config.bindings) {
    if (b.chords[0] === k) {
      if (update && b.chords.length > 1) {
        chordPending = true;
      }
      return true;
    }
  }
  const list = config.sendKeybindingsToShell ? PASSTHROUGH_MIN : PASSTHROUGH;
  if (list.some((p) => norm(p) === k)) {
    return true;
  }
  // Remaining Cmd shortcuts on macOS belong to VS Code.
  return isMac() && e.metaKey && !LOCAL.some((b) => platformOk(b) && norm(b.key) === k);
}

/** xterm custom key handler: false lets the event bubble to VS Code untouched. */
export function isPassthrough(e: KeyboardEvent): boolean {
  if (decided?.e === e) {
    return decided.pass;
  }
  if (e.type === 'keypress') {
    return lastKeydownPassed;
  }
  return e.type === 'keydown' ? computePass(e, false) : false;
}

function findLocal(e: KeyboardEvent, hasSelection: boolean): LocalBinding | undefined {
  const k = eventToChord(e);
  return LOCAL.find((b) => platformOk(b) && norm(b.key) === k && (!b.needsSelection || hasSelection));
}

/** Overlays (mark mode, tab switcher) that take keys before anything else. */
export interface KeyInterceptor {
  onKeyDown(e: KeyboardEvent, boundToCommand: boolean): boolean;
}

/** Installs the capture-phase handler (runs before xterm and VS Code forwarding). */
export function installKeybindings(layout: Layout, interceptors: KeyInterceptor[]): void {
  window.addEventListener(
    'keydown',
    (e) => {
      const active = document.activeElement as HTMLElement | null;
      if (active?.isContentEditable || active?.tagName === 'INPUT') {
        return;
      }
      if (document.querySelector('.context-menu')) {
        return;
      }
      const pass = computePass(e, true);
      decided = { e, pass };
      lastKeydownPassed = pass;
      for (const i of interceptors) {
        if (i.onKeyDown(e, pass)) {
          e.preventDefault();
          e.stopImmediatePropagation();
          return;
        }
      }
      if (pass) {
        // xterm ignores it (custom key handler) and it bubbles to VS Code's keybinding dispatch.
        return;
      }
      const b = findLocal(e, !!layout.focused?.term.hasSelection());
      if (b) {
        e.preventDefault();
        e.stopImmediatePropagation();
        b.run(layout);
      }
    },
    true,
  );
  window.addEventListener('blur', () => {
    chordPending = false;
  });
}
