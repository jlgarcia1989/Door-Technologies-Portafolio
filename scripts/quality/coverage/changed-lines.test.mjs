// Tooling tests of the lines that a change touched (design D4 of ci-pipeline), read from what git really
// writes. They prove a gate, so they carry no trace tag.

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { InputError } from '../trace/input-error.mjs';
import { changedFiles, readPatch } from './changed-lines.mjs';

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
  .map(([file, change]) => [file, { ...change, added: [...change.added], removed: [...change.removed] }]));

/**
 * @param {string} message
 * @returns {(error: unknown) => boolean} whether the error is one of the input, with that message
 */
const inputError = (message) => (error) => {
  assert.ok(error instanceof InputError);
  assert.equal(error.message, message);
  return true;
};

/** A line that looks like what git writes, after a carriage return, which ends no line for git. */
const LIKE_GIT = 'five\r@@ -20,3 +20,3 @@\rdiff --git a/x.js b/x.js\n';

test('it gives the changed lines of the code in the work tree, whatever the settings of git', (t) => {
  const root = makeRepository(t, {
    '.gitattributes': 'binary.js -diff\nown.js diff=own\n',
    '.gitignore': 'ignored.js\n',
    ...Object.fromEntries(['same.js', 'touched.js', 'BIG.JS', 'año y más.mjs', 'two\u2028parts.js', 'binary.js', 'own.js',
      'cut.cjs', 'top.js', 'moved.js', 'moved and edited.js', 'deleted.js', 'page.html', 'notes.md'].map((name) => [name, tenLines(name)])),
    'edited.js': tenLines('edited.js', { 5: LIKE_GIT }),
  }, 'changed-lines-');
  const base = commitWorkTree(root, 'base');
  setRef(root, 'HEAD', base);
  fs.appendFileSync(path.join(root, '.git', 'config'), SETTINGS);
  /** @param {string} name @param {string} text */
  const write = (name, text) => fs.writeFileSync(path.join(root, name), text);
  // The new third line looks like what git writes, and so did the fifth one of the base. The other change
  // makes two lines of one.
  write('edited.js', tenLines('edited.js', { 3: '++ b/fake.js\n', 5: 'five\n', 7: 'seven\nseven and a half\n' }));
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
    'to/edited.js': { isNew: true, movedFrom: 'moved and edited.js', added: [2], removed: [2] },
    'to/moved here.js': { isNew: true, movedFrom: 'moved.js', added: [], removed: [] },
    'top.js': { isNew: false, added: [], removed: [1] },
    'two\u2028parts.js': { isNew: false, added: [1], removed: [1] },
    'untracked too.js': { isNew: true, added: [1, 2], removed: [] },
    'untracked.js': { isNew: true, added: [1, 2, 3], removed: [] },
  });
  assert.deepEqual(plain(changedFiles(root, base, ['html'])), { 'page.html': { isNew: false, added: [6], removed: [6] } });
});

test('a changed file with a line end that git does not count is an error, and one that did not change is none', (t) => {
  const files = { 'same.js': 'one\rtwo\n', 'edited.js': 'one\r\ntwo\r\n', 'notes.md': 'one\n' };
  const root = makeRepository(t, files, 'changed-lines-');
  const base = commitWorkTree(root, 'base');
  setRef(root, 'HEAD', base);
  /** @param {string} name @param {string} text */
  const write = (name, text) => fs.writeFileSync(path.join(root, name), text);
  write('edited.js', 'one\r\nthree\r\n');
  assert.deepEqual(plain(changedFiles(root, base, ['js'])), { 'edited.js': { isNew: false, added: [2], removed: [2] } });
  // For JavaScript the second line ends before send(), which git counts in the line of the comment.
  write('edited.js', 'one\r\n// a note\rsend();\r\n');
  write('new.js', 'one\r');
  write('notes.md', 'one\rtwo\n');
  assert.throws(() => changedFiles(root, base, ['js']), inputError(
    'git and JavaScript do not number the lines of these files alike, because a carriage return without a line feed ends one: edited.js, new.js'));
});

test('a path that the gate cannot read is an error, unless the change leaves nothing at it', () => {
  const quoted = 'diff --git "a/odd\\t.js" "b/odd\\t.js"\n';
  const hunk = '@@ -1 +1 @@\n-one\n+two\n';
  const unreadable = inputError('the check cannot read a path of git: "a/odd\\t.js" "b/odd\\t.js"');
  assert.throws(() => readPatch(`${quoted}--- "a/odd\\t.js"\n+++ "b/odd\\t.js"\n${hunk}`), unreadable);
  assert.throws(() => readPatch(`${quoted}similarity index 100%\nrename from old.js\nrename to "odd\\t.js"\n`), unreadable);
  assert.equal(readPatch(`${quoted}deleted file mode 100644\n--- "a/odd\\t.js"\n+++ /dev/null\n${hunk}`).size, 0);
  assert.equal(readPatch(`${quoted}old mode 100644\nnew mode 100755\n`).size, 0);
});

test('an old path with odd characters stays as git writes it, so it names no file', () => {
  const patch = 'diff --git "a/odd\\t.js" b/new.js\nsimilarity index 100%\nrename from "odd\\t.js"\nrename to new.js\n';
  assert.deepEqual(plain(readPatch(patch)), { 'new.js': { isNew: true, movedFrom: '"odd\\t.js"', added: [], removed: [] } });
});
