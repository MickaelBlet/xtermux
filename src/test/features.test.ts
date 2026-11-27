import { strict as assert } from 'assert';
import { test } from 'node:test';
import { ACTIONS, defaultKeys } from '../shared/actions';
import { describeSteps, parseCustomActions } from '../shared/customActions';
import { normalizeFontFamily, withSymbolFallbacks } from '../shared/format';
import { effectiveBindings, eventToChord, keyLabel, normalizeKeybinding, parseKeybindingsJson } from '../shared/keys';
import { parseOsc7Uri, parseOsc777, parseOsc9 } from '../shared/osc';
import { filterPaste } from '../shared/paste';
import { parseTab, parseWindowSnap, snapLeaves } from '../shared/snapshot';
import { parseSshConfig, shQuote } from '../shared/sshConfig';

const ev = (code: string, mods: Partial<Record<'ctrlKey' | 'shiftKey' | 'altKey' | 'metaKey', boolean>> = {}, key = '') => ({
  ctrlKey: false,
  shiftKey: false,
  altKey: false,
  metaKey: false,
  key,
  code,
  ...mods,
});

test('keybinding normalization', () => {
  assert.deepEqual(normalizeKeybinding('Shift+Ctrl+E'), ['ctrl+shift+e']);
  assert.deepEqual(normalizeKeybinding('cmd+\\'), ['meta+\\']);
  assert.deepEqual(normalizeKeybinding('ctrl+k z'), ['ctrl+k', 'z']);
  assert.deepEqual(normalizeKeybinding('alt+shift+left'), ['shift+alt+left']);
  assert.deepEqual(normalizeKeybinding('ctrl+oem_period'), ['ctrl+.']);
});

test('keyboard events map to the same chords', () => {
  assert.equal(eventToChord(ev('KeyE', { ctrlKey: true, shiftKey: true }, 'E')), normalizeKeybinding('ctrl+shift+e')[0]);
  assert.equal(eventToChord(ev('Digit5', { ctrlKey: true, shiftKey: true }, '%')), normalizeKeybinding('ctrl+shift+5')[0]);
  assert.equal(eventToChord(ev('ArrowLeft', { altKey: true, shiftKey: true }, 'ArrowLeft')), normalizeKeybinding('alt+shift+left')[0]);
  assert.equal(eventToChord(ev('Tab', { ctrlKey: true }, 'Tab')), 'ctrl+tab');
  assert.equal(eventToChord(ev('PageDown', { ctrlKey: true }, 'PageDown')), 'ctrl+pagedown');
  assert.equal(eventToChord(ev('Backslash', { metaKey: true }, '\\')), normalizeKeybinding('cmd+\\')[0]);
  assert.equal(eventToChord(ev('F3', { shiftKey: true }, 'F3')), 'shift+f3');
  // Remote sessions (Citrix...) losing the extended-key flag: arrows arrive with numpad or empty codes.
  assert.equal(eventToChord(ev('Numpad2', { altKey: true }, 'ArrowDown')), 'alt+down');
  assert.equal(eventToChord(ev('Numpad8', { altKey: true }, 'ArrowUp')), 'alt+up');
  assert.equal(eventToChord(ev('', { altKey: true }, 'ArrowDown')), 'alt+down');
  assert.equal(eventToChord({ ...ev('', { altKey: true }, 'Unidentified'), keyCode: 40 }), 'alt+down');
  assert.equal(eventToChord(ev('Numpad2', {}, '2')), 'numpad2');
});

test('key labels', () => {
  assert.equal(keyLabel(['ctrl+shift+e'], false), 'Ctrl+Shift+E');
  assert.equal(keyLabel(['meta+shift+m'], true), '⇧⌘M');
});

test('user keybindings override defaults', () => {
  const defaults = [
    { command: 'xtermux.splitRight', chords: ['ctrl+shift+e'] },
    { command: 'xtermux.splitDown', chords: ['ctrl+shift+o'] },
  ];
  const user = parseKeybindingsJson(`[
    // comment
    { "key": "ctrl+shift+e", "command": "-xtermux.splitRight" },
    { "key": "ctrl+k z", "command": "xtermux.toggleZoom", },
    { "key": "ctrl+x", "command": "other.command" },
    /* block */ { "key": "", "command": "-xtermux.splitDown" },
  ]`);
  assert.deepEqual(effectiveBindings(defaults, user, 'xtermux.'), [{ command: 'xtermux.toggleZoom', chords: ['ctrl+k', 'z'] }]);
  assert.deepEqual(parseKeybindingsJson('not json'), []);
  assert.deepEqual(parseKeybindingsJson('[{"key": "a\\"//b", "command": "x"}]'), [{ key: 'a"//b', command: 'x' }]);
});

test('action catalog', () => {
  const ids = ACTIONS.map((a) => a.id);
  assert.equal(new Set(ids).size, ids.length, 'duplicate action ids');
  const seen = new Map<string, string>();
  for (const mac of [false, true]) {
    seen.clear();
    for (const a of ACTIONS) {
      for (const k of defaultKeys(a, mac)) {
        const n = normalizeKeybinding(k).join(' ');
        assert.ok(!seen.has(n), `${n} bound to ${seen.get(n)} and ${a.id} (mac=${mac})`);
        seen.set(n, a.id);
      }
    }
  }
});

