// Tooling tests of the command line of the coverage check (design D4 and D14 of ci-pipeline). Each test runs
// it on a small git repository in a temporary folder, and gives it the variables that tell the base. The
// rules have their own tests in coverage-rules.test.mjs. These tests prove a gate, so they carry no trace
// tag.

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { SCOPE_FILE } from './coverage-scope.mjs';
import { CRITICAL_FILE } from './critical-modules.mjs';
import { REPORT_FILE } from './lcov.mjs';

const require = createRequire(import.meta.url);
const { commitWorkTree, makeRepository, setRef } = require('../../../test/support/fixture-repository.cjs');
const { environmentOfCommand } = require('../../../test/support/with-environment.cjs');

const SCRIPT = fileURLToPath(new URL('./coverage-check.mjs', import.meta.url));
const FLOORS_FILE = 'scripts/quality/coverage/coverage-floors.json';
const PROJECTS = {
  shop: { include: ['server.js'], tests: [], fixtures: [], exclusions: 'shop-exclusions.json' },
  tooling: { include: ['check.mjs'], tests: [], fixtures: [], exclusions: 'tooling-exclusions.json' },
};
const REPORT = [
  'TN:', 'SF:check.mjs', 'BRDA:1,0,0,1', 'DA:1,1', 'end_of_record',
  'SF:server.js', 'BRDA:1,0,0,1', 'BRDA:2,1,0,0', 'DA:1,3', 'DA:2,0', 'DA:3,1', 'end_of_record', '',
].join('\n');

/** @param {string} code @returns {string} a page with an inline script */
const page = (code) => `<p>Shop</p>\n<script>\n${code}\n</script>\n`;

/**
 * @param {import('node:test').TestContext} t
 * @param {number} [lineFloor]
 * @returns {{ root: string, base: string }} the root of a shop with that floor, and its first commit, where
 *   HEAD and origin/main are
 */
function shop(t, lineFloor = 66) {
  const root = makeRepository(t, {
    [SCOPE_FILE]: JSON.stringify({ version: 1, rule: 'What the gates measure.', projects: PROJECTS, evidence: [] }),
    'project-structure.json': '{"version":1,"apps":[{"name":"shop"}]}',
    [FLOORS_FILE]: JSON.stringify({ version: 1, projects: { shop: { line: lineFloor, branch: 50, basis: 'Measured in the fixture.' } } }),
    'shop-exclusions.json': '{"version":1,"project":"shop","entries":[]}',
    'tooling-exclusions.json': '{"version":1,"project":"tooling","entries":[]}',
    [CRITICAL_FILE]: '{"version":1,"basis":"The fixture says so.","projects":{"shop":[]}}',
    '.gitignore': 'artifacts/\n',
    'server.js': 'one\ntwo\nthree\n',
    'check.mjs': 'one\n',
    'js/form.js': 'check();\nsend();\n',
    'index.html': page('open();'),
    [REPORT_FILE]: REPORT,
  }, 'coverage-check-');
  const base = commitWorkTree(root, 'base');
  ['HEAD', 'refs/remotes/origin/main'].forEach((ref) => setRef(root, ref, base));
  return { root, base };
}

/**
 * Writes one file and commits the work tree.
 * @param {string} root
 * @param {string} file
 * @param {string} text
 * @param {...string} parents
 * @returns {string} the commit
 */
function commitFile(root, file, text, ...parents) {
  fs.writeFileSync(path.join(root, file), text);
  return commitWorkTree(root, `${file} is ${text}`, parents);
}

/**
 * @param {string[]} args
 * @param {Record<string, string>} [environment] the variables that tell the base
 * @returns {{ status: number | null, printed: string[], errors: string[] }} the exit code, and the lines of
 *   both outputs
 */
function run(args, environment = {}) {
  const env = environmentOfCommand(environment);
  const { status, stdout, stderr } = spawnSync(process.execPath, [SCRIPT, ...args], { encoding: 'utf8', env, windowsHide: true });
  /** @param {string} text */
  const lines = (text) => text.split('\n').filter((line) => line !== '');
  return { status, printed: lines(stdout), errors: lines(stderr) };
}

