// The command that selects the jobs of the workflow (design D6 and D14 of ci-pipeline). Its outputs are one
// for each app, which says whether the job of the app runs, and `verified` with its `verified_reason`, which
// say whether a push needs no suite.
//
// Usage: node scripts/ci/ci-changes.mjs [<absolute path of the repository root>] [--base <commit>]
// Without a path it reads its own repository. In CI the event names the base. A local run compares with
// origin/main, or with --base, and only prints its outputs. It compares commits, so it does not see a change
// that no commit holds yet. It exits with 0, or with 2 when it cannot tell the base or leave its outputs.
//
// It prints how many paths changed and never a path: a runner obeys the commands that it finds in the log, so
// the name of a file could set an output.

import fs from 'node:fs';
import { runCommand } from '../quality/trace/command-line.mjs';
import { InputError } from '../quality/trace/input-error.mjs';
import { findBase } from './base-commit.mjs';
import { createApiReader } from './github-api.mjs';
import { changedPaths, isOfTheApp, selectsLanding } from './job-selection.mjs';
import { verifyPush } from './verified-push.mjs';

const NAME = 'job selection';
const { EVENT_NAME, GITHUB_OUTPUT, GITHUB_SHA = '' } = process.env;

/**
 * Leaves the outputs where the runner reads those of the step.
 * @param {string | undefined} file
 * @param {string[]} outputs
 * @returns {void}
 */
function writeOutputs(file, outputs) {
  if (file === undefined) {
    throw new InputError('GITHUB_OUTPUT is missing, so the workflow cannot read the selection');
  }
  fs.appendFileSync(file, outputs.map((output) => `${output}\n`).join(''));
}

/** @type {import('./verified-push.mjs').Verdict} */
const { isVerified, reason, detail } = EVENT_NAME === 'push'
  ? await verifyPush(GITHUB_SHA, createApiReader(process.env))
  : { isVerified: false, reason: 'not a push' };

process.exitCode = runCommand({
  name: NAME,
  args: process.argv.slice(2),
  options: ['base'],
  run: (_repository, repoRoot, { base }) => {
    const { event, commit } = findBase(repoRoot, process.env, base);
    const paths = changedPaths(repoRoot, commit);
    const outputs = [`landing=${selectsLanding({ event, isVerified, paths })}`, `verified=${isVerified}`, `verified_reason=${reason}`];
    if (event !== 'local') {
      writeOutputs(GITHUB_OUTPUT, outputs);
    }
    console.log(`${NAME}: ${event}, compared with ${commit}.`);
    console.log(`changed paths: ${paths.length}, of the app: ${paths.filter(isOfTheApp).length}`);
    const failures = detail === undefined ? [] : [detail];
    [...failures, ...outputs].forEach((line) => console.log(line));
    return 0;
  },
});
