// Tooling tests of the rule that selects the job of the app (design D6 of ci-pipeline). They prove a gate, so
// they carry no trace tag.

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { runGit } from '../quality/trace/git-command.mjs';
import { changedPaths, isOfTheApp, selectsLanding } from './job-selection.mjs';

const require = createRequire(import.meta.url);
const { commitWorkTree, makeRepository, setRef } = require('../../test/support/fixture-repository.cjs');
const { collectInventory } = require('../../test/support/inventory.cjs');

const REPO_ROOT = fileURLToPath(new URL('../..', import.meta.url));

/** @type {Record<string, string[]>} class of files -> some of its paths */
const OF_THE_APP = {
  'the server': ['server.js'],
  'a file of the site': [
    'index.html', 'components/header.html', 'css/base.css', 'js/services/email-service.js', 'assets/cv.pdf', 'robots.txt', 'sitemap.xml',
  ],
  'a script': ['scripts/generate-pdf.js', 'scripts/ci/ci-changes.mjs', 'scripts/quality/trace/trace-check.mjs'],
  'a test': ['test/provider-failures.test.cjs', 'test/support/inventory.cjs'],
  'a registry': [
    'coverage-exclusions.json', 'project-structure.json', 'scripts/quality/audit/audit-baseline.json',
    'scripts/quality/coverage/coverage-floors.json', 'scripts/quality/coverage/coverage-scope.json',
    'scripts/quality/coverage/tooling-coverage-exclusions.json', 'scripts/quality/trace/trace-floors.json',
  ],
  'a package file': ['package.json', 'package-lock.json', '.npmrc'],
  'the version of Node.js': ['.nvmrc'],
  'the workflow or an action': ['.github/workflows/ci.yml', '.github/actions/setup/action.yml'],
  'a path that no rule names': ['.gitattributes', 'tsconfig.json', 'locales/es.json', 'a name with spaces', 'año.txt'],
  'a path that only looks like one outside the app': [
    'docs', 'docs.html', 'documents/x.txt', 'Docs/x.txt', 'js/docs/x.js', 'assets/README.md', 'README.md.js', 'readme_md',
    'css/LICENSE', 'LICENSE.js', 'xagents/x', 'xclaude/x', '.github/CODEOWNERS', '.github/dependabot.yml.js', '.github/dependabot_yml',
    '.github/pull_request_template_md', 'x/.github/dependabot.yml', 'xgithub/dependabot.yml',
  ],
};

/** @type {Record<string, string[]>} class of files -> some of its paths */
const OUTSIDE_THE_APP = {
  documentation: ['docs/standards/development-guide.md', 'docs/reference/api-spec.yml'],
  'a specification': ['openspec/config.yaml', 'openspec/changes/ci-pipeline/tasks.md'],
  'an artifact of the agents': ['ai-specs/agents/software-architect.md', '.agents/skills/openspec-propose/SKILL.md', '.claude/settings.json'],
  'a document or the licence at the root': ['README.md', 'AGENTS.md', 'LICENSE'],
  'a file that only GitHub reads': ['.github/dependabot.yml', '.github/pull_request_template.md'],
};

for (const [isExpected, classes] of /** @type {const} */ ([[true, OF_THE_APP], [false, OUTSIDE_THE_APP]])) {
  for (const [name, files] of Object.entries(classes)) {
    test(`${name} is ${isExpected ? '' : 'not '}of the app`, () => {
      assert.deepEqual(files.filter((file) => isOfTheApp(file) !== isExpected), []);
    });
  }
}

test('every file that the site shows is of the app', () => {
  // What else the inventory finds, such as a missing file, is for the HTTP tests to judge.
  const { files } = collectInventory({ repoRoot: REPO_ROOT, owned: { knownMissing: {}, notUrls: {}, runtimeReferences: {} } });
  const shown = files.map(({ file }) => file);
  assert.ok(shown.includes('index.html') && shown.includes('css/variables.css'));
  assert.deepEqual(shown.filter((file) => !isOfTheApp(file)), []);
});

test('git tracks only plain files', () => {
  // Through a link of the app to a file of docs/, a change of that file would change the app and run no suite.
  const entries = runGit(REPO_ROOT, ['ls-files', '-z', '--stage']).split('\0').filter((entry) => entry !== '');
  assert.ok(entries.some((entry) => entry.endsWith('\tserver.js')));
  assert.deepEqual(entries.filter((entry) => !/^100(?:644|755) /.test(entry)), []);
});

test('the changed files are those that the commits changed, with both names of one that moved', (t) => {
  const root = makeRepository(t, {
    'changed.txt': 'old', 'css/an old name.css': 'the same text', 'deleted.txt': 'x', 'kept.txt': 'x',
  }, 'job-selection-');
  const base = commitWorkTree(root, 'base');
  fs.rmSync(path.join(root, 'deleted.txt'));
  fs.renameSync(path.join(root, 'css/an old name.css'), path.join(root, 'css/año.css'));
  fs.writeFileSync(path.join(root, 'changed.txt'), 'new');
  fs.writeFileSync(path.join(root, 'new.txt'), 'x');
  const head = commitWorkTree(root, 'head', [base]);
  setRef(root, 'HEAD', head);
  fs.writeFileSync(path.join(root, 'kept.txt'), 'changed, and in no commit yet');
  assert.deepEqual(changedPaths(root, base), ['changed.txt', 'css/an old name.css', 'css/año.css', 'deleted.txt', 'new.txt']);
  assert.deepEqual(changedPaths(root, head), []);
});

const APP = ['docs/index.md', 'server.js'];
const NO_APP = ['docs/index.md', 'README.md'];

/** @type {[string, Parameters<typeof selectsLanding>[0], boolean][]} */
const RUNS = [
  ['a pull request that changes the app runs its job', { event: 'pull_request', isVerified: false, paths: APP }, true],
  ['a pull request that changes no file of the app does not run it', { event: 'pull_request', isVerified: false, paths: NO_APP }, false],
  ['a pull request that changes nothing does not run it', { event: 'pull_request', isVerified: false, paths: [] }, false],
  ['a local run selects as a pull request does, with the app', { event: 'local', isVerified: false, paths: APP }, true],
  ['a local run selects as a pull request does, without the app', { event: 'local', isVerified: false, paths: NO_APP }, false],
  ['a manual dispatch runs it, whatever changed', { event: 'workflow_dispatch', isVerified: false, paths: [] }, true],
  ['a push that is not verified runs it, whatever changed', { event: 'push', isVerified: false, paths: NO_APP }, true],
  ['a verified push does not run it, whatever changed', { event: 'push', isVerified: true, paths: APP }, false],
];

for (const [name, run, isExpected] of RUNS) {
  test(name, () => {
    assert.equal(selectsLanding(run), isExpected);
  });
}
