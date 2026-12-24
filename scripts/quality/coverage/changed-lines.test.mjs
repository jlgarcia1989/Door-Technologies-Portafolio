// Tooling tests of the lines that a change touched (design D4 of ci-pipeline), read from what git really
// writes. They prove a gate, so they carry no trace tag.

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { changedFiles, readFileAt, readPatch } from './changed-lines.mjs';

const require = createRequire(import.meta.url);
const { commitWorkTree, makeRepository, setRef } = require('../../../test/support/fixture-repository.cjs');

/** Settings of git that change what people see, and must not change what the gate reads. */
const SETTINGS = `[core]
\tquotePath = true
[color]
\tui = always
[diff]
\tnoprefix = true
\tmnemonicPrefix = true
\tcontext = 5
\tinterHunkContext = 10
\trenames = false
\texternal = no-such-program
[diff "own"]
\tcommand = no-such-program
\ttextconv = no-such-program
`;

/**
 * @param {string} name
 * @param {Record<number, string>} [changed] line number -> the text that takes its place, '' to remove it
 * @returns {string} ten lines that name their file
 */
function tenLines(name, changed = {}) {
  return Array.from({ length: 10 }, (_, index) => changed[index + 1] ?? `line ${index + 1} of ${name}\n`).join('');
}

/** @param {ReturnType<typeof changedFiles>} changes @returns {object} the same as plain data */
const plain = (changes) => Object.fromEntries([...changes].sort(([one], [other]) => (one < other ? -1 : 1))
  .map(([file, { isNew, added, removed }]) => [file, { isNew, added: [...added], removed: [...removed] }]));

test('it gives the changed lines of the code in the work tree, whatever the settings of git', (t) => {
  const root = makeRepository(t, {
    '.gitattributes': 'binary.js -diff\nown.js diff=own\n',
    '.gitignore': 'ignored.js\n',
    ...Object.fromEntries(['same.js', 'touched.js', 'edited.js', 'BIG.JS', 'año y más.mjs', 'two\u2028parts.js', 'binary.js', 'own.js',
      'cut.cjs', 'top.js', 'moved.js', 'moved and edited.js', 'deleted.js', 'page.html', 'notes.md'].map((name) => [name, tenLines(name)])),
  }, 'changed-lines-');
  const base = commitWorkTree(root, 'base');
  setRef(root, 'HEAD', base);
  fs.appendFileSync(path.join(root, '.git', 'config'), SETTINGS);
  /** @param {string} name @param {string} text */
  const write = (name, text) => fs.writeFileSync(path.join(root, name), text);
  // Two lines look like what git writes: one at its start, and one after a carriage return, which ends no
  // line for git. The others are a change of one line and a new one.
  write('edited.js', tenLines('edited.js', {
    3: '++ b/fake.js\n', 5: 'five\r@@ -20,3 +20,3 @@\rdiff --git a/x.js b/x.js\n', 7: 'seven\nseven and a half\n',
  }));
  write('BIG.JS', tenLines('BIG.JS', { 1: 'one\n' }));
  write('año y más.mjs', tenLines('año y más.mjs', { 10: 'ten, without a line end' }));
  // JavaScript ends a line at this character, and git writes it as it is.
  write('two\u2028parts.js', tenLines('two\u2028parts.js', { 1: 'one\n' }));
  write('binary.js', tenLines('binary.js', { 2: 'two \0\n' }));
  write('own.js', tenLines('own.js', { 2: 'two\n' }));
  write('cut.cjs', tenLines('cut.cjs', { 4: '', 5: '', 9: 'nine\n' }));
  write('top.js', tenLines('top.js', { 1: '' }));
  write('page.html', tenLines('page.html', { 6: 'six\n' }));
  write('notes.md', tenLines('notes.md', { 6: 'six\n' }));
  write('ignored.js', 'one\n');
  fs.utimesSync(path.join(root, 'touched.js'), new Date(0), new Date(0));
  fs.rmSync(path.join(root, 'deleted.js'));
  fs.mkdirSync(path.join(root, 'to'));
  fs.renameSync(path.join(root, 'moved.js'), path.join(root, 'to/moved here.js'));
  fs.rmSync(path.join(root, 'moved and edited.js'));
  write('to/edited.js', tenLines('moved and edited.js', { 2: 'two\n' }));
  write('staged.js', 'one\ntwo\n');
  write('empty.js', '');
  commitWorkTree(root, 'what git tracks now, so its index holds it');
  write('untracked.js', 'one\n\nthree');
  write('untracked too.js', 'one\ntwo\n');

  // Not here: the files that are the same, ignored, deleted or without one of these extensions.
  assert.deepEqual(plain(changedFiles(root, base, ['js', 'cjs', 'mjs', 'html'])), {
    'BIG.JS': { isNew: false, added: [1], removed: [1] },
    'año y más.mjs': { isNew: false, added: [10], removed: [10] },
    'binary.js': { isNew: false, added: [2], removed: [2] },
    'cut.cjs': { isNew: false, added: [7], removed: [4, 5, 9] },
    'edited.js': { isNew: false, added: [3, 5, 7, 8], removed: [3, 5, 7] },
    'own.js': { isNew: false, added: [2], removed: [2] },
    'page.html': { isNew: false, added: [6], removed: [6] },
    'staged.js': { isNew: true, added: [1, 2], removed: [] },
    'to/edited.js': { isNew: true, added: [2], removed: [2] },
    'to/moved here.js': { isNew: true, added: [], removed: [] },
    'top.js': { isNew: false, added: [], removed: [1] },
    'two\u2028parts.js': { isNew: false, added: [1], removed: [1] },
    'untracked too.js': { isNew: true, added: [1, 2], removed: [] },
    'untracked.js': { isNew: true, added: [1, 2, 3], removed: [] },
  });
  assert.deepEqual(plain(changedFiles(root, base, ['html'])), { 'page.html': { isNew: false, added: [6], removed: [6] } });
});

test('a file of the base is read as it was then, with line feeds only and without its byte-order mark', (t) => {
  const root = makeRepository(t, { 'año y más.js': '\uFEFFone\r\ntwo\n' }, 'changed-lines-');
  const base = commitWorkTree(root, 'base');
  fs.writeFileSync(path.join(root, 'año y más.js'), 'three\n');
  assert.equal(readFileAt(root, base, 'año y más.js'), 'one\ntwo\n');
});

test('a path that the gate cannot read is an error, unless the change leaves nothing at it', () => {
  const quoted = 'diff --git "a/odd\\t.js" "b/odd\\t.js"\n';
  const hunk = '@@ -1 +1 @@\n-one\n+two\n';
  const unreadable = new Error('the check cannot read a path of git: "a/odd\\t.js" "b/odd\\t.js"');
  assert.throws(() => readPatch(`${quoted}--- "a/odd\\t.js"\n+++ "b/odd\\t.js"\n${hunk}`), unreadable);
  assert.throws(() => readPatch(`${quoted}similarity index 100%\nrename from old.js\nrename to "odd\\t.js"\n`), unreadable);
  assert.equal(readPatch(`${quoted}deleted file mode 100644\n--- "a/odd\\t.js"\n+++ /dev/null\n${hunk}`).size, 0);
  assert.equal(readPatch(`${quoted}old mode 100644\nnew mode 100755\n`).size, 0);
});
