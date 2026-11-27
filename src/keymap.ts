import * as fs from 'fs';
import * as path from 'path';
import * as vscode from 'vscode';
import { ACTIONS, defaultKeys } from './shared/actions';
import { type Binding, effectiveBindings, normalizeKeybinding, parseKeybindingsJson } from './shared/keys';

const PREFIX = 'xtermux.';
let file: string | undefined;
let cached: Binding[] | undefined;
const changed = new vscode.EventEmitter<void>();
export const onBindingsChanged = changed.event;

function defaults(): Binding[] {
  const mac = process.platform === 'darwin';
  return ACTIONS.flatMap((a) => defaultKeys(a, mac).map((k) => ({ command: PREFIX + a.id, chords: normalizeKeybinding(k) })));
}

/** Effective `xtermux.*` bindings: catalog defaults + the user's keybindings.json (best effort). */
export function getBindings(): Binding[] {
  if (!cached) {
    let user: ReturnType<typeof parseKeybindingsJson> = [];
    try {
      if (file) {
        user = parseKeybindingsJson(fs.readFileSync(file, 'utf8'));
      }
    } catch {
      // No user keybindings.
    }
    cached = effectiveBindings(defaults(), user, PREFIX);
  }
  return cached;
}

export function initKeymap(ctx: vscode.ExtensionContext): void {
  // <userData>/User/globalStorage/<extension id> → <userData>/User/keybindings.json
  file = path.join(ctx.globalStorageUri.fsPath, '..', '..', 'keybindings.json');
  const f = file;
  const listener = () => {
    cached = undefined;
    changed.fire();
  };
  fs.watchFile(f, { interval: 2000 }, listener);
  ctx.subscriptions.push({ dispose: () => fs.unwatchFile(f, listener) }, changed);
}