const EXCLUSIONS = ['exclusions of shop: 0 listed in shop-exclusions.json', 'exclusions of tooling: 0 listed in tooling-exclusions.json'];
const MEASURED = [
  ...EXCLUSIONS,
  'shop: 66.66 % of its lines ran (2 of 3), floor 66 %',
  'shop: 50 % of its branches ran (1 of 2), floor 50 %',
  'tooling: 100 % of its lines ran (1 of 1), no floor',
  'tooling: 100 % of its branches ran (1 of 1), no floor',
  'minimums of each file of tooling: 1 of 1 reach them',
  'critical modules of shop: none',
];
const TOOLING_UNCHANGED = 'diff coverage of tooling: not run: no measured changed line';
const UNMEASURED = 'unmeasured code: changed in 0 of 2 files';

test('it prints the base and what each gate measured, and exits with 0 on a pass', (t) => {
  const { root, base } = shop(t);
  assert.deepEqual(run([root]), {
    status: 0,
    printed: [
      `coverage check: pass, compared with ${base} (local).`,
      ...MEASURED,
      'diff coverage of shop: not run: no measured changed line',
      TOOLING_UNCHANGED,
      UNMEASURED,
    ],
    errors: [],
  });
});

test('it exits with 1 on a failure, and lists it', (t) => {
  const { root, base } = shop(t, 67);
  const { status, printed, errors } = run([root]);
  assert.equal(status, 1);
  assert.equal(printed[0], `coverage check: fail, compared with ${base} (local).`);
  assert.deepEqual(errors, ['- shop: 66.66 % of its lines ran (2 of 3), under the floor of 67 %']);
});

test('without a report it exits with 1, and says how to write one', (t) => {
  const { root } = shop(t);
  fs.rmSync(path.join(root, REPORT_FILE));
  const { status, printed, errors } = run([root]);
  assert.equal(status, 1);
  assert.deepEqual(printed.slice(1), [...EXCLUSIONS, UNMEASURED]);
  assert.deepEqual(errors, ['- artifacts/coverage/lcov.info is missing: npm run test:coverage writes it']);
});

test('on a pull request it judges what the pull request changed, and not what its base branch gained', (t) => {
  const { root, base } = shop(t);
  const head = commitFile(root, 'server.js', 'uno\ntwo\nthree\n', base);
  fs.writeFileSync(path.join(root, 'server.js'), 'one\ntwo\nthree\n');
  const tip = commitFile(root, 'js/form.js', 'sendAll();\n', base);
  const merge = commitFile(root, 'server.js', 'uno\ntwo\nthree\n', tip, head);
  setRef(root, 'HEAD', merge);
  assert.deepEqual(run([root], { GITHUB_ACTIONS: 'true', EVENT_NAME: 'pull_request', GITHUB_SHA: merge, PR_BASE_SHA: base }), {
    status: 0,
    printed: [
      `coverage check: pass, compared with ${tip} (pull_request).`,
      ...MEASURED,
      'shop: 100 % of its changed lines ran (1 of 1), minimum 90 %',
      'shop: 100 % of its changed branches ran (1 of 1), minimum 80 %',
      TOOLING_UNCHANGED,
      UNMEASURED,
    ],
    errors: [],
  });
});

test('a stacked branch names its parent as the base, and its own changes are judged', (t) => {
  const { root, base } = shop(t);
  fs.writeFileSync(path.join(root, 'index.html'), page('close();'));
  const parent = commitFile(root, 'js/form.js', 'send();\n', base);
  setRef(root, 'HEAD', commitFile(root, 'server.js', 'one\ndos\nthree\n', parent));
  const ofTheBranch = [
    '- shop: 0 % of its changed lines ran (0 of 1), under the minimum of 90 %. Not run: server.js:2',
    '- shop: 0 % of its changed branches ran (0 of 1), under the minimum of 80 %. Not run: server.js:2',
  ];
  const stacked = run([root, '--base', parent]);
  assert.equal(stacked.status, 1);
  assert.equal(stacked.printed[0], `coverage check: fail, compared with ${parent} (local).`);
  assert.deepEqual(stacked.errors, ofTheBranch);
  assert.deepEqual(run([root]).errors, [
    ...ofTheBranch,
    '- nothing measures the changed code index.html:3. The change browser-test-suite measures browser code, and comes before this one',
    '- nothing measures js/form.js, where this code of the base changed or is gone: js/form.js:1. The change browser-test-suite measures browser code, and comes before this one',
  ]);
});

