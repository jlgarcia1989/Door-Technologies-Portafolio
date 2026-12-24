// Tooling tests of the rules of the coverage check (design D4 of ci-pipeline): the report must fit the
// files that the scope measures before anything is compared. They prove a gate, so they carry no trace
// tag.

import test from 'node:test';
import assert from 'node:assert/strict';
import { checkCoverage } from './coverage-rules.mjs';
import { SCOPE_FILE } from './coverage-scope.mjs';

const FLOORS_FILE = 'scripts/quality/coverage/coverage-floors.json';
const PROJECTS = {
  shop: { include: ['server.js', 'lib/*.js'], tests: ['test/*.test.cjs'], fixtures: [] },
  tooling: { include: ['scripts/*.mjs'], tests: [], fixtures: [] },
};

/**
 * @param {number} line
 * @param {number} branch
 * @returns {string}
 */
function floors(line, branch) {
  return JSON.stringify({ version: 1, projects: { shop: { line, branch, basis: 'Measured in the fixture.' } } });
}

/** The texts of a shop with ten lines of code, two of them in its tooling. */
const TEXTS = Object.freeze({
  [SCOPE_FILE]: JSON.stringify({ version: 1, rule: 'What the gates measure.', projects: PROJECTS }),
  'project-structure.json': '{"version":1,"apps":[{"name":"shop"}]}',
  [FLOORS_FILE]: floors(75, 66),
  'server.js': 'one\ntwo\nthree\nfour\n',
  'lib/cart.js': 'one\n\nthree\nno line end',
  'scripts/check.mjs': 'one\ntwo\n',
  'test/shop.test.cjs': 'one\n',
});

/**
 * The records of one file of a report.
 * @param {string} file
 * @param {number[]} lineHits
 * @param {number[]} [branchHits]
 * @returns {string}
 */
function records(file, lineHits, branchHits = []) {
  return [
    `SF:${file}`,
    ...branchHits.map((hits, index) => `BRDA:1,${index},0,${hits}`),
    ...lineHits.map((hits, index) => `DA:${index + 1},${hits}`),
    'end_of_record',
    '',
  ].join('\n');
}

const SERVER = records('server.js', [1, 1, 0, 0], [1, 1]);
const CART = records('lib\\cart.js', [2, 2, 2, 2], [0]);
const CHECK = records('scripts/check.mjs', [1, 0], [1, 0, 0]);
const REPORT = SERVER + CART + CHECK;

/**
 * @param {{ texts?: Record<string, string | null>, report?: string | null }} [changes] the texts to add,
 *   replace or, when null, leave out, and the report
 * @returns {ReturnType<typeof checkCoverage>}
 */
function check({ texts = {}, report = REPORT } = {}) {
  /** @type {Record<string, string | null>} */
  const all = { ...TEXTS, ...texts };
  const files = Object.keys(all).filter((file) => all[file] !== null).sort();
  return checkCoverage({ files, read: (file) => all[file] ?? null }, report);
}

const SHOP_MEASUREMENT = { line: { covered: 6, total: 8, percent: 75 }, branch: { covered: 2, total: 3, percent: 66.66 } };
const TOOLING_MEASUREMENT = { line: { covered: 1, total: 2, percent: 50 }, branch: { covered: 1, total: 3, percent: 33.33 } };

test('each project is measured over all of its files, and only an app is held to floors', () => {
  assert.deepEqual(check(), {
    failures: [],
    projects: [
      { name: 'shop', measurement: SHOP_MEASUREMENT, floors: { line: 75, branch: 66 } },
      { name: 'tooling', measurement: TOOLING_MEASUREMENT, floors: null },
    ],
  });
});

test('an app under a floor fails, and so does one that beats a floor by a whole point', () => {
  const { failures, projects } = check({ texts: { [FLOORS_FILE]: floors(76, 65) } });
  assert.deepEqual(failures, [
    'shop: 75 % of its lines ran (6 of 8), under the floor of 76 %',
    'shop: 66.66 % of its branches ran (2 of 3), a whole point over the floor of 65 %: raise projects.shop.branch of coverage-floors.json to 66',
  ]);
  assert.equal(projects.length, 2);
});

test('an app without valid floors fails, and is still measured', () => {
  assert.deepEqual(check({ texts: { [FLOORS_FILE]: null } }), {
    failures: ['coverage-floors.json is missing'],
    projects: [
      { name: 'shop', measurement: SHOP_MEASUREMENT, floors: null },
      { name: 'tooling', measurement: TOOLING_MEASUREMENT, floors: null },
    ],
  });
});

test('files of the report that the scope does not measure are not counted', () => {
  assert.deepEqual(check({ report: REPORT + records('js/form.js', [0, 0, 0], [0]) }), check());
});

const UNTRUSTED = [
  ['no report', { report: null }, ['artifacts/coverage/lcov.info is missing: npm run test:coverage writes it']],
  ['a report that cannot be read', { report: 'hello' }, ['line 1 of the coverage report cannot be read: hello']],
  ['a report that leaves out files', { report: SERVER }, ['the coverage report leaves out lib/cart.js', 'the coverage report leaves out scripts/check.mjs']],
  [
    'a report with fewer lines than the file',
    { report: records('server.js', [1, 1, 1]) + CART + CHECK },
    ['the coverage report holds 3 lines of server.js, which has 4: the file changed since npm run test:coverage, or an ignore comment hides lines'],
  ],
  [
    'a report with more lines than the file',
    { texts: { 'lib/cart.js': '' } },
    ['the coverage report holds 4 lines of lib/cart.js, which has 1: the file changed since npm run test:coverage, or an ignore comment hides lines'],
  ],
  ['a scope with a problem', { texts: { [SCOPE_FILE]: '{}' } }, ['coverage-scope.json: version must be 1']],
];

for (const [name, changes, failures] of UNTRUSTED) {
  test(`with ${name} the check fails, and measures nothing`, () => {
    assert.deepEqual(check(/** @type {Parameters<typeof check>[0]} */ (changes)), { failures, projects: [] });
  });
}
