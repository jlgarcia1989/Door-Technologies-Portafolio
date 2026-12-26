// Tooling tests of the coverage scope (design D4 of ci-pipeline), with one negative control for each of
// its rules, and the guard that applies them to this repository. They prove a gate, so they carry no
// trace tag.

import test from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { openRepository } from '../trace/trace-repository.mjs';
import { SCOPE_FILE, assignSources, findMeasured, loadScope, readScope } from './coverage-scope.mjs';

const MANIFEST = 'project-structure.json';
const PROJECTS = {
  shop: {
    include: ['server.js', 'lib/**/*.js'],
    tests: ['test/**/*.test.cjs'],
    fixtures: [],
    exclusions: 'coverage-exclusions.json',
  },
  tooling: {
    include: ['scripts/**/*.mjs', 'test/support/**/*.cjs'],
    tests: ['scripts/**/*.test.mjs'],
    fixtures: ['test/support/*-fixtures.*'],
    exclusions: 'scripts/tooling-exclusions.json',
  },
};
const SHOP = { name: 'shop', ...PROJECTS.shop };
const TOOLING = { name: 'tooling', ...PROJECTS.tooling };
const EVIDENCE = ['changes/**/reports/**'];
const SCOPE = { projects: [SHOP, TOOLING], evidence: EVIDENCE };
const FILES = [
  'README.md',
  'changes/pay/reports/probe.cjs',
  'lib/cart.js',
  'lib/deep/er/tax.js',
  'scripts/check.mjs',
  'scripts/check.test.mjs',
  'server.js',
  'test/shop.test.cjs',
  'test/support/double.cjs',
  'test/support/double.test.cjs',
  'test/support/shop-fixtures.cjs',
];

/**
 * @param {(value: any) => void} [edit]
 * @returns {string} a valid scope after an edit
 */
function scope(edit = () => {}) {
  const value = structuredClone({ version: 1, rule: 'What the gates measure.', projects: PROJECTS, evidence: EVIDENCE });
  edit(value);
  return JSON.stringify(value);
}

test('a valid scope gives its projects, in its order, and the globs of the evidence', () => {
  assert.deepEqual(readScope(scope()), { ...SCOPE, problems: [] });
});

const INVALID = [
  ['a missing file', null, 'coverage-scope.json is missing'],
  ['text that is not JSON', '{', 'coverage-scope.json is not valid JSON'],
  ['another version', scope((value) => { value.version = 2; }), 'coverage-scope.json: version must be 1'],
  ['no rule', scope((value) => { delete value.rule; }), 'coverage-scope.json: rule must be a non-empty string'],
  ['no projects', scope((value) => { delete value.projects; }), 'coverage-scope.json: projects must be an object with at least one project'],
  ['an empty list of projects', scope((value) => { value.projects = {}; }), 'coverage-scope.json: projects must be an object with at least one project'],
  ['a project that is no object', scope((value) => { value.projects.shop = ['server.js']; }), 'coverage-scope.json: projects.shop must be an object'],
  ['a project without its include globs', scope((value) => { delete value.projects.shop.include; }), 'coverage-scope.json: projects.shop.include must be a list of globs'],
  ['a glob that is no list', scope((value) => { value.projects.shop.tests = 'test/**'; }), 'coverage-scope.json: projects.shop.tests must be a list of globs'],
  ['a glob that is no text', scope((value) => { value.projects.shop.fixtures = [1]; }), 'coverage-scope.json: projects.shop.fixtures must be a list of globs'],
  ['a blank glob', scope((value) => { value.projects.shop.include.push(' '); }), 'coverage-scope.json: projects.shop.include must be a list of globs'],
  ['a project that measures nothing', scope((value) => { value.projects.shop.include = []; }), 'coverage-scope.json: projects.shop.include must not be empty'],
  ['a project without its exclusion registry', scope((value) => { delete value.projects.shop.exclusions; }), 'coverage-scope.json: projects.shop.exclusions must be the path of a registry'],
  ['a blank path of a registry', scope((value) => { value.projects.shop.exclusions = ' '; }), 'coverage-scope.json: projects.shop.exclusions must be the path of a registry'],
  ['a list of registries', scope((value) => { value.projects.shop.exclusions = ['a.json']; }), 'coverage-scope.json: projects.shop.exclusions must be the path of a registry'],
  ['no globs of the evidence', scope((value) => { delete value.evidence; }), 'coverage-scope.json: evidence must be a list of globs'],
  ['a blank glob of the evidence', scope((value) => { value.evidence = ['']; }), 'coverage-scope.json: evidence must be a list of globs'],
  ['an unknown field', scope((value) => { value.projects.shop.exclude = ['lib/tax.js']; }), 'coverage-scope.json: projects.shop has the unknown field exclude'],
];

for (const [name, text, problem] of INVALID) {
  test(`a scope with ${name} has a problem, and gives no project`, () => {
    assert.deepEqual(readScope(/** @type {string | null} */ (text)), { projects: [], evidence: [], problems: [problem] });
  });
}

