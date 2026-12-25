// Tooling tests of the rules of the coverage check (design D4 of ci-pipeline): each gate runs when it has
// to, on what the scope says. They prove a gate, so they carry no trace tag.

import test from 'node:test';
import assert from 'node:assert/strict';
import { checkCoverage } from './coverage-rules.mjs';
import { SCOPE_FILE } from './coverage-scope.mjs';
import { CRITICAL_FILE } from './critical-modules.mjs';

/** @typedef {import('./coverage-rules.mjs').CoverageInput} CoverageInput */

const FLOORS_FILE = 'scripts/quality/coverage/coverage-floors.json';
const [SHOP_REGISTRY, TOOLING_REGISTRY] = ['coverage-exclusions.json', 'scripts/tooling-exclusions.json'];
const PROJECTS = {
  shop: { include: ['server.js', 'lib/*.js'], tests: ['test/*.test.cjs'], fixtures: [], exclusions: SHOP_REGISTRY },
  tooling: { include: ['scripts/*.mjs'], tests: [], fixtures: [], exclusions: TOOLING_REGISTRY },
};

/**
 * @param {number} line
 * @param {number} branch
 * @returns {string}
 */
function floors(line, branch) {
  return JSON.stringify({ version: 1, projects: { shop: { line, branch, basis: 'Measured in the fixture.' } } });
}

/**
 * @param {string} project
 * @param {...object} entries
 * @returns {string} the text of an exclusion registry
 */
function registry(project, ...entries) {
  return JSON.stringify({ version: 1, project, entries });
}

/**
 * @param {number} line
 * @param {string} code
 * @param {string} [file]
 * @returns {object} the entry of a line that cannot run
 */
function defensive(line, code, file = 'server.js') {
  return {
    kind: 'branch', pattern: `${file}:${line}`, category: 'defensive-unreachable', reason: 'It is kept.', code, evidence: 'No caller reaches it.',
  };
}

/**
 * @param {...string} shop
 * @returns {string} the text of the registry of the critical modules
 */
function critical(...shop) {
  return JSON.stringify({ version: 1, basis: 'The fixture says so.', projects: { shop } });
}

/** The texts of a shop: six lines of code that the suites measure, ten in its tooling, and a browser module. */
const TEXTS = Object.freeze({
  [SCOPE_FILE]: JSON.stringify({ version: 1, rule: 'What the gates measure.', projects: PROJECTS, evidence: [] }),
  'project-structure.json': '{"version":1,"apps":[{"name":"shop"}]}',
  [FLOORS_FILE]: floors(66, 50),
  [SHOP_REGISTRY]: registry('shop'),
  [TOOLING_REGISTRY]: registry('tooling'),
  [CRITICAL_FILE]: critical(),
  'server.js': 'one\ntwo\nthree\nfour\n',
  'lib/cart.js': 'one\n\n// a note\nno line end',
  'scripts/check.mjs': 'one\n'.repeat(10),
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
// Its lines and its branches are just at the minimums.
const CHECK = records('scripts/check.mjs', [1, 1, 1, 1, 1, 1, 1, 1, 1, 0], [[1, 1], [2, 1], [3, 1], [4, 1], [10, 0]]);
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
    report: REPORT, event: 'pull_request', changes: new Map(), readBase: (file) => all[file] ?? null, ...input,
  });
}

const EXCLUSIONS = [`exclusions of shop: 0 listed in ${SHOP_REGISTRY}`, `exclusions of tooling: 0 listed in ${TOOLING_REGISTRY}`];
const SHOP = ['shop: 66.66 % of its lines ran (4 of 6), floor 66 %', 'shop: 50 % of its branches ran (2 of 4), floor 50 %'];
const TOOLING = [
  'tooling: 90 % of its lines ran (9 of 10), no floor',
  'tooling: 80 % of its branches ran (4 of 5), no floor',
  'minimums of each file of tooling: 1 of 1 reach them',
];
const MEASURED = [...EXCLUSIONS, ...SHOP, ...TOOLING, 'critical modules of shop: none'];
const [SHOP_UNCHANGED, TOOLING_UNCHANGED] = ['shop', 'tooling'].map((project) => `diff coverage of ${project}: not run: no measured changed line`);
const UNMEASURED = 'unmeasured code: changed in 0 of 1 files';
const UNCHANGED = Object.freeze({ notes: [...MEASURED, SHOP_UNCHANGED, TOOLING_UNCHANGED, UNMEASURED], failures: [] });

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
  assert.deepEqual(notes.slice(2, 4), ['shop: 66.66 % of its lines ran (4 of 6), no floor', 'shop: 50 % of its branches ran (2 of 4), no floor']);
  assert.deepEqual(failures, ['coverage-floors.json is missing']);
});

