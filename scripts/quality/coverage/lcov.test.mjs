// Tooling tests of the reader of the coverage report (design D4 of ci-pipeline). They prove a gate, so
// they carry no trace tag.

import test from 'node:test';
import assert from 'node:assert/strict';
import { LcovError, parseLcov } from './lcov.mjs';

/** What Node.js 26 writes for two files on Windows: one with a branch that never ran, one never loaded. */
const REPORT = [
  'TN:',
  'SF:lib\\cart.cjs',
  'FN:2,total',
  'FNDA:3,total',
  'FNF:1',
  'FNH:1',
  'BRDA:1,0,0,1',
  'BRDA:2,1,0,3',
  'BRDA:2,2,0,0',
  'BRF:3',
  'BRH:2',
  'DA:1,1',
  'DA:2,3',
  'DA:3,0',
  'LH:2',
  'LF:3',
  'end_of_record',
  'SF:server.js',
  'FNF:0',
  'FNH:0',
  'BRF:0',
  'BRH:0',
  'DA:1,0',
  'LH:0',
  'LF:1',
  'end_of_record',
  '',
].join('\n');

test('a report gives the hits of each line and branch of its files, whose paths have forward slashes', () => {
  assert.deepEqual([...parseLcov(REPORT)], [
    ['lib/cart.cjs', { lines: new Map([[1, 1], [2, 3], [3, 0]]), branches: [{ line: 1, hits: 1 }, { line: 2, hits: 3 }, { line: 2, hits: 0 }] }],
    ['server.js', { lines: new Map([[1, 0]]), branches: [] }],
  ]);
});

test('a report with Windows line ends reads the same', () => {
  assert.deepEqual(parseLcov(REPORT.replaceAll('\n', '\r\n')), parseLcov(REPORT));
});

const UNREADABLE = [
  ['no file', 'TN:\n', 'the coverage report holds no file'],
  ['no text', '', 'the coverage report holds no file'],
  ['a line that is no record', 'SF:a.js\nhello\nend_of_record\n', 'line 2 of the coverage report cannot be read: hello'],
  ['a hit count that is no number', 'SF:a.js\nDA:1,-\nend_of_record\n', 'line 2 of the coverage report cannot be read: DA:1,-'],
  ['a line hit without its count', 'SF:a.js\nDA:1\nend_of_record\n', 'line 2 of the coverage report cannot be read: DA:1'],
  ['text after a hit count', 'SF:a.js\nDA:1,1x\nend_of_record\n', 'line 2 of the coverage report cannot be read: DA:1,1x'],
  ['a branch without its count', 'SF:a.js\nBRDA:1,0,0\nend_of_record\n', 'line 2 of the coverage report cannot be read: BRDA:1,0,0'],
  ['a file without a path', 'SF:\nend_of_record\n', 'line 1 of the coverage report cannot be read: SF:'],
  ['hits outside a file', 'DA:1,1\n', 'line 1 of the coverage report cannot be read: DA:1,1'],
  ['branches outside a file', 'BRDA:1,0,0,1\n', 'line 1 of the coverage report cannot be read: BRDA:1,0,0,1'],
  ['an end outside a file', 'end_of_record\n', 'line 1 of the coverage report cannot be read: end_of_record'],
  ['a file inside another', 'SF:a.js\nSF:b.js\nend_of_record\n', 'line 2 of the coverage report cannot be read: SF:b.js'],
  ['a line with two hit counts', 'SF:a.js\nDA:1,1\nDA:1,0\nend_of_record\n', 'line 3 of the coverage report cannot be read: DA:1,0'],
  ['a file it lists twice', 'SF:a.js\nend_of_record\nSF:a.js\nend_of_record\n', 'line 3 of the coverage report cannot be read: SF:a.js'],
  ['a file cut before its end', 'SF:a.js\nDA:1,1\n', 'the coverage report ends inside a.js'],
];

for (const [name, text, message] of UNREADABLE) {
  test(`a report with ${name} cannot be read`, () => {
    assert.throws(() => parseLcov(text), (error) => error instanceof LcovError && error.message === message);
  });
}