test('every problem of a scope is listed', () => {
  const text = scope((value) => { value.rule = ''; value.projects = { shop: { notes: '' }, tooling: null }; });
  assert.deepEqual(readScope(text).problems, [
    'coverage-scope.json: rule must be a non-empty string',
    'coverage-scope.json: projects.shop has the unknown field notes',
    'coverage-scope.json: projects.shop.include must be a list of globs',
    'coverage-scope.json: projects.shop.tests must be a list of globs',
    'coverage-scope.json: projects.shop.fixtures must be a list of globs',
    'coverage-scope.json: projects.shop.exclusions must be the path of a registry',
    'coverage-scope.json: projects.tooling must be an object',
  ]);
});

test('the source of a project is what its include globs match, without the tests and the fixtures of any project', () => {
  assert.deepEqual(assignSources(SCOPE, FILES), {
    sources: new Map([
      ['shop', ['lib/cart.js', 'lib/deep/er/tax.js', 'server.js']],
      ['tooling', ['scripts/check.mjs', 'test/support/double.cjs']],
    ]),
    unmeasured: [],
    problems: [],
  });
});

test('code that no project measures is listed, pages included, and evidence is not', () => {
  const code = ['about.HTM', 'index.html', 'js/form.js', 'js/form.JS', 'lib/cart.cjs', 'scripts/check.cts', 'scripts/check.mts', 'scripts/check.ts', 'tool.mjs'];
  const others = ['css/base.css', 'data.json', 'scripts/run.sh', 'changes/archive/old/reports/page.html'];
  assert.deepEqual(assignSources(SCOPE, [...FILES, ...others, ...code]).unmeasured, code);
});

test('evidence is no source of a project, whatever its include globs say', () => {
  const shop = { ...SHOP, include: ['**/*.js', '**/*.cjs'] };
  assert.deepEqual(assignSources({ projects: [shop, TOOLING], evidence: EVIDENCE }, FILES).sources.get('shop'), [
    'lib/cart.js', 'lib/deep/er/tax.js', 'server.js', 'test/support/double.cjs',
  ]);
});

test('a glob that matches nothing is a problem, whatever it lists', () => {
  const shop = { ...SHOP, include: ['server.js', 'app.js'], tests: ['test/**/*.test.cjs', 'e2e/*.test.cjs'], fixtures: ['data/*.cjs'] };
  assert.deepEqual(assignSources({ projects: [shop, TOOLING], evidence: ['old/**'] }, FILES).problems, [
    'coverage-scope.json: the glob app.js of shop matches no source file',
    'coverage-scope.json: the glob e2e/*.test.cjs of shop matches no file',
    'coverage-scope.json: the glob data/*.cjs of shop matches no file',
    'coverage-scope.json: the glob old/** of the evidence matches no file',
  ]);
});

test('an include glob that matches only tests or fixtures measures nothing', () => {
  const shop = { ...SHOP, include: ['test/data/*.cjs', 'test/*.cjs'], fixtures: ['test/data/*'] };
  assert.deepEqual(assignSources({ ...SCOPE, projects: [shop, TOOLING] }, [...FILES, 'test/data/prices.cjs']).problems, [
    'coverage-scope.json: the glob test/data/*.cjs of shop matches no source file',
    'coverage-scope.json: the glob test/*.cjs of shop matches no source file',
  ]);
});

test('a glob tells upper case from lower case, as git and Linux do', () => {
  assert.deepEqual(assignSources({ ...SCOPE, projects: [{ ...SHOP, include: ['Server.js'] }, TOOLING] }, FILES).problems, [
    'coverage-scope.json: the glob Server.js of shop matches no source file',
  ]);
});

test('a test file that no test glob matches is a problem, because npm test never runs it', () => {
  const files = [...FILES, 'js/form.test.js', 'lib/cart.test.cjs', 'scripts/other.test.cjs'];
  assert.deepEqual(assignSources(SCOPE, files).problems, [
    'coverage-scope.json: no test glob matches js/form.test.js',
    'coverage-scope.json: no test glob matches lib/cart.test.cjs',
    'coverage-scope.json: no test glob matches scripts/other.test.cjs',
  ]);
});

test('no list leaves source code out: tests are test files, fixtures sit in a test folder and evidence in a reports folder', () => {
  const files = [...FILES, 'app/test/data.cjs', 'latest/data.cjs', 'reports/probe.cjs', 'my-reports/probe.cjs'];
  const shop = { ...SHOP, tests: ['test/**/*.test.cjs', 'lib/*.js'], fixtures: ['app/test/*', 'latest/*', 'lib/deep/**'] };
  const evidence = [...EVIDENCE, 'reports/*', 'my-reports/*', 'server.js'];
  assert.deepEqual(assignSources({ projects: [shop, TOOLING], evidence }, files).problems, [
    // The three lists took all of the source of the shop.
    'coverage-scope.json: the glob server.js of shop matches no source file',
    'coverage-scope.json: the glob lib/**/*.js of shop matches no source file',
    'coverage-scope.json: a tests glob matches lib/cart.js, which is no test file',
    'coverage-scope.json: a fixtures glob matches lib/deep/er/tax.js, which is in no test folder',
    'coverage-scope.json: a fixtures glob matches latest/data.cjs, which is in no test folder',
    'coverage-scope.json: an evidence glob matches server.js, which is in no reports folder',
    'coverage-scope.json: an evidence glob matches my-reports/probe.cjs, which is in no reports folder',
  ]);
});

