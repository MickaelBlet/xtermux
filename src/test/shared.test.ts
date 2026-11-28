import { strict as assert } from 'assert';
import { test } from 'node:test';
import { formatTemplate, moveItem } from '../shared/format';
import { detectLinks } from '../shared/linkParser';
import { parseOsc7, unescapeValue } from '../shared/osc';
import { parseWindowSnap, rekeyWindows, snapLeaves } from '../shared/snapshot';

const paths = (s: string) => detectLinks(s).map((l) => [l.kind, l.path ?? l.text, l.line, l.col]);

test('urls', () => {
  assert.deepEqual(paths('see https://example.com/a?b=1.'), [['url', 'https://example.com/a?b=1', undefined, undefined]]);
});

test('paths with line/col suffixes', () => {
  assert.deepEqual(paths('src/panel.ts:42:5 error'), [['path', 'src/panel.ts', 42, 5]]);
  assert.deepEqual(paths('at /abs/file.js:10'), [['path', '/abs/file.js', 10, undefined]]);
  assert.deepEqual(paths('foo.c(12,3): warning'), [['path', 'foo.c', 12, 3]]);
  assert.deepEqual(paths('File "x/y.py", line 7, in <module>'), [['path', 'x/y.py', 7, undefined]]);
  assert.deepEqual(paths('open ./README.md.'), [['path', './README.md', undefined, undefined]]);
  assert.deepEqual(paths('cd ~/work/'), [['path', '~/work/', undefined, undefined]]);
});

test('non paths are ignored', () => {
  assert.deepEqual(paths('version 1.2.3 --flag 42'), []);
  assert.deepEqual(paths('hello world'), []);
});

test('link offsets', () => {
  const [l] = detectLinks('x src/a.ts:3 y');
  assert.equal(l.start, 2);
  assert.equal(l.end, 12);
});

test('Nerd Font icons are not part of links', () => {
  assert.deepEqual(paths('\uf07c ~/work/src'), [['path', '~/work/src', undefined, undefined]]);
  assert.deepEqual(paths('\u{f024b}src/a.ts\ue0b0'), [['path', 'src/a.ts', undefined, undefined]]);
  assert.deepEqual(paths('https://x.org/a\ue0b1'), [['url', 'https://x.org/a', undefined, undefined]]);
  const [l] = detectLinks('\u{f024b} src/a.ts');
  assert.equal(l.start, 3);
});

test('OSC 633 unescape', () => {
  assert.equal(unescapeValue('echo a\\x3bb \\\\n'), 'echo a;b \\n');
});

test('OSC 7', () => {
  assert.equal(parseOsc7('file://host/home/me/my%20dir'), '/home/me/my dir');
  assert.equal(parseOsc7('file:///C:/Users'), 'C:/Users');
  assert.equal(parseOsc7('nope'), undefined);
});

test('tab templates', () => {
  assert.equal(formatTemplate('${process}', { process: 'zsh' }), 'zsh');
  assert.equal(formatTemplate('${task}${separator}${local}${separator}${cwdFolder}', { task: '', local: '', cwdFolder: 'src' }), 'src');
  assert.equal(formatTemplate('${process}${separator}${cwdFolder}', { process: 'vim', cwdFolder: 'x' }), 'vim - x');
});

test('moveItem', () => {
  const l = ['a', 'b', 'c', 'd'];
  assert.deepEqual(moveItem(l, 0, 2, true), ['b', 'c', 'a', 'd']);
  assert.deepEqual(moveItem(l, 0, 2, false), ['b', 'a', 'c', 'd']);
  assert.deepEqual(moveItem(l, 3, 0, false), ['d', 'a', 'b', 'c']);
  assert.deepEqual(moveItem(l, 1, 2, true), ['a', 'c', 'b', 'd']);
  assert.deepEqual(moveItem(l, 2, 1, false), ['a', 'c', 'b', 'd']);
  assert.deepEqual(moveItem(l, 1, 1, true), l);
  assert.deepEqual(moveItem(l, 5, 0, true), l);
});

test('window snapshot keeps buffer key and content, drops live data', () => {
  const s = parseWindowSnap({
    version: 1,
    active: 0,
    tabs: [{ focused: 0, root: { kind: 'pane', key: 'pab1', buffer: 'out\r\n', live: { id: 'x' } } }, { focused: 0, root: { kind: 'pane', key: 3, buffer: {} } }],
  });
  assert.deepEqual(s?.tabs.map((t) => t.root), [
    { kind: 'pane', key: 'pab1', buffer: 'out\r\n' },
    { kind: 'pane' },
  ]);
});

test('rekeyWindows', () => {
  const w = parseWindowSnap({
    version: 1,
    active: 0,
    tabs: [{ focused: 0, root: { kind: 'split', dir: 'row', ratio: 0.5, a: { kind: 'pane', key: 'a', buffer: 'x' }, b: { kind: 'pane' } } }],
  })!;
  const out = rekeyWindows([w], { a: 'A', z: 'Z' }, 'k');
  const leaves = snapLeaves(w.tabs[0].root);
  assert.deepEqual(leaves.map((l) => l.key), ['k1', 'k2']);
  assert.ok(leaves.every((l) => l.buffer === undefined));
  assert.deepEqual(out, { k1: 'A' });
});
