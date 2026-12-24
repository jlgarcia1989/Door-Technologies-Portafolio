// Tooling tests of the comments that hide code from a coverage tool (design D4 of ci-pipeline). One of them
// compares the module with a real run of Node.js. They prove a gate, so they carry no trace tag.

import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { spawnSync } from 'node:child_process';
import { findIgnoreComments, reportedLines } from './ignore-comments.mjs';
import { parseLcov } from './lcov.mjs';

const require = createRequire(import.meta.url);
const { makeFolder } = require('../../../test/support/fixture-repository.cjs');

const NEXT = '/* node:coverage ignore next */';
const OFF = '/* node:coverage disable */';
const ON = '/* node:coverage enable */';

/** What a file shows, its lines, and the numbers of those that Node.js reports. */
const CASES = /** @type {[string, string[], number[]][]} */ ([
  ['no such comment', ['one();', '', '// a note', 'four();'], [1, 2, 3, 4]],
  ['no line', [''], [1]],
  ['a comment for the next line', [NEXT, 'two();', 'three();'], [1, 3]],
  ['a comment after code, for two lines', ['one(); /* node:coverage ignore next 2 */', 'two();', 'three();', 'four();'], [1, 4]],
  ['a comment for more lines than the file has', ['one();', '/* node:coverage ignore next 9 */', 'three();'], [1, 2]],
  ['a comment for no line', ['/* node:coverage ignore next 0 */', 'two();'], [1, 2]],
  ['a comment on a line that another one hides', [NEXT, NEXT, 'three();'], [1, 3]],
  ['a comment that is not written as Node.js reads it', ['/*node:coverage ignore next*/', 'two();'], [1, 2]],
  ['a part that is off', ['one();', OFF, 'three();', `four(); ${ON}`, 'five();'], [1, 2, 5]],
  ['a part that is off until the end', ['one();', OFF, NEXT, 'four();'], [1, 2]],
  ['a comment that turns coverage on inside hidden lines', ['/* node:coverage ignore next 3 */', ON, 'three();'], [1, 3]],
  ['a comment that turns coverage off inside hidden lines', ['/* node:coverage ignore next 2 */', OFF, 'three();', 'four();'], [1]],
]);

for (const [name, lines, reported] of CASES) {
  test(`the reported lines of a file with ${name} are told, with and without a last line end`, () => {
    assert.deepEqual([...reportedLines(lines.join('\n'))], reported);
    assert.deepEqual([...reportedLines(`${lines.join('\n')}\n`)], reported);
  });
}

test('a real run of Node.js reports the same lines', (t) => {
  const texts = CASES.flatMap(([, lines]) => [lines.join('\n'), `${lines.join('\n')}\n`]);
  const files = Object.fromEntries(texts.map((text, index) => [`file-${index}.cjs`, text]));
  const folder = makeFolder(t, { ...files, 'run.test.js': '' }, 'ignore-comments-');
  const env = { ...process.env };
  // A test runner that finds it would take itself for a test file of this run, and run nothing.
  delete env.NODE_TEST_CONTEXT;
  const { status, stdout } = spawnSync(process.execPath, [
    '--test', '--experimental-test-coverage', '--test-coverage-include-all', '--test-coverage-include=*.cjs',
    '--test-reporter=lcov', 'run.test.js',
  ], { cwd: folder, env, encoding: 'utf8', windowsHide: true });
  assert.equal(status, 0);
  const report = parseLcov(stdout);
  assert.deepEqual(
    texts.map((text, index) => [text, [...(report.get(`file-${index}.cjs`)?.lines.keys() ?? [])]]),
    texts.map((text) => [text, [...reportedLines(text)]]),
  );
});

test('the ignore comments of every tool are found, and nothing else is', () => {
  const comments = [
    NEXT, 'one(); /* node:coverage ignore next 3 */', OFF, '/*node:coverage  ignore next*/',
    '/* istanbul ignore next */', '/*istanbul ignore else*/', '// istanbul ignore if',
    '/* c8 ignore start */', '//c8 ignore next', '/* v8 ignore next 2 */',
  ];
  const others = [ON, '// c8 ignores this part', '/* istanbul */', "const c8 = 'c8 ignore next';", '// see v8 ignore', ''];
  assert.deepEqual(findIgnoreComments([...comments, ...others].join('\n')), comments.map((_, index) => index + 1));
});

test('an ignore comment is told by the line where it starts, and each line once', () => {
  const text = ['one();', '/*', '', '  istanbul ignore next', '*/', '/* c8 ignore next */ two(); /* v8 ignore next */', '//', 'c8.ignore();'].join('\n');
  assert.deepEqual(findIgnoreComments(text), [2, 6]);
});
