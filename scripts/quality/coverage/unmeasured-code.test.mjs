// Tooling tests of the rule for the code that nothing measures (design D4 of ci-pipeline), with its negative
// controls. They prove a gate, so they carry no trace tag.

import test from 'node:test';
import assert from 'node:assert/strict';
import { judgeUnmeasuredCode } from './unmeasured-code.mjs';

/** @param {...string} lines @returns {string} */
const text = (...lines) => `${lines.join('\n')}\n`;
const BROWSER = 'The change browser-test-suite measures browser code, and comes before this one';
const SCOPE = 'coverage-scope.json must say which project measures it';

/**
 * @typedef {object} UnmeasuredFile
 * @property {string} now its text
 * @property {string} [base] its text in the base, none for a file that is new at its path
 * @property {number[]} [added] none when the file did not change
 * @property {number[]} [removed]
 */

/**
 * @param {Record<string, UnmeasuredFile>} files path -> file
 * @returns {ReturnType<typeof judgeUnmeasuredCode>}
 */
function judge(files) {
  const changed = Object.entries(files).filter(([, { added }]) => added !== undefined);
  return judgeUnmeasuredCode({
    files: Object.keys(files),
    changes: new Map(changed.map(([file, { base, added, removed }]) => (
      [file, { isNew: base === undefined, added: new Set(added), removed: new Set(removed) }]))),
    read: (file) => files[file].now,
    readBase: (file) => files[file].base ?? assert.fail(`the base does not hold ${file}`),
  });
}

const SCRIPT = text('// Sends the form.', '', 'export function send() {', '  check();', '}');
const PAGE = text('<p>One</p>', '<button onclick="send()">Send</button>', '<script>', '// Starts.', 'start();', '</script>');

test('files that did not change pass, and the base is not read', () => {
  assert.deepEqual(judge({ 'js/form.js': { now: SCRIPT }, 'index.html': { now: PAGE } }), {
    notes: ['unmeasured code: changed in 0 of 2 files'],
    failures: [],
  });
});

/** @type {[string, Record<string, UnmeasuredFile>, string][]} */
const FAILING = [
  [
    'changed lines of a module of the site, and names those that hold code',
    { 'js/form.js': { base: SCRIPT, now: SCRIPT, added: [1, 2, 3, 5], removed: [1] } },
    `nothing measures the changed code js/form.js:3, js/form.js:5. ${BROWSER}`,
  ],
  [
    'a line of code that became a comment',
    { 'js/form.js': { base: SCRIPT, now: SCRIPT.replace('  check();', '  // check();'), added: [4], removed: [4] } },
    `nothing measures js/form.js, where this code of the base changed or is gone: js/form.js:4. ${BROWSER}`,
  ],
  [
    'removed lines of code',
    { 'js/services/api.js': { base: SCRIPT, now: text('// Sends the form.'), added: [], removed: [2, 3, 4, 5] } },
    `nothing measures js/services/api.js, where this code of the base changed or is gone: js/services/api.js:3-5. ${BROWSER}`,
  ],
  [
    'a changed line inside an inline script',
    { 'index.html': { base: PAGE, now: PAGE, added: [1, 4, 5], removed: [1, 4, 5] } },
    `nothing measures the changed code index.html:5. ${BROWSER}`,
  ],
  [
    'a changed event handler',
    { 'INDEX.HTM': { base: PAGE, now: PAGE, added: [2], removed: [2] } },
    `nothing measures the changed code INDEX.HTM:2. ${BROWSER}`,
  ],
  [
    'an event handler that is gone',
    { 'index.html': { base: PAGE, now: PAGE.replace(' onclick="send()"', ''), added: [2], removed: [2] } },
    `nothing measures index.html, where this code of the base changed or is gone: index.html:2. ${BROWSER}`,
  ],
  [
    'new JavaScript that no project measures',
    { 'tools/js/build.mjs': { now: SCRIPT, added: [1, 2, 3, 4, 5] } },
    `nothing measures the changed code tools/js/build.mjs:3-5. ${SCOPE}`,
  ],
  [
    'a file that moved, whole',
    { 'tools/moved.cjs': { now: SCRIPT, added: [] } },
    `nothing measures the changed code tools/moved.cjs:3-5. ${SCOPE}`,
  ],
];

for (const [name, files, failure] of FAILING) {
  test(`it fails for ${name}`, () => {
    assert.deepEqual(judge({ 'js/same.js': { now: SCRIPT }, ...files }), {
      notes: ['unmeasured code: changed in 1 of 2 files'],
      failures: [failure],
    });
  });
}

test('it passes for a change that touches no code', () => {
  assert.deepEqual(judge({
    'js/form.js': { base: SCRIPT, now: SCRIPT.replace('Sends', 'Checks'), added: [1, 2], removed: [1] },
    'index.html': { base: PAGE, now: PAGE.replace('One', 'Two').replace('Starts', 'Begins'), added: [1, 4], removed: [1, 4] },
    'new.html': { now: text('<p>One</p>'), added: [1] },
    'js/notes.js': { now: text('// Nothing yet.'), added: [1] },
  }), { notes: ['unmeasured code: changed in 0 of 4 files'], failures: [] });
});
