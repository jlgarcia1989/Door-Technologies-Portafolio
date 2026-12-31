'use strict';
// Stands in for the context of a test in the tooling tests of the support modules. The tooling test
// decides when the context ends, so it can look at what the end leaves behind.

/**
 * @typedef {object} FakeTest
 * @property {import('node:test').TestContext} context what the module under test gets
 * @property {string[]} diagnostics what it told the runner
 * @property {() => Promise<void>} end runs its cleanups in their order, once, as the runner does
 */

/**
 * @param {{ fullName?: string, filePath?: string, passed?: boolean }} [state] the name of the test with
 *   those above it, its file, and whether its body passed, as it did by default
 * @returns {FakeTest}
 */
function fakeTest({ fullName = 'a fake test', filePath = 'fake.test.cjs', passed = true } = {}) {
  /** @type {(() => void | Promise<void>)[]} */
  const cleanups = [];
  /** @type {string[]} */
  const diagnostics = [];
  const context = {
    fullName,
    filePath,
    passed,
    after: (/** @type {() => void | Promise<void>} */ cleanup) => {
      cleanups.push(cleanup);
    },
    diagnostic: (/** @type {string} */ message) => {
      diagnostics.push(message);
    },
  };
  return {
    context: /** @type {import('node:test').TestContext} */ (/** @type {unknown} */ (context)),
    diagnostics,
    async end() {
      for (const cleanup of cleanups.splice(0)) {
        await cleanup();
      }
    },
  };
}

module.exports = { fakeTest };