test('the measured files of a scope are the source of its projects, and a scope that cannot be read measures none', () => {
  assert.deepEqual(findMeasured(scope(), [...FILES, 'js/form.js']), new Set([
    'lib/cart.js', 'lib/deep/er/tax.js', 'server.js', 'scripts/check.mjs', 'test/support/double.cjs',
  ]));
  assert.deepEqual(findMeasured(scope(), ['lib/old.js', 'old/cart.js']), new Set(['lib/old.js']));
  const wider = scope((value) => { value.projects.shop.include.push('changes/**/*.cjs'); });
  assert.deepEqual(findMeasured(wider, ['changes/pay/reports/probe.cjs', 'changes/pay/total.cjs']), new Set(['changes/pay/total.cjs']));
  assert.deepEqual(findMeasured(null, FILES), new Set());
  assert.deepEqual(findMeasured('{}', FILES), new Set());
});

/**
 * @param {Record<string, string>} changes the text of the scope or of the manifest
 * @returns {import('../trace/trace-repository.mjs').Repository} a shop whose files hold those texts
 */
function shopWith(changes) {
  const texts = { [SCOPE_FILE]: scope(), [MANIFEST]: '{"version":1,"apps":[{"name":"shop"}]}', ...changes };
  return { files: [...FILES, ...Object.keys(texts)], read: (file) => texts[file] ?? null };
}

test('the scope of a repository says which projects are apps of the manifest, and holds their source and their code in fixtures', () => {
  const { files, read } = shopWith({});
  assert.deepEqual(loadScope({ files: [...files, 'js/form.js', 'test/support/shop-fixtures.json'], read }), {
    projects: [
      { ...SHOP, isApp: true, files: ['lib/cart.js', 'lib/deep/er/tax.js', 'server.js'], fixtureCode: [] },
      {
        ...TOOLING, isApp: false, files: ['scripts/check.mjs', 'test/support/double.cjs'], fixtureCode: ['test/support/shop-fixtures.cjs'],
      },
    ],
    unmeasured: ['js/form.js'],
    problems: [],
  });
});

const UNTRUSTED = [
  ['an invalid scope', { [SCOPE_FILE]: '{}' }, 'coverage-scope.json: version must be 1'],
  ['a glob that matches nothing', { [SCOPE_FILE]: scope((value) => { value.projects.shop.include.push('app.js'); }) }, 'coverage-scope.json: the glob app.js of shop matches no source file'],
  ['an app without an entry', { [MANIFEST]: '{"version":1,"apps":[{"name":"shop"},{"name":"admin"}]}' }, 'coverage-scope.json: the app admin of project-structure.json has no entry'],
  ['a manifest that cannot be read', { [MANIFEST]: '{' }, 'project-structure.json is not valid JSON'],
  ['a manifest without a list of apps', { [MANIFEST]: '{"version":1,"apps":{}}' }, 'project-structure.json: apps must be a list of apps with their names'],
  ['a manifest without apps', { [MANIFEST]: '{"version":1,"apps":[]}' }, 'project-structure.json: apps must be a list of apps with their names'],
  ['a manifest whose app has no name', { [MANIFEST]: '{"version":1,"apps":[{"name":"shop"},{"role":"api"}]}' }, 'project-structure.json: apps must be a list of apps with their names'],
  ['a manifest whose app is no object', { [MANIFEST]: '{"version":1,"apps":["shop"]}' }, 'project-structure.json: apps must be a list of apps with their names'],
];

for (const [name, changes, problem] of UNTRUSTED) {
  test(`with ${name}, the scope of a repository has a problem and gives no project`, () => {
    assert.deepEqual(loadScope(shopWith(/** @type {Record<string, string>} */ (changes))), { projects: [], unmeasured: [], problems: [problem] });
  });
}

test('the scope of this repository measures the app and the tooling, and all of its code but the one of the browser', () => {
  const { projects, unmeasured, problems } = loadScope(openRepository(fileURLToPath(new URL('../../..', import.meta.url))));
  assert.deepEqual(problems, []);
  assert.deepEqual(projects.map(({ name, isApp }) => [name, isApp]), [['landing', true], ['tooling', false]]);
  const [landing, tooling] = projects.map(({ files }) => files);
  assert.equal(landing.length, 3);
  assert.ok(landing.includes('server.js'));
  assert.ok(tooling.includes('scripts/quality/coverage/coverage-scope.mjs'));
  assert.ok(tooling.includes('test/support/provider-double.cjs'));
  assert.ok(tooling.includes('scripts/ci/base-commit.mjs'));
  assert.ok(unmeasured.includes('js/main.js'));
  assert.deepEqual(unmeasured.filter((file) => !/^(?:js\/.+\.js|(?:components\/)?[^/]+\.html)$/.test(file)), []);
  assert.deepEqual(projects.map(({ fixtureCode }) => fixtureCode), [[], ['test/support/spec-fixtures.cjs']]);
});
