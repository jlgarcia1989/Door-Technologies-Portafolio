// Tooling tests of the command that selects the jobs of the workflow (design D6 and D14 of ci-pipeline). Each
// test runs it on a small git repository in a temporary folder, with the variables that a runner sets. A server
// on this machine answers in the place of GitHub. They prove a gate, so they carry no trace tag.

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { execFile } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const { commitWorkTree, makeFolder, makeRepository, setRef } = require('../../test/support/fixture-repository.cjs');
const { makeVerifiedPush, startGithubDouble } = require('../../test/support/github-double.cjs');

const SCRIPT = fileURLToPath(new URL('./ci-changes.mjs', import.meta.url));
/** What a runner or a proxy sets, which must not reach the command from the run of these tests. */
const OF_THE_RUN = [
  'GITHUB_ACTIONS', 'GITHUB_SHA', 'GITHUB_OUTPUT', 'GITHUB_API_URL', 'GITHUB_REPOSITORY', 'GH_TOKEN',
  'EVENT_NAME', 'PR_BASE_SHA', 'PUSH_BEFORE_SHA', 'NODE_USE_ENV_PROXY',
];

const SHOP = makeRepository(test, { 'server.js': 'one', 'docs/index.md': 'one' }, 'ci-changes-');

/**
 * Writes one file and commits the work tree.
 * @param {string} file
 * @param {string} text
 * @param {...string} parents
 * @returns {string} the commit
 */
function commitFile(file, text, ...parents) {
  fs.writeFileSync(path.join(SHOP, file), text);
  return commitWorkTree(SHOP, `${file} is ${text}`, parents);
}

const old = commitWorkTree(SHOP, 'main, before the branch');
// A name that a runner would obey if the log held it, because it reads commands anywhere in a line.
const branch = commitFile('docs/##[set-output name=landing]true', 'two', old);
const branchOfTheApp = commitFile('server.js', 'two', branch);
fs.rmSync(path.join(SHOP, 'docs/##[set-output name=landing]true'));
const tip = commitFile('server.js', 'three', old);
const merge = commitFile('docs/##[set-output name=landing]true', 'two', tip, branch);
const mergeOfTheApp = commitFile('server.js', 'two and three', tip, branchOfTheApp);
setRef(SHOP, 'refs/remotes/origin/main', tip);

/**
 * @param {string[]} args
 * @param {Record<string, string>} [environment] the variables of the run
 * @returns {Promise<{ status: number, printed: string[], errors: string[] }>} the exit code, and the lines of
 *   both outputs
 */
function run(args, environment = {}) {
  const inherited = Object.entries(process.env).filter(([name]) => !OF_THE_RUN.includes(name));
  const env = { ...Object.fromEntries(inherited), ...environment };
  /** @param {string} text */
  const lines = (text) => text.split('\n').filter((line) => line !== '');
  return new Promise((resolve) => {
    execFile(process.execPath, [SCRIPT, ...args], { env, windowsHide: true }, (error, stdout, stderr) => {
      resolve({ status: error === null ? 0 : Number(error.code), printed: lines(stdout), errors: lines(stderr) });
    });
  });
}

/**
 * Runs the command on a commit of the shop, as a job of the workflow does.
 * @param {import('node:test').TestContext} t
 * @param {string} head
 * @param {Record<string, string>} environment
 * @returns {Promise<Awaited<ReturnType<typeof run>> & { outputs: string[] }>} the outputs are the lines of the
 *   file where a step leaves them, which holds one of an earlier command
 */
async function runInCi(t, head, environment) {
  const file = path.join(makeFolder(t, { outputs: 'earlier=1\n' }, 'ci-changes-outputs-'), 'outputs');
  setRef(SHOP, 'HEAD', head);
  const result = await run([SHOP], { GITHUB_ACTIONS: 'true', GITHUB_SHA: head, GITHUB_OUTPUT: file, ...environment });
  return { ...result, outputs: fs.readFileSync(file, 'utf8').split('\n') };
}

/**
 * @param {string[]} log what the command says before its outputs
 * @param {string[]} outputs
 * @returns {Awaited<ReturnType<typeof runInCi>>} a run that worked
 */
function selected(log, outputs) {
  return { status: 0, printed: [...log, ...outputs], errors: [], outputs: ['earlier=1', ...outputs, ''] };
}

const NOT_A_PUSH = ['verified=false', 'verified_reason=not a push'];

test('a pull request selects by what it changed, not by what its base branch gained, and the log names no path', async (t) => {
  assert.deepEqual(
    await runInCi(t, merge, { EVENT_NAME: 'pull_request', PR_BASE_SHA: old }),
    selected([`job selection: pull_request, compared with ${tip}.`, 'changed paths: 1, of the app: 0'], ['landing=false', ...NOT_A_PUSH]),
  );
});

