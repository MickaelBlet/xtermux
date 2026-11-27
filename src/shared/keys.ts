// Key helpers shared by the host (effective keybindings) and the webview (key routing).

const MOD_ORDER = ['ctrl', 'shift', 'alt', 'meta'];
const MAC_ORDER = ['ctrl', 'alt', 'shift', 'meta'];
const rank = (t: string) => (MAC_ORDER.includes(t) ? MAC_ORDER.indexOf(t) : MAC_ORDER.length);
const MOD_ALIASES: Record<string, string> = { ctrl: 'ctrl', shift: 'shift', alt: 'alt', option: 'alt', cmd: 'meta', meta: 'meta', win: 'meta', super: 'meta' };
const KEY_ALIASES: Record<string, string> = {
  arrowleft: 'left',
  arrowright: 'right',
  arrowup: 'up',
  arrowdown: 'down',
  esc: 'escape',
  return: 'enter',
  ' ': 'space',
  oem_1: ';',
  oem_plus: '=',
  oem_comma: ',',
  oem_minus: '-',
  oem_period: '.',
  oem_2: '/',
  oem_3: '`',
  oem_4: '[',
  oem_5: '\\',
  oem_6: ']',
  oem_7: "'",
};

/** Normalizes one chord part (`Ctrl+Shift+E` → `ctrl+shift+e`, `cmd` → `meta`). */
export function normalizeChord(part: string): string {
  const tokens = part.trim().toLowerCase().split('+');
  // `ctrl++` style: a trailing empty token means the key is '+'.
  let key = tokens.pop() ?? '';
  if (key === '' && tokens[tokens.length - 1] === '') {
    tokens.pop();
    key = '+';
  }
  const mods = new Set(tokens.map((t) => MOD_ALIASES[t]).filter(Boolean));
  key = KEY_ALIASES[key] ?? key;
  return [...MOD_ORDER.filter((m) => mods.has(m)), key].join('+');
}

/** Normalizes a full keybinding (chords separated by spaces). */
export function normalizeKeybinding(key: string): string[] {
  return key
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map(normalizeChord);
}

const CODE_KEYS: Record<string, string> = {
  Backquote: '`',
  Minus: '-',
  Equal: '=',
  BracketLeft: '[',
  BracketRight: ']',
  Backslash: '\\',
  IntlBackslash: '\\',
  Semicolon: ';',
  Quote: "'",
  Comma: ',',
  Period: '.',
  Slash: '/',
  Space: 'space',
  Enter: 'enter',
  NumpadEnter: 'enter',
  Escape: 'escape',
  Tab: 'tab',
  Backspace: 'backspace',
  Delete: 'delete',
  Insert: 'insert',
  Home: 'home',
  End: 'end',
  PageUp: 'pageup',
  PageDown: 'pagedown',
  ArrowLeft: 'left',
  ArrowRight: 'right',
  ArrowUp: 'up',
  ArrowDown: 'down',
  NumpadAdd: 'numpad_add',
  NumpadSubtract: 'numpad_subtract',
  NumpadMultiply: 'numpad_multiply',
  NumpadDivide: 'numpad_divide',
  NumpadDecimal: 'numpad_decimal',
};

export interface KeyLike {
  ctrlKey: boolean;
  shiftKey: boolean;
  altKey: boolean;
  metaKey: boolean;
  key: string;
  code: string;
  keyCode?: number;
}

/**
 * Navigation keys identified by `key`, which does not depend on the layout. Remote sessions
 * (Citrix, VNC, RDP...) often lose the "extended key" flag of the scan code, so the dedicated
 * arrows arrive with the numpad `code` (ArrowDown → `Numpad2`) or with an empty `code`.
 */
const NAV_KEYS: Record<string, string> = {
  ArrowLeft: 'left',
  ArrowRight: 'right',
  ArrowUp: 'up',
  ArrowDown: 'down',
  Home: 'home',
  End: 'end',
  PageUp: 'pageup',
  PageDown: 'pagedown',
  Insert: 'insert',
  Delete: 'delete',
};

/** Legacy `keyCode` fallback when neither `code` nor `key` identify the key. */
const KEYCODE_KEYS: Record<number, string> = {
  33: 'pageup',
  34: 'pagedown',
  35: 'end',
  36: 'home',
  37: 'left',
  38: 'up',
  39: 'right',
  40: 'down',
  45: 'insert',
  46: 'delete',
};

/** True for a bare modifier press. */
export function isModifierOnly(e: KeyLike): boolean {
  return ['Control', 'Shift', 'Alt', 'Meta', 'AltGraph', 'OS'].includes(e.key);
}