test('code that moves into what the suites measure counts whole, unless the base measured it at its old path', (t) => {
  const { root, base } = shop(t);
  const scope = fs.readFileSync(path.join(root, SCOPE_FILE), 'utf8');
  const unmeasured = commitFile(root, SCOPE_FILE, scope.replace('server.js', 'check.mjs'), base);
  fs.renameSync(path.join(root, 'server.js'), path.join(root, 'app.js'));
  fs.writeFileSync(path.join(root, REPORT_FILE), REPORT.replace('SF:server.js', 'SF:app.js'));
  setRef(root, 'HEAD', commitFile(root, SCOPE_FILE, scope.replace('server.js', 'app.js'), unmeasured));
  assert.deepEqual(run([root, '--base', base]).errors, []);
  assert.deepEqual(run([root, '--base', unmeasured]).errors, [
    '- shop: 66.66 % of its changed lines ran (2 of 3), under the minimum of 90 %. Not run: app.js:2',
    '- shop: 50 % of its changed branches ran (1 of 2), under the minimum of 80 %. Not run: app.js:2',
  ]);
});

test('a change that lowers a floor of the base fails, with or without a report', (t) => {
  const { root } = shop(t);
  const file = path.join(root, FLOORS_FILE);
  fs.writeFileSync(file, fs.readFileSync(file, 'utf8').replace('66', '60'));
  const lowered = '- coverage-floors.json: projects.shop.line went down from 66 to 60. A floor never goes down: only the owner waives one';
  assert.deepEqual(run([root]).errors, [lowered]);
  assert.deepEqual(run([root, '--no-report', 'the push was verified']).errors, [lowered]);
});

test('a manual dispatch runs the diff gates from origin/main, and a push does not run the diff coverage', (t) => {
  const { root, base } = shop(t);
  const head = commitFile(root, 'server.js', 'one\ndos\nthree\n', base);
  setRef(root, 'HEAD', head);
  const dispatch = run([root], { GITHUB_ACTIONS: 'true', EVENT_NAME: 'workflow_dispatch', GITHUB_SHA: head });
  assert.equal(dispatch.status, 1);
  assert.equal(dispatch.printed[0], `coverage check: fail, compared with ${base} (workflow_dispatch).`);
  assert.equal(dispatch.errors.length, 2);
  const push = run([root], { GITHUB_ACTIONS: 'true', EVENT_NAME: 'push', GITHUB_SHA: head, PUSH_BEFORE_SHA: base });
  assert.deepEqual(push, {
    status: 0,
    printed: [
      `coverage check: pass, compared with ${base} (push).`,
      ...MEASURED,
      'diff coverage: not run: the standard asks for it on a pull request',
      UNMEASURED,
    ],
    errors: [],
  });
});

test('with a reason for no report, it says which gates did not run, and does not look at the report', (t) => {
  const { root, base } = shop(t, 67);
  assert.deepEqual(run(['--no-report', 'nothing that the suites measure changed', root]), {
    status: 0,
    printed: [
      `coverage check: pass, compared with ${base} (local).`,
      ...EXCLUSIONS,
      'ratchet: not run: nothing that the suites measure changed',
      'critical modules: not run: nothing that the suites measure changed',
      'diff coverage: not run: nothing that the suites measure changed',
      UNMEASURED,
    ],
    errors: [],
  });
});

test('it exits with 2 on a root, an option or a base that it cannot use', (t) => {
  const { root } = shop(t);
  assert.deepEqual(run(['relative/folder']), { status: 2, printed: [], errors: ['coverage check: relative/folder is not an absolute path'] });
  assert.equal(run([root, '--no-reports', 'x']).status, 2);
  assert.deepEqual(run([root, '--base', 'ghost']), {
    status: 2, printed: [], errors: ['coverage check: local: the base "ghost" names no commit of this clone'],
  });
});
