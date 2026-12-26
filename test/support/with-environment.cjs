'use strict';
// The environment of the test process, changed for as long as a body runs, for what the harness reads from
// there. And the environment of a command that a tooling test starts, without what the run of the tests sets.

/**
 * What a runner of GitHub, the workflow, a proxy or a test runner sets. A test runner that finds
 * NODE_TEST_CONTEXT takes itself for a test file of another run, and runs nothing. FORCE_COLOR puts codes in
 * the output that a test reads.
 */
const SET_FOR_THE_RUN = Object.freeze([
  'GITHUB_ACTIONS', 'GITHUB_SHA', 'GITHUB_OUTPUT', 'GITHUB_STEP_SUMMARY', 'GITHUB_API_URL', 'GITHUB_REPOSITORY',
  'GH_TOKEN', 'EVENT_NAME', 'PR_BASE_SHA', 'PUSH_BEFORE_SHA', 'NODE_USE_ENV_PROXY',
  'NODE_TEST_CONTEXT', 'FORCE_COLOR',
]);

/**
 * @param {Record<string, string | undefined>} variables name -> value, or undefined to unset it
 * @returns {void}
 */
function applyVariables(variables) {
  for (const [name, value] of Object.entries(variables)) {
    if (value === undefined) {
      delete process.env[name];
    } else {
      process.env[name] = value;
    }
  }
}

/**
 * Runs a body with the given variables, and then gives them their earlier values, even when it fails.
 * @template T
 * @param {Record<string, string | undefined>} variables name -> value, or undefined to unset it
 * @param {() => T | Promise<T>} body
 * @returns {Promise<T>} what the body gives
 */
async function withEnvironment(variables, body) {
  const earlier = Object.fromEntries(Object.keys(variables).map((name) => [name, process.env[name]]));
  applyVariables(variables);
  try {
    return await body();
  } finally {
    applyVariables(earlier);
  }
}

/**
 * @param {Record<string, string>} [variables] what the test gives the command
 * @returns {Record<string, string | undefined>} the environment of the command: those variables and the ones of this
 *   process, without what its run sets, because the command would take it for its own run
 */
function environmentOfCommand(variables = {}) {
  const inherited = Object.entries(process.env).filter(([name]) => !SET_FOR_THE_RUN.includes(name));
  return { ...Object.fromEntries(inherited), ...variables };
}

module.exports = { environmentOfCommand, withEnvironment };
