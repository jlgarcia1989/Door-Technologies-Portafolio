// Tooling tests of the projects that the coverage gates judge (design D4 of ci-pipeline): what the scope, the
// exclusion registries and the critical modules say together, and the guard that applies them to this
// repository. They prove a gate, so they carry no trace tag.

import test from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { openRepository } from '../trace/trace-repository.mjs';
import { SCOPE_FILE } from './coverage-scope.mjs';
import { CRITICAL_FILE } from './critical-modules.mjs';
import { loadProjects } from './judged-projects.mjs';

const SHOP_REGISTRY = 'coverage-exclusions.json';
const TOOLING_REGISTRY = 'scripts/tooling-exclusions.json';
const SHOP = { include: ['server.js', 'lib/*.js'], tests: [], fixtures: [], exclusions: SHOP_REGISTRY };
const TOOLING = { include: ['scripts/*.mjs'], tests: [], fixtures: [], exclusions: TOOLING_REGISTRY };
const DATA = { kind: 'file', pattern: 'lib/codes.js', category: 'data', reason: 'A list of codes.' };
const DEFENSIVE = {
  kind: 'branch', pattern: 'server.js:2', category: 'defensive-unreachable', reason: 'It is kept.', code: 'stop();', evidence: 'No caller reaches it.',
};

/**
 * @param {string} project
 * @param {object[]} entries
 * @returns {string} the text of an exclusion registry
 */
function registry(project, entries) {
  return JSON.stringify({ version: 1, project, entries });
}

/**
 * @param {string[]} shop
 * @returns {string} the text of the registry of the critical modules
 */
function critical(shop) {
  return JSON.stringify({ version: 1, basis: 'The fixture says so.', projects: { shop } });
}

const TEXTS = Object.freeze({
  [SCOPE_FILE]: JSON.stringify({ version: 1, rule: 'What the gates measure.', projects: { shop: SHOP, tooling: TOOLING }, evidence: [] }),
  'project-structure.json': '{"version":1,"apps":[{"name":"shop"}]}',
  [SHOP_REGISTRY]: registry('shop', [DATA, DEFENSIVE]),
  [TOOLING_REGISTRY]: registry('tooling', []),
  [CRITICAL_FILE]: critical(['server.js']),
  'server.js': 'start();\nstop();\n',
  'lib/codes.js': 'module.exports = { eur: 1 };\n',
  'lib/tax.js': 'taxOf();\n',
  'scripts/check.mjs': 'check();\n',
  'js/form.js': 'send();\n',
});

/**
 * @param {Record<string, string | null>} [changes] the texts to replace, or null to leave the file out
 * @returns {ReturnType<typeof loadProjects>}
 */
function load(changes = {}) {
  /** @type {Record<string, string | null>} */
  const texts = { ...TEXTS, ...changes };
  return loadProjects({ files: Object.keys(texts).filter((file) => texts[file] !== null), read: (file) => texts[file] ?? null });
}

test('a project has the files that its registry leaves in, its defensive lines and its critical modules', () => {
  assert.deepEqual(load(), {
    projects: [
      {
        name: 'shop',
        ...SHOP,
        isApp: true,
        files: ['server.js', 'lib/tax.js'],
        fixtureCode: [],
        exclusionCount: 2,
        defensive: new Map([['server.js', new Set([2])]]),
        critical: ['server.js'],
      },
      {
        name: 'tooling', ...TOOLING, isApp: false, files: ['scripts/check.mjs'], fixtureCode: [], exclusionCount: 0, defensive: new Map(), critical: [],
      },
    ],
    unmeasured: ['js/form.js'],
    problems: [],
  });
});

const UNTRUSTED = [
  ['an invalid scope', { [SCOPE_FILE]: '{}' }, ['coverage-scope.json: version must be 1']],
  ['no exclusion registry', { [TOOLING_REGISTRY]: null }, [`${TOOLING_REGISTRY} is missing`]],
  ['the registry of another project', { [TOOLING_REGISTRY]: TEXTS[SHOP_REGISTRY] }, [`${TOOLING_REGISTRY}: project must be tooling`]],
  ['an entry that no longer fits the files', { 'server.js': 'start();\n\nstop();\n' }, [`${SHOP_REGISTRY}: the entry server.js:2 names no line of a measured file that is: stop();`]],
  ['no registry of the critical modules', { [CRITICAL_FILE]: null }, ['critical-modules.json is missing']],
  ['a critical module that the exclusion registry leaves out', { [CRITICAL_FILE]: critical(['lib/codes.js']) }, ['critical-modules.json: projects.shop names lib/codes.js, and shop measures no such file']],
];

for (const [name, changes, problems] of UNTRUSTED) {
  test(`with ${name} there is a problem, and no project`, () => {
    assert.deepEqual(load(/** @type {Record<string, string | null>} */ (changes)), { projects: [], unmeasured: [], problems });
  });
}

test('the problems of every registry are listed, and one that cannot be read says nothing about the files', () => {
  const hidden = '/* node:coverage ignore next */\ncheck();\n';
  const changes = { 'server.js': `${hidden}stop();\n`, 'scripts/check.mjs': hidden, [SHOP_REGISTRY]: '{', [CRITICAL_FILE]: '{}' };
  assert.deepEqual(load(changes).problems, [
    `${SHOP_REGISTRY} is not valid JSON`,
    `${TOOLING_REGISTRY}: scripts/check.mjs:1 holds an ignore comment, and no inline entry names it`,
    'critical-modules.json: version must be 1',
  ]);
});

test('the registries of this repository have no problem, and the one of the app sits at its root', () => {
  const { projects, problems } = loadProjects(openRepository(fileURLToPath(new URL('../../..', import.meta.url))));
  assert.deepEqual(problems, []);
  assert.deepEqual(projects.map(({ name, exclusions }) => [name, exclusions]), [
    ['landing', 'coverage-exclusions.json'],
    ['tooling', 'scripts/quality/coverage/tooling-coverage-exclusions.json'],
  ]);
});
