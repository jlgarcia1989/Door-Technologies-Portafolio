// Reads GitHub's REST API for the verified push (design D6 of ci-pipeline). It waits for a limited time, so a
// silent API is an error and not a job that never ends.

const API_VERSION = '2026-03-10';
const TIME_LIMIT_MS = 10_000;

/** @typedef {(path: string) => Promise<any>} ReadApi gives what the API answers to a path below the repository */

/**
 * @param {object} environment the variables of the run
 * @param {string} [environment.GITHUB_API_URL] where the API is
 * @param {string} [environment.GITHUB_REPOSITORY] the owner and the name of the repository
 * @param {string} [environment.GH_TOKEN] a token that can read it
 * @returns {ReadApi} it rejects when there is no answer, or when the answer is an error or no JSON
 */
export function createApiReader({ GITHUB_API_URL, GITHUB_REPOSITORY, GH_TOKEN }) {
  const headers = {
    accept: 'application/vnd.github+json',
    authorization: `Bearer ${GH_TOKEN}`,
    'x-github-api-version': API_VERSION,
  };
  return async (path) => {
    /** @param {string} reason */
    const fail = (reason) => {
      throw new Error(`GET ${path} failed: ${reason}`);
    };
    // The message of an error of fetch can quote the token or the answer, so only its code or its name goes on.
    /** @param {Error & { cause?: { code?: string } }} error */
    const failWith = ({ name, cause }) => fail(cause?.code ?? name);
    const signal = AbortSignal.timeout(TIME_LIMIT_MS);
    const response = await fetch(`${GITHUB_API_URL}/repos/${GITHUB_REPOSITORY}/${path}`, { headers, signal }).catch(failWith);
    if (!response.ok) {
      fail(`status ${response.status}`);
    }
    return response.json().catch(failWith);
  };
}
