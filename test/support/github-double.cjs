'use strict';
// Stands in for GitHub's REST API in the tests of the job selection (design D6 of ci-pipeline), so none of
// them calls GitHub. The answers of a verified push hold the fields that the selection reads, as the API
// gave them for the merges of a public repository on 2026-12-24.

const http = require('node:http');

const REPOSITORY = 'owner/shop';
const HEAD = 'b'.repeat(40);
const TREE = 'c'.repeat(40);

/** @typedef {(response: http.ServerResponse) => void} Respond writes a response, or leaves it unanswered */
/** @typedef {{ path: string, headers: http.IncomingHttpHeaders }} GithubRequest */

/**
 * @typedef {object} VerifiedPush
 * @property {string} pushed the commit that the merge put on main
 * @property {{ merged_at: string | null, base: { ref: string }, head: { sha: string } }} pull its pull request
 * @property {{ tree: { sha: string } }} pushedCommit
 * @property {{ tree: { sha: string } }} mergedCommit the head of the pull request
 * @property {{ id: number, event: string, status: string, head_sha: string, run_started_at: string }[]} runs of
 *   the workflow on that head
 * @property {{ name: string, conclusion: string }[]} jobs of the first run
 * @property {Record<string, unknown>} answers path below the repository -> the answer, which holds the parts
 *   above, so a test that changes a part changes the answer
 */

/**
 * @param {string} [pushed]
 * @returns {VerifiedPush} a push that a pull request brought and proved
 */
function makeVerifiedPush(pushed = 'a'.repeat(40)) {
  const pull = { merged_at: '2026-12-24T15:00:00Z', base: { ref: 'main' }, head: { sha: HEAD } };
  const pushedCommit = { tree: { sha: TREE } };
  const mergedCommit = { tree: { sha: TREE } };
  const runs = [{ id: 7, event: 'pull_request', status: 'completed', head_sha: HEAD, run_started_at: '2026-12-24T14:00:00Z' }];
  const jobs = ['changes', 'landing', 'ci-required'].map((name) => ({ name, conclusion: 'success' }));
  return {
    pushed,
    pull,
    pushedCommit,
    mergedCommit,
    runs,
    jobs,
    answers: {
      [`commits/${pushed}/pulls`]: [pull],
      [`git/commits/${pushed}`]: pushedCommit,
      [`git/commits/${HEAD}`]: mergedCommit,
      [`actions/workflows/ci.yml/runs?event=pull_request&status=completed&head_sha=${HEAD}&per_page=100`]: { workflow_runs: runs },
      'actions/runs/7/jobs?filter=latest&per_page=100': { jobs },
    },
  };
}

/**
 * Starts a server on this machine that answers like the API, until the test ends.
 * @param {Pick<import('node:test').TestContext, 'after'>} t
 * @param {Record<string, unknown | Respond>} answers path below the repository -> what it answers as JSON, or
 *   the function that answers
 * @returns {Promise<{ environment: { GITHUB_API_URL: string, GITHUB_REPOSITORY: string, GH_TOKEN: string },
 *   requests: GithubRequest[] }>} the variables that lead to it, and what it was asked
 */
async function startGithubDouble(t, answers) {
  const root = `/repos/${REPOSITORY}/`;
  /** @type {GithubRequest[]} */
  const requests = [];
  const server = http.createServer(({ url = '', headers }, response) => {
    const path = url.startsWith(root) ? url.slice(root.length) : url;
    requests.push({ path, headers });
    const answer = answers[path];
    if (typeof answer === 'function') {
      answer(response);
      return;
    }
    response.writeHead(answer === undefined ? 404 : 200, { 'content-type': 'application/json; charset=utf-8' });
    response.end(JSON.stringify(answer ?? { message: 'Not Found' }));
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve(undefined)));
  t.after(async () => {
    const closed = new Promise((resolve) => server.close(resolve));
    server.closeAllConnections();
    await closed;
  });
  const { port } = /** @type {import('node:net').AddressInfo} */ (server.address());
  return {
    environment: { GITHUB_API_URL: `http://127.0.0.1:${port}`, GITHUB_REPOSITORY: REPOSITORY, GH_TOKEN: 'not-a-real-token' },
    requests,
  };
}

module.exports = { makeVerifiedPush, startGithubDouble };
