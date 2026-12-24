// Tooling tests of the coverage that the gates take from a report (design D4 of ci-pipeline): the report
// must fit the files, and only the lines that hold code count. They prove a gate, so they carry no trace
// tag.

import test from 'node:test';
import assert from 'node:assert/strict';
import { readCodeCoverage } from './code-coverage.mjs';

const SERVER = 'SF:server.js\nBRDA:1,0,0,4\nBRDA:3,1,0,0\nDA:1,4\nDA:2,4\nDA:3,0\nend_of_record\n';
const CART = 'SF:lib\\cart.js\nDA:1,1\nDA:2,1\nend_of_record\n';
const TEXTS = new Map([['server.js', '// a note\n\nthree();\n'], ['lib/cart.js', 'one();\nno line end']]);

test('the lines of each file that hold code keep their hits, with the branches that start on them', () => {
  assert.deepEqual(readCodeCoverage(TEXTS, SERVER + CART), {
    coverage: new Map([
      ['server.js', { lines: new Map([[3, 0]]), branches: [{ line: 3, hits: 0 }] }],
      ['lib/cart.js', { lines: new Map([[1, 1], [2, 1]]), branches: [] }],
    ]),
    problems: [],
  });
});

test('a file that only the report holds is left out', () => {
  assert.deepEqual([...readCodeCoverage(new Map([['server.js', '1\n2\n3']]), SERVER + CART).coverage.keys()], ['server.js']);
});

test('an empty file has one line, as Node.js reports it', () => {
  assert.deepEqual(readCodeCoverage(new Map([['empty.js', '']]), 'SF:empty.js\nDA:1,1\nend_of_record\n').problems, []);
});

test('the report lacks the lines that an ignore comment hides, and the branches that start on them do not count', () => {
  const text = 'one();\n/* node:coverage ignore next */\nthree();\nfour();\n';
  const report = 'SF:server.js\nBRDA:1,0,0,1\nBRDA:3,1,0,0\nDA:1,1\nDA:2,1\nDA:4,1\nend_of_record\n';
  assert.deepEqual(readCodeCoverage(new Map([['server.js', text]]), report), {
    coverage: new Map([['server.js', { lines: new Map([[1, 1], [4, 1]]), branches: [{ line: 1, hits: 1 }] }]]),
    problems: [],
  });
});

/** @type {[string, string | null, string[]][]} */
const UNTRUSTED = [
  ['no report', null, ['artifacts/coverage/lcov.info is missing: npm run test:coverage writes it']],
  ['a report that cannot be read', 'hello', ['line 1 of the coverage report cannot be read: hello']],
  ['a report that leaves out a file', SERVER, ['the coverage report leaves out lib/cart.js']],
  [
    'a report with fewer lines than one file, and with more than another',
    `${SERVER.replace('DA:2,4\n', '')}${CART.replace('DA:2,1\n', 'DA:2,1\nDA:3,1\n')}`,
    ['server.js', 'lib/cart.js'].map((file) => `the coverage report does not hold the lines that ${file} has now: run npm run test:coverage again`),
  ],
  [
    'a report with as many lines as a file, and not the same ones',
    `${SERVER.replace('DA:2,4\n', 'DA:4,4\n')}${CART}`,
    ['the coverage report does not hold the lines that server.js has now: run npm run test:coverage again'],
  ],
];

for (const [name, report, problems] of UNTRUSTED) {
  test(`${name} gives its problems, and no coverage`, () => {
    assert.deepEqual(readCodeCoverage(TEXTS, report), { coverage: new Map(), problems });
  });
}
