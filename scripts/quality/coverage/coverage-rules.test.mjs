// Tooling tests of the rules of the coverage check (design D4 of ci-pipeline): each gate runs when it has
// to, on what the scope says. They prove a gate, so they carry no trace tag.

import test from 'node:test';
import assert from 'node:assert/strict';
import { checkCoverage } from './coverage-rules.mjs';
import { SCOPE_FILE } from './coverage-scope.mjs';

/** @typedef {import('./coverage-rules.mjs').CoverageInput} CoverageInput */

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

/** The texts of a shop: six lines of code that the suites measure, two in its tooling, and a browser module. */
const TEXTS = Object.freeze({
  [SCOPE_FILE]: JSON.stringify({ version: 1, rule: 'What the gates measure.', projects: PROJECTS, evidence: [] }),
  'project-structure.json': '{"version":1,"apps":[{"name":"shop"}]}',
  [FLOORS_FILE]: floors(66, 50),
  'server.js': 'one\ntwo\nthree\nfour\n',
  'lib/cart.js': 'one\n\n// a note\nno line end',
  'scripts/check.mjs': 'one\ntwo\n',
  'js/form.js': '// a note\nsend();\n',
  'test/shop.test.cjs': 'one\n',
});

/**
 * The records of one file of a report.
 * @param {string} file
 * @param {number[]} lineHits
 * @param {[line: number, hits: number][]} [branches]
 * @returns {string}
 */
function records(file, lineHits, branches = []) {
  return [
    `SF:${file}`,
    ...branches.map(([line, hits], index) => `BRDA:${line},${index},0,${hits}`),
    ...lineHits.map((hits, index) => `DA:${index + 1},${hits}`),
    'end_of_record',
    '',
  ].join('\n');
}

const SERVER = records('server.js', [1, 1, 0, 0], [[1, 1], [2, 1], [3, 0]]);
// Node.js reports the blank line and the comment as lines that ran, and a branch of the module on any line.
const CART = records('lib\\cart.js', [2, 2, 2, 2], [[3, 9], [4, 0]]);
const CHECK = records('scripts/check.mjs', [1, 0], [[1, 1], [2, 0], [2, 0]]);
const REPORT = SERVER + CART + CHECK;

/**
 * @param {Record<string, number[]>} files path -> the lines that changed in it, the same ones on both sides
 * @returns {CoverageInput['changes']}
 */
function changesOf(files) {
  return new Map(Object.entries(files).map(([file, lines]) => [file, { isNew: false, added: new Set(lines), removed: new Set(lines) }]));
}

/**
 * @param {Partial<CoverageInput>} [input] what differs from the check of a pull request without a change
 * @param {Record<string, string | null>} [texts] the texts to add, replace or, when null, leave out
 * @returns {ReturnType<typeof checkCoverage>}
 */
function check(input = {}, texts = {}) {
  /** @type {Record<string, string | null>} */
  const all = { ...TEXTS, ...texts };
  const files = Object.keys(all).filter((file) => all[file] !== null).sort();
  const repository = { files, read: (/** @type {string} */ file) => all[file] ?? null };
  return checkCoverage(repository, {
    report: REPORT, event: 'pull_request', changes: new Map(), readBase: (file) => all[file] ?? '', ...input,
  });
}

const SHOP = ['shop: 66.66 % of its lines ran (4 of 6), floor 66 %', 'shop: 50 % of its branches ran (2 of 4), floor 50 %'];
const TOOLING = ['tooling: 50 % of its lines ran (1 of 2), no floor', 'tooling: 33.33 % of its branches ran (1 of 3), no floor'];
const [SHOP_UNCHANGED, TOOLING_UNCHANGED] = ['shop', 'tooling'].map((project) => `diff coverage of ${project}: not run: no measured changed line`);
const UNMEASURED = 'unmeasured code: changed in 0 of 1 files';
const UNCHANGED = Object.freeze({ notes: [...SHOP, ...TOOLING, SHOP_UNCHANGED, TOOLING_UNCHANGED, UNMEASURED], failures: [] });

test('each project is measured over the code of all of its files, and only an app is held to floors', () => {
  assert.deepEqual(check(), UNCHANGED);
});

test('an app under a floor fails, and so does one that beats a floor by a whole point', () => {
  assert.deepEqual(check({}, { [FLOORS_FILE]: floors(67, 49) }).failures, [
    'shop: 66.66 % of its lines ran (4 of 6), under the floor of 67 %',
    'shop: 50 % of its branches ran (2 of 4), a whole point over the floor of 49 %: raise projects.shop.branch of coverage-floors.json to 50',
  ]);
});

