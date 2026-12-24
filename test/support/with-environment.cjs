'use strict';
// Changes the environment of the test process for as long as a body runs. A tooling test uses it
// for what the harness reads from there.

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

module.exports = { withEnvironment };