test('floors that went down from the base fail, and so do floors that no gate reads, on every event and without a report', () => {
  const inputs = [
    ...(/** @type {const} */ (['pull_request', 'push', 'workflow_dispatch', 'local'])).map((event) => ({ event })),
    { report: null, noReport: 'the push was verified' },
  ];
  for (const input of inputs) {
    const readBase = (/** @type {string} */ file) => (file === FLOORS_FILE ? floors(67, 50) : null);
    assert.deepEqual(check({ ...input, readBase }).failures, [
      'coverage-floors.json: projects.shop.line went down from 67 to 66. A floor never goes down: only the owner waives one',
    ]);
    const entry = { line: 66, branch: 50, basis: 'Measured in the fixture.' };
    const stray = JSON.stringify({ version: 1, projects: { shop: entry, tooling: entry } });
    assert.deepEqual(check(input, { [FLOORS_FILE]: stray }).failures, [
      'coverage-floors.json: no gate reads projects.tooling, so it must go',
    ]);
  }
});

test('files of the report that the scope does not measure are not counted', () => {
  assert.deepEqual(check({ report: REPORT + records('js/form.js', [0, 0], [[1, 0]]) }), UNCHANGED);
});

test('the changed lines of each project are judged by themselves, on every event but a push', () => {
  const changes = changesOf({ 'server.js': [2, 3, 4], 'scripts/check.mjs': [1] });
  for (const event of /** @type {const} */ (['pull_request', 'workflow_dispatch', 'local'])) {
    assert.deepEqual(check({ event, changes }), {
      notes: [
        ...MEASURED,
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
    notes: [...MEASURED, 'diff coverage: not run: the standard asks for it on a pull request', UNMEASURED],
    failures: [],
  });
});

test('each file of the tooling, which has no floor, reaches the minimums on every event, and an app has its floors', () => {
  const report = SERVER + CART + records('scripts/check.mjs', Array(10).fill(0));
  for (const event of /** @type {const} */ (['pull_request', 'push', 'workflow_dispatch', 'local'])) {
    const { notes, failures } = check({ event, report });
    assert.ok(notes.includes('minimums of each file of tooling: 0 of 1 reach them'));
    assert.deepEqual(failures, [
      'scripts/check.mjs: 0 % of its lines ran (0 of 10), under the minimum of 90 %. Not run: scripts/check.mjs:1-10',
    ]);
  }
});

test('a listed defensive line of the tooling counts for the minimums of no file', () => {
  const report = SERVER + CART + records('scripts/check.mjs', [1, 1, 1, 1, 1, 1, 1, 1, 0, 0]);
  assert.deepEqual(check({ report }).failures, [
    'scripts/check.mjs: 80 % of its lines ran (8 of 10), under the minimum of 90 %. Not run: scripts/check.mjs:9-10',
  ]);
  const entries = [9, 10].map((line) => defensive(line, 'one', 'scripts/check.mjs'));
  assert.deepEqual(check({ report }, { [TOOLING_REGISTRY]: registry('tooling', ...entries) }).failures, []);
});

test('a file that moved from where nothing measured it counts whole, and one that was measured counts its changed lines', () => {
  /** @param {string} movedFrom @returns {CoverageInput['changes']} */
  const movedServer = (movedFrom) => new Map([['server.js', { isNew: true, movedFrom, added: new Set([1]), removed: new Set([1]) }]]);
  const projects = { shop: { ...PROJECTS.shop, include: ['old/**/*.js'], fixtures: ['old/test/*'] } };
  const scope = JSON.stringify({ version: 1, rule: 'What the gates measured.', projects, evidence: ['old/reports/*'] });
  /** @param {string} movedFrom @param {string | null} text the scope of the base */
  const failuresOf = (movedFrom, text) => check({
    changes: movedServer(movedFrom), readBase: (file) => (file === SCOPE_FILE ? text : null),
  }).failures;
  const whole = [
    'shop: 50 % of its changed lines ran (2 of 4), under the minimum of 90 %. Not run: server.js:3-4',
    'shop: 66.66 % of its changed branches ran (2 of 3), under the minimum of 80 %. Not run: server.js:3',
  ];
  assert.deepEqual(failuresOf('old/server.js', scope), []);
  for (const place of ['js/server.js', 'test/server.test.cjs', 'old/test/server.js', 'old/reports/server.js']) {
    assert.deepEqual(failuresOf(place, scope), whole, place);
  }
  assert.deepEqual(failuresOf('old/server.js', null), whole);
  assert.deepEqual(failuresOf('old/server.js', '{}'), whole);
});

test('every run names the code in the fixtures, which nothing measures', () => {
  const projects = { ...PROJECTS, shop: { ...PROJECTS.shop, fixtures: ['test/data/*'] } };
  const texts = {
    [SCOPE_FILE]: JSON.stringify({ version: 1, rule: 'What the gates measure.', projects, evidence: [] }),
    'test/data/prices.cjs': 'prices();\n',
    'test/data/page.html': '<p>One</p>\n',
    'test/data/prices.csv': 'one\n',
  };
  for (const input of [{}, { report: null, noReport: 'the push was verified' }]) {
    assert.deepEqual(check(input, texts).notes.slice(0, 3), [
      EXCLUSIONS[0], 'code in the fixtures of shop, which nothing measures: test/data/page.html, test/data/prices.cjs', EXCLUSIONS[1],
    ]);
  }
});

test('blank lines and comments are no changed lines', () => {
  assert.deepEqual(check({ changes: changesOf({ 'lib/cart.js': [2, 3], 'js/form.js': [1] }) }), UNCHANGED);
});

test('without a report for a reason, the gates that need one say so', () => {
  const noReport = 'nothing that the suites measure changed';
  assert.deepEqual(check({ report: null, noReport, changes: changesOf({ 'js/form.js': [1] }) }), {
    notes: [...EXCLUSIONS, ...['ratchet', 'critical modules', 'diff coverage'].map((gate) => `${gate}: not run: ${noReport}`), UNMEASURED],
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
  const removal = {
    changes: new Map([['js/form.js', { isNew: false, added: new Set(), removed: new Set([1]) }]]),
    readBase: (/** @type {string} */ file) => (file === 'js/form.js' ? 'check();\n' : null),
  };
  assert.deepEqual(check(removal).failures, [`nothing measures js/form.js, where this code of the base changed or is gone: js/form.js:1. ${remedy}`]);
});

test('with a report that does not fit, the check fails and measures nothing', () => {
  assert.deepEqual(check({ report: SERVER + CART }), { notes: [...EXCLUSIONS, UNMEASURED], failures: ['the coverage report leaves out scripts/check.mjs'] });
});

test('what an exclusion registry leaves out counts nowhere, and the report may lack it', () => {
  const exclusion = { kind: 'file', pattern: 'lib/*.js', category: 'composition-root', reason: 'It only joins the others.' };
  const texts = { [SHOP_REGISTRY]: registry('shop', exclusion), [FLOORS_FILE]: floors(50, 66) };
  assert.deepEqual(check({ report: SERVER + CHECK, changes: changesOf({ 'lib/cart.js': [1, 4] }) }, texts), {
    notes: [
      `exclusions of shop: 1 listed in ${SHOP_REGISTRY}`,
      EXCLUSIONS[1],
      'shop: 50 % of its lines ran (2 of 4), floor 50 %',
      'shop: 66.66 % of its branches ran (2 of 3), floor 66 %',
      ...UNCHANGED.notes.slice(4),
    ],
    failures: [],
  });
});

test('a critical module under 100 % fails on every event', () => {
  const texts = { [CRITICAL_FILE]: critical('server.js') };
  for (const event of /** @type {const} */ (['pull_request', 'push', 'workflow_dispatch', 'local'])) {
    assert.deepEqual(check({ event }, texts).failures, [
      'critical module server.js: 50 % of its lines ran (2 of 4), and it needs 100 %. Not run: server.js:3-4',
      'critical module server.js: 66.66 % of its branches ran (2 of 3), and it needs 100 %. Not run: server.js:3',
    ]);
  }
});

test('a listed defensive line stays in the figures of the ratchet, and fails neither the critical modules nor the diff coverage', () => {
  const texts = { [SHOP_REGISTRY]: registry('shop', defensive(3, 'three'), defensive(4, 'four')), [CRITICAL_FILE]: critical('server.js') };
  assert.deepEqual(check({ changes: changesOf({ 'server.js': [2, 3, 4] }) }, texts), {
    notes: [
      `exclusions of shop: 2 listed in ${SHOP_REGISTRY}`,
      EXCLUSIONS[1],
      ...SHOP,
      ...TOOLING,
      'critical module server.js: 100 % of its lines ran (2 of 2)',
      'critical module server.js: 100 % of its branches ran (2 of 2)',
      'shop: 100 % of its changed lines ran (1 of 1), minimum 90 %',
      'shop: 100 % of its changed branches ran (1 of 1), minimum 80 %',
      TOOLING_UNCHANGED,
      UNMEASURED,
    ],
    failures: [],
  });
});

test('a listed defensive line that ran with all of its branches fails', () => {
  assert.deepEqual(check({}, { [SHOP_REGISTRY]: registry('shop', defensive(2, 'two'), defensive(3, 'three')) }).failures, [
    `${SHOP_REGISTRY}: the entry server.js:2 must go, because its line ran with all of its branches`,
  ]);
});

test('with a problem of the scope or of a registry the check fails, and no gate runs, with or without a report', () => {
  const cases = [
    [SCOPE_FILE, '{}', 'coverage-scope.json: version must be 1'],
    [SHOP_REGISTRY, null, `${SHOP_REGISTRY} is missing`],
    [TOOLING_REGISTRY, registry('shop'), `${TOOLING_REGISTRY}: project must be tooling`],
    [CRITICAL_FILE, critical('lib/old.js'), 'critical-modules.json: projects.shop names lib/old.js, and shop measures no such file'],
  ];
  for (const [file, text, problem] of cases) {
    const texts = { [/** @type {string} */ (file)]: text };
    assert.deepEqual(check({}, texts), { notes: [], failures: [problem] });
    assert.deepEqual(check({ report: null, noReport: 'the push was verified' }, texts), { notes: [], failures: [problem] });
  }
});