/** Keyboard event → normalized chord, using the physical key like VS Code's US layout dispatch. */
export function eventToChord(e: KeyLike): string {
  let k: string;
  const c = e.code;
  if (NAV_KEYS[e.key]) {
    k = NAV_KEYS[e.key];
  } else if ((!c || c === 'Unidentified') && (!e.key || e.key === 'Unidentified') && e.keyCode && KEYCODE_KEYS[e.keyCode]) {
    k = KEYCODE_KEYS[e.keyCode];
  } else if (/^Key[A-Z]$/.test(c)) {
    k = c.slice(3).toLowerCase();
  } else if (/^Digit[0-9]$/.test(c)) {
    k = c.slice(5);
  } else if (/^Numpad[0-9]$/.test(c)) {
    k = `numpad${c.slice(6)}`;
  } else if (/^F[0-9]{1,2}$/.test(c)) {
    k = c.toLowerCase();
  } else if (CODE_KEYS[c]) {
    k = CODE_KEYS[c];
  } else {
    k = KEY_ALIASES[e.key.toLowerCase()] ?? e.key.toLowerCase();
  }
  const mods: string[] = [];
  if (e.ctrlKey) mods.push('ctrl');
  if (e.shiftKey) mods.push('shift');
  if (e.altKey) mods.push('alt');
  if (e.metaKey) mods.push('meta');
  return [...mods, k].join('+');
}

/** Human label for a normalized chord sequence (`ctrl+shift+e` → `Ctrl+Shift+E`, ⌘ glyphs on macOS). */
export function keyLabel(chords: string[], mac: boolean): string {
  return chords
    .map((ch) =>
      ch
        .split('+')
        // macOS glyph order: ⌃⌥⇧⌘.
        .sort((x, y) => (mac ? rank(x) - rank(y) : 0))
        .map((t) => {
          if (mac) {
            const glyph: Record<string, string> = { ctrl: '⌃', shift: '⇧', alt: '⌥', meta: '⌘' };
            if (glyph[t]) return glyph[t];
          }
          const names: Record<string, string> = { ctrl: 'Ctrl', shift: 'Shift', alt: 'Alt', meta: mac ? 'Cmd' : 'Meta', pageup: 'PageUp', pagedown: 'PageDown', left: '←', right: '→', up: '↑', down: '↓', escape: 'Esc' };
          return names[t] ?? (t.length === 1 ? t.toUpperCase() : t[0].toUpperCase() + t.slice(1));
        })
        .join(mac ? '' : '+'),
    )
    .join(' ');
}

/** Strips `//` and `/* *\/` comments and trailing commas (JSONC as used by keybindings.json). */
export function stripJsonc(text: string): string {
  let out = '';
  let i = 0;
  let inString = false;
  while (i < text.length) {
    const ch = text[i];
    if (inString) {
      out += ch;
      if (ch === '\\') {
        out += text[i + 1] ?? '';
        i += 2;
        continue;
      }
      if (ch === '"') {
        inString = false;
      }
      i++;
      continue;
    }
    if (ch === '"') {
      inString = true;
      out += ch;
      i++;
    } else if (ch === '/' && text[i + 1] === '/') {
      while (i < text.length && text[i] !== '\n') i++;
    } else if (ch === '/' && text[i + 1] === '*') {
      i += 2;
      while (i < text.length && !(text[i] === '*' && text[i + 1] === '/')) i++;
      i += 2;
    } else {
      out += ch;
      i++;
    }
  }
  return out.replace(/,(\s*[\]}])/g, '$1');
}

export interface UserKeybinding {
  key: string;
  command: string;
  args?: unknown;
}

export function parseKeybindingsJson(text: string): UserKeybinding[] {
  try {
    const v = JSON.parse(stripJsonc(text));
    return Array.isArray(v) ? v.filter((x) => x && typeof x.key === 'string' && typeof x.command === 'string') : [];
  } catch {
    return [];
  }
}

export interface Binding {
  command: string;
  chords: string[];
}

/**
 * Applies user keybindings over the defaults for commands with `prefix`:
 * `-cmd` removes a default (for one key, or all keys when `key` is empty), `cmd` adds one.
 */
export function effectiveBindings(defaults: Binding[], user: UserKeybinding[], prefix: string): Binding[] {
  let out = [...defaults];
  const same = (x: string[], y: string[]) => x.join(' ') === y.join(' ');
  for (const u of user) {
    const removal = u.command.startsWith('-');
    const cmd = removal ? u.command.slice(1) : u.command;
    if (!cmd.startsWith(prefix)) {
      continue;
    }
    const chords = normalizeKeybinding(u.key);
    if (removal) {
      out = out.filter((b) => !(b.command === cmd && (chords.length === 0 || same(b.chords, chords))));
    } else if (chords.length) {
      out.push({ command: cmd, chords });
    }
  }
  return out;
}