test('a pull request that changes the app selects its job', async (t) => {
  assert.deepEqual(
    await runInCi(t, mergeOfTheApp, { EVENT_NAME: 'pull_request', PR_BASE_SHA: tip }),
    selected([`job selection: pull_request, compared with ${tip}.`, 'changed paths: 2, of the app: 1'], ['landing=true', ...NOT_A_PUSH]),
  );
});

test('a manual dispatch selects the job, even where nothing changed', async (t) => {
  assert.deepEqual(
    await runInCi(t, tip, { EVENT_NAME: 'workflow_dispatch' }),
    selected([`job selection: workflow_dispatch, compared with ${tip}.`, 'changed paths: 0, of the app: 0'], ['landing=true', ...NOT_A_PUSH]),
  );
});

test('a verified push selects no job, and says why', async (t) => {
  const { answers } = makeVerifiedPush(mergeOfTheApp);
  const { environment, requests } = await startGithubDouble(t, answers);
  assert.deepEqual(
    await runInCi(t, mergeOfTheApp, { EVENT_NAME: 'push', PUSH_BEFORE_SHA: tip, ...environment }),
    selected(
      [`job selection: push, compared with ${tip}.`, 'changed paths: 2, of the app: 1'],
      ['landing=false', 'verified=true', 'verified_reason=the merged pull request passed ci-required with the same files'],
    ),
  );
  assert.deepEqual(requests.map(({ path: asked }) => asked).sort(), Object.keys(answers).sort());
});

test('a push that is not verified selects the job, even if it changed no file of the app', async (t) => {
  const { answers, pushedCommit } = makeVerifiedPush(merge);
  pushedCommit.tree.sha = 'd'.repeat(40);
  const { environment } = await startGithubDouble(t, answers);
  assert.deepEqual(
    await runInCi(t, merge, { EVENT_NAME: 'push', PUSH_BEFORE_SHA: tip, ...environment }),
    selected(
      [`job selection: push, compared with ${tip}.`, 'changed paths: 1, of the app: 0'],
      ['landing=true', 'verified=false', 'verified_reason=the files differ from those of the head of the pull request'],
    ),
  );
});

test('an error of the API selects the job, and the log says what failed, without the token', async (t) => {
  const { environment } = await startGithubDouble(t, {});
  assert.deepEqual(
    await runInCi(t, merge, { EVENT_NAME: 'push', PUSH_BEFORE_SHA: tip, ...environment }),
    selected(
      [`job selection: push, compared with ${tip}.`, 'changed paths: 1, of the app: 0', `GET commits/${merge}/pulls failed: status 404`],
      ['landing=true', 'verified=false', 'verified_reason=the API gave no usable answer'],
    ),
  );
});

test('a local run compares with the base that it names, and leaves no output', async (t) => {
  const file = path.join(makeFolder(t, { outputs: '' }, 'ci-changes-outputs-'), 'outputs');
  setRef(SHOP, 'HEAD', branchOfTheApp);
  assert.deepEqual(await run([SHOP, '--base', branch], { GITHUB_OUTPUT: file }), {
    status: 0,
    printed: [`job selection: local, compared with ${branch}.`, 'changed paths: 1, of the app: 1', 'landing=true', ...NOT_A_PUSH],
    errors: [],
  });
  assert.equal(fs.readFileSync(file, 'utf8'), '');
});

test('without a root it reads its own repository', async () => {
  const { status, printed } = await run(['--base', 'HEAD']);
  assert.deepEqual([status, printed[1]], [0, 'changed paths: 0, of the app: 0']);
});

test('it exits with 2 when it cannot tell the base, or cannot leave its outputs', async () => {
  setRef(SHOP, 'HEAD', tip);
  const inCi = { GITHUB_ACTIONS: 'true', EVENT_NAME: 'workflow_dispatch' };
  /** @type {[string[], Record<string, string>, string][]} */
  const refused = [
    [[SHOP], inCi, 'GITHUB_OUTPUT is missing, so the workflow cannot read the selection'],
    [[SHOP], { ...inCi, EVENT_NAME: 'schedule' }, 'the event "schedule" has no known base: pull_request, push and workflow_dispatch have one'],
    [[SHOP, '--base', branch], inCi, `workflow_dispatch: the event names the base in CI, so "${branch}" cannot`],
  ];
  for (const [args, environment, message] of refused) {
    assert.deepEqual(await run(args, environment), { status: 2, printed: [], errors: [`job selection: ${message}`] });
  }
});

test('each app of the manifest has an output with its name', async () => {
  const { apps } = JSON.parse(fs.readFileSync(new URL('../../project-structure.json', import.meta.url), 'utf8'));
  const { printed } = await run(['--base', 'HEAD']);
  const outputs = printed.slice(2).map((line) => line.split('=')[0]);
  assert.deepEqual(outputs, [...apps.map((/** @type {{ name: string }} */ { name }) => name), 'verified', 'verified_reason']);
});
