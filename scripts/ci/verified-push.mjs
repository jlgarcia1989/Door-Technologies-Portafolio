// Whether a push to main needs no suite (design D6 and D14 of ci-pipeline): the pull request that brought it
// already proved the same files. It reads GitHub's API through the given function, because the branch of the
// pull request is deleted after the merge. Anything that it cannot read or prove runs the suites.
//
// Only a run that judged the change against main has a job called ci-required. Any other run, such as the one of
// a pull request that was stacked on another then, verifies nothing.
//
// A limit: the run of the pull request tested its head, merged into the tip that main had then. Those are the
// files of the head when the head holds that tip, which a strict required check asks for.

import { FULL_SHA } from './base-commit.mjs';

/** @typedef {import('./github-api.mjs').ReadApi} ReadApi */
/** @typedef {{ event: string, status: string, head_sha: string, run_started_at: string, id: number }} Run */

/**
 * @typedef {object} Verdict
 * @property {boolean} isVerified
 * @property {string} reason one of a few fixed texts
 * @property {string} [detail] what failed in the API
 */

/**
 * @param {string} commit
 * @param {ReadApi} readApi
 * @returns {Promise<string>} the SHA of its tree
 */
async function treeOf(commit, readApi) {
  const { tree } = await readApi(`git/commits/${commit}`);
  if (!FULL_SHA.test(tree.sha)) {
    throw new Error(`the commit ${commit} names no tree`);
  }
  return tree.sha;
}

/**
 * @param {string} head
 * @param {ReadApi} readApi
 * @returns {Promise<Run | undefined>} the last run to start of those that a pull request started on that
 *   commit and that ended. A run that somebody starts again has a new start
 */
async function latestRunOn(head, readApi) {
  const { workflow_runs: runs } = await readApi(
    `actions/workflows/ci.yml/runs?event=pull_request&status=completed&head_sha=${head}&per_page=100`,
  );
  return runs
    .filter((/** @type {Run} */ run) => run.event === 'pull_request' && run.status === 'completed' && run.head_sha === head)
    .sort((/** @type {Run} */ a, /** @type {Run} */ b) => Date.parse(b.run_started_at) - Date.parse(a.run_started_at))[0];
}

/**
 * @param {string} pushed
 * @param {ReadApi} readApi
 * @returns {Promise<Verdict>}
 */
async function judge(pushed, readApi) {
  /** @type {{ merged_at: string | null, base: { ref: string }, head: { sha: string } }[]} */
  const pulls = await readApi(`commits/${pushed}/pulls`);
  const merged = pulls.find(({ merged_at: mergedAt, base }) => typeof mergedAt === 'string' && base.ref === 'main');
  if (merged === undefined) {
    return { isVerified: false, reason: 'no pull request brought the commit into main' };
  }
  const head = merged.head.sha;
  if ((await treeOf(pushed, readApi)) !== (await treeOf(head, readApi))) {
    return { isVerified: false, reason: 'the files differ from those of the head of the pull request' };
  }
  const run = await latestRunOn(head, readApi);
  if (run === undefined) {
    return { isVerified: false, reason: 'no run of the pull request completed on its head' };
  }
  /** @type {{ jobs: { name: string, conclusion: string | null }[] }} */
  const { jobs } = await readApi(`actions/runs/${run.id}/jobs?filter=latest&per_page=100`);
  if (jobs.find(({ name }) => name === 'ci-required')?.conclusion !== 'success') {
    return { isVerified: false, reason: 'the latest run of the pull request did not pass ci-required' };
  }
  return { isVerified: true, reason: 'the merged pull request passed ci-required with the same files' };
}

/**
 * @param {string} pushed the full SHA of the commit that main holds after the push
 * @param {ReadApi} readApi
 * @returns {Promise<Verdict>} it never rejects: an API that fails verifies nothing
 */
export async function verifyPush(pushed, readApi) {
  try {
    return await judge(pushed, readApi);
  } catch (error) {
    return { isVerified: false, reason: 'the API gave no usable answer', detail: /** @type {Error} */ (error).message };
  }
}