test('an app without valid floors fails, and is still measured', () => {
  const { notes, failures } = check({}, { [FLOORS_FILE]: null });
  assert.deepEqual(notes.slice(0, 2), ['shop: 66.66 % of its lines ran (4 of 6), no floor', 'shop: 50 % of its branches ran (2 of 4), no floor']);
  assert.deepEqual(failures, ['coverage-floors.json is missing']);
});

test('files of the report that the scope does not measure are not counted', () => {
  assert.deepEqual(check({ report: REPORT + records('js/form.js', [0, 0], [[1, 0]]) }), UNCHANGED);
});

test('the changed lines of each project are judged by themselves, on every event but a push', () => {
  const changes = changesOf({ 'server.js': [2, 3, 4], 'scripts/check.mjs': [1] });
  for (const event of /** @type {const} */ (['pull_request', 'workflow_dispatch', 'local'])) {
    assert.deepEqual(check({ event, changes }), {
      notes: [
        ...SHOP,
        ...TOOLING,
        'shop: 33.33 % of its changed lines ran (1 of 3), minimum 90 %',
        'shop: 50 % of its changed branches ran (1 of 2), minimum 80 %',
        'tooling: 100 % of its changed lines ran (1 of 1), minimum 90 %',
        'tooling: 100 % of its changed branches ran (1 of 1), minimum 80 %',
        UNMEASURED,
      ],
      failures: [
        'shop: 33.33 % of its changed lines ran (1 of 3), under the minimum of 90 %. Not run: server.js:3-4',
        'shop: 50 % of its changed branches ran (1 of 2), under the minimum of 80 %. Not run: server.js:3',
      ],
    });
  }
  assert.deepEqual(check({ event: 'push', changes }), {
    notes: [...SHOP, ...TOOLING, 'diff coverage: not run: the standard asks for it on a pull request', UNMEASURED],
    failures: [],
  });
});

test('blank lines and comments are no changed lines', () => {
  assert.deepEqual(check({ changes: changesOf({ 'lib/cart.js': [2, 3], 'js/form.js': [1] }) }), UNCHANGED);
});

test('without a report for a reason, the gates that need one say so', () => {
  const noReport = 'nothing that the suites measure changed';
  assert.deepEqual(check({ report: null, noReport, changes: changesOf({ 'js/form.js': [1] }) }), {
    notes: [`ratchet: not run: ${noReport}`, `diff coverage: not run: ${noReport}`, UNMEASURED],
    failures: [],
  });
});

test('the reason is not taken on trust when a measured file changed, except on a push', () => {
  const input = {
    report: null,
    noReport: 'nothing that the suites measure changed',
    changes: new Map([
      ...changesOf({ 'scripts/check.mjs': [1], 'js/form.js': [1] }),
      ['server.js', { isNew: false, added: new Set(), removed: new Set([5]) }],
    ]),
  };
  for (const event of /** @type {const} */ (['pull_request', 'workflow_dispatch', 'local'])) {
    assert.deepEqual(check({ ...input, event }).failures, ['the suites had to run, because these measured files changed: server.js, scripts/check.mjs']);
  }
  assert.deepEqual(check({ ...input, event: 'push' }).failures, []);
});

test('code that nothing measures fails when it changes, whatever the event, and with or without a report', () => {
  const changes = changesOf({ 'js/form.js': [2] });
  const remedy = 'The change browser-test-suite measures browser code, and comes before this one';
  const cases = [{}, { event: /** @type {const} */ ('push') }, { report: null, noReport: 'the push was verified' }];
  for (const input of cases) {
    const { notes, failures } = check({ ...input, changes });
    assert.equal(notes.at(-1), 'unmeasured code: changed in 1 of 1 files');
    assert.deepEqual(failures, [`nothing measures the changed code js/form.js:2. ${remedy}`]);
  }
  const removal = { changes: new Map([['js/form.js', { isNew: false, added: new Set(), removed: new Set([1]) }]]), readBase: () => 'check();\n' };
  assert.deepEqual(check(removal).failures, [`nothing measures js/form.js, where this code of the base changed or is gone: js/form.js:1. ${remedy}`]);
});

test('with a report that does not fit, the check fails and measures nothing', () => {
  assert.deepEqual(check({ report: SERVER + CART }), { notes: [UNMEASURED], failures: ['the coverage report leaves out scripts/check.mjs'] });
});

test('with a problem of the scope the check fails, and no gate runs', () => {
  assert.deepEqual(check({}, { [SCOPE_FILE]: '{}' }), { notes: [], failures: ['coverage-scope.json: version must be 1'] });
});