test('OSC 9 / 777 / 7', () => {
  assert.deepEqual(parseOsc9('4;1;42'), { kind: 'progress', state: 1, value: 42 });
  assert.deepEqual(parseOsc9('4;3'), { kind: 'progress', state: 3, value: 0 });
  assert.deepEqual(parseOsc9('4;0;'), { kind: 'progress', state: 0, value: 0 });
  assert.equal(parseOsc9('4;9;1'), undefined);
  assert.deepEqual(parseOsc9('9;"C:\\work"'), { kind: 'cwd', path: 'C:\\work' });
  assert.deepEqual(parseOsc9('Build done'), { kind: 'notify', body: 'Build done' });
  assert.equal(parseOsc9('1;x'), undefined);
  assert.deepEqual(parseOsc777('notify;Title;Body;more'), { title: 'Title', body: 'Body;more' });
  assert.equal(parseOsc777('other;x'), undefined);
  assert.deepEqual(parseOsc7Uri('file://box/home/u'), { host: 'box', path: '/home/u' });
});

test('paste filters', () => {
  assert.equal(filterPaste('ls\n', ['trimTrailingNewline']), 'ls');
  assert.equal(filterPaste('echo “hi” ‘x’', ['smartQuotes']), `echo "hi" 'x'`);
  assert.equal(filterPaste('a\tb', ['tabsToSpaces']), 'a    b');
  assert.equal(filterPaste('a\x1b[31mred\x1b[0m\x07', ['stripControl']), 'ared');
  assert.equal(filterPaste('a\u00a0b', ['nbsp']), 'a b');
  assert.equal(filterPaste('x\n', []), 'x\n');
});

test('snapshots are validated', () => {
  const snap = parseWindowSnap({
    version: 1,
    active: 5,
    tabs: [
      {
        focused: 1,
        title: 'dev',
        root: { kind: 'split', dir: 'col', ratio: 2, a: { kind: 'pane', cwd: '/a', live: { id: 'x' } }, b: { kind: 'pane', profile: 'bash', readOnly: true, titleBar: false } },
      },
      { root: { kind: 'bogus' } },
      { root: { kind: 'split', a: { kind: 'pane' }, b: null } },
    ],
  });
  assert.ok(snap);
  assert.equal(snap.tabs.length, 2);
  assert.equal(snap.active, 0);
  const t = snap.tabs[0];
  assert.equal(t.focused, 1);
  assert.equal(t.title, 'dev');
  assert.equal(t.root.kind === 'split' && t.root.ratio, 0.5);
  assert.deepEqual(snapLeaves(t.root), [{ kind: 'pane', cwd: '/a' }, { kind: 'pane', profile: 'bash', readOnly: true, titleBar: false }]);
  assert.equal(snap.tabs[1].root.kind, 'pane');
  assert.equal(parseWindowSnap({ version: 2, tabs: [] }), undefined);
  assert.equal(parseTab(null), undefined);
});

test('ssh config', () => {
  const r = parseSshConfig(`
# comment
Host dev prod "with space"
  HostName 10.0.0.1
Host *.example.com !bad
Host=jump
Include config.d/*
include ~/.ssh/other
`);
  assert.deepEqual(r.hosts, ['dev', 'prod', 'with space', 'jump']);
  assert.deepEqual(r.includes, ['config.d/*', '~/.ssh/other']);
  assert.equal(shQuote("it's"), `'it'\\''s'`);
});

test('font family fallback', () => {
  assert.equal(normalizeFontFamily('DejaVuSansM Nerd Font Mono'), '"DejaVuSansM Nerd Font Mono", monospace');
  assert.equal(normalizeFontFamily("'Fira Code', Consolas, Monospace"), '"Fira Code", "Consolas", monospace');
  assert.equal(normalizeFontFamily('monospace'), 'monospace');
});

test('symbol font fallbacks', () => {
  const fb = '"Symbols Nerd Font Mono", "Segoe UI Emoji", "Apple Color Emoji", "Noto Color Emoji", "Twemoji Mozilla", "Noto Sans Symbols 2", "Noto Sans Symbols", "Noto Sans Math"';
  assert.equal(withSymbolFallbacks('"Fira Code", monospace'), `"Fira Code", ${fb}, monospace`);
  assert.equal(withSymbolFallbacks('monospace'), `${fb}, monospace`);
  assert.match(withSymbolFallbacks('"symbols nerd font mono", monospace'), /^"symbols nerd font mono", "Segoe UI Emoji"/);
});

test('custom actions', () => {
  const list = parseCustomActions([
    { name: 'Git status', icon: 'git-commit', text: 'git status\r' },
    { name: 'Dev', actions: ['splitRight', { text: 'npm run watch\r' }, { action: 'newTab', args: { profile: 'bash' } }, 42] },
    { id: 'zoom', action: 'toggleZoom' },
    { name: 'Empty' },
    { text: 'no name' },
    null,
  ]);
  assert.deepEqual(list, [
    { id: 'Git status', name: 'Git status', icon: 'git-commit', description: undefined, steps: [{ action: 'sendInput', args: { text: 'git status\r' } }] },
    {
      id: 'Dev',
      name: 'Dev',
      icon: undefined,
      description: undefined,
      steps: [{ action: 'splitRight' }, { action: 'sendInput', args: { text: 'npm run watch\r' } }, { action: 'newTab', args: { profile: 'bash' } }],
    },
    { id: 'zoom', name: 'zoom', icon: undefined, description: undefined, steps: [{ action: 'toggleZoom', args: undefined }] },
  ]);
  assert.equal(describeSteps(list[1]), 'splitRight → npm run watch⏎ → newTab');
  assert.deepEqual(parseCustomActions('nope'), []);
});
