// Asks npm's registry what it publishes about each version of a lockfile (design D7 of ci-pipeline). It tries as
// often as npm does, and after the same waits. After the first version without an answer it asks for nothing more,
// because a registry that is down would use up the time of the job.

const REGISTRY = 'https://registry.npmjs.org';
const AT_A_TIME = 12;
const TIME_LIMIT_MS = 10_000;
/** The wait before each try after the first one. */
const WAITS_MS = [10_000, 60_000];
/** The statuses under 500 that npm asks again after. */
const TEMPORARY_STATUSES = [408, 420, 429];

/** @typedef {import('./published-form.mjs').Answer} Answer */
/** @typedef {{ name: string, version: string }} Version of a package */
/** @typedef {{ answer?: Answer, reason?: string, isTemporary?: boolean }} Try its answer, or why it has none and
 *   whether another try can have one */

/**
 * @param {Version} version that the check asked for
 * @param {any} answer
 * @returns {Try}
 */
function judgeAnswer({ name, version }, answer) {
  if (answer?.name !== name) {
    return { reason: 'it is about another package' };
  }
  return answer.version === version ? { answer } : { reason: 'it is about another version' };
}

/**
 * @param {object} tools
 * @param {(address: string, options: { signal: AbortSignal }) => Promise<Response>} tools.fetch
 * @param {(ms: number, signal: AbortSignal) => Promise<unknown>} tools.wait it rejects when the signal aborts
 * @returns {(versions: Version[]) => Promise<{ answers: Map<string, Answer>, failures: string[] }>} asks for them, and
 *   gives the answer of each one, such as ms@2.1.3, and the first one without an answer
 */
export function createRegistryReader({ fetch, wait }) {
  /**
   * @param {Version} version
   * @param {AbortSignal} stop
   * @returns {Promise<Try>}
   */
  const ask = async (version, stop) => {
    const signal = AbortSignal.any([stop, AbortSignal.timeout(TIME_LIMIT_MS)]);
    try {
      const response = await fetch(`${REGISTRY}/${version.name.replace('/', '%2F')}/${version.version}`, { signal });
      const { ok, status } = response;
      return ok
        ? judgeAnswer(version, await response.json())
        : { reason: `status ${status}`, isTemporary: status >= 500 || TEMPORARY_STATUSES.includes(status) };
    } catch (error) {
      // The message of an error can quote the answer, so only its code or its name goes on.
      const { name, cause } = /** @type {Error & { cause?: { code?: string } }} */ (error);
      return { reason: cause?.code ?? name, isTemporary: name !== 'SyntaxError' };
    }
  };

  /**
   * @param {Version} version
   * @param {AbortSignal} stop
   * @returns {Promise<Try>} the first try that settles it, or the last one
   */
  const askAgain = async (version, stop) => {
    let last = await ask(version, stop);
    for (const ms of WAITS_MS) {
      if (!last.isTemporary) {
        break;
      }
      await wait(ms, stop);
      last = await ask(version, stop);
    }
    return last;
  };

  return async (versions) => {
    const answers = new Map();
    /** @type {string[]} */
    const failures = [];
    const stop = new AbortController();
    // The workers share the iterator, so each version goes to one of them.
    const queue = versions.values();
    const work = async () => {
      for (const version of queue) {
        const id = `${version.name}@${version.version}`;
        const { answer, reason } = await askAgain(version, stop.signal);
        if (stop.signal.aborted) {
          return;
        }
        if (answer === undefined) {
          failures.push(`${id}: npm's registry gives no answer that this check can use (${reason})`);
          stop.abort();
          return;
        }
        answers.set(id, answer);
      }
    };
    const workers = Array.from({ length: AT_A_TIME }, () => work().catch((error) => {
      // A wait that the first failure cut short is no failure of its own.
      if (!stop.signal.aborted) {
        throw error;
      }
    }));
    await Promise.all(workers);
    // A response that nobody read would keep the process alive.
    stop.abort();
    return { answers, failures };
  };
}
