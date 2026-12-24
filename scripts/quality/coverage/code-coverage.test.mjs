// Tooling tests of the coverage that the gates take from a report (design D4 of ci-pipeline): the report
// must fit the files, and only the lines that hold code count. They prove a gate, so they carry no trace
// tag.

import test from 'node:test';
import assert from 'node:assert/strict';
import { readCodeCoverage } from './code-coverage.mjs';

const SERVER = 'SF:server.js\nBRDA:1,0,0,4\nBRDA:3,1,0,0\nDA:1,4\nDA:2,4\nDA:3,0\nend_of_record\n';
const CART = 'SF:lib\\cart.js\nDA:1,1\nDA:2,1\nend_of_record\n';
const TEXTS = new Map([['server.js', '// a note\n\nthree();\n'], ['lib/cart.js', 'one();\nno line end']]);
const CHANGED = 'the file changed since npm run test:coverage, or an ignore comment hides lines';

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

/** @type {[string, string | null, string[]][]} */
const UNTRUSTED = [
  ['no report', null, ['artifacts/coverage/lcov.info is missing: npm run test:coverage writes it']],
  ['a report that cannot be read', 'hello', ['line 1 of the coverage report cannot be read: hello']],
  ['a report that leaves out a file', SERVER, ['the coverage report leaves out lib/cart.js']],
  [
    'a report with fewer lines than one file, and with more than another',
    `${SERVER.replace('DA:2,4\n', '')}${CART.replace('DA:2,1\n', 'DA:2,1\nDA:3,1\n')}`,
    [
      `the coverage report holds 2 lines of server.js, which has 3: ${CHANGED}`,
      `the coverage report holds 3 lines of lib/cart.js, which has 2: ${CHANGED}`,
    ],
  ],
];

for (const [name, report, problems] of UNTRUSTED) {
  test(`${name} gives its problems, and no coverage`, () => {
    assert.deepEqual(readCodeCoverage(TEXTS, report), { coverage: new Map(), problems });
  });
}
