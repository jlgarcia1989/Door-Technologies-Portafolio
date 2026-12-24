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
 * @param {{ name?: string, filePath?: string }} [identity] the name of the test, and its file
 * @returns {FakeTest}
 */
function fakeTest({ name = 'a fake test', filePath = 'fake.test.cjs' } = {}) {
  /** @type {(() => void | Promise<void>)[]} */
  const cleanups = [];
  /** @type {string[]} */
  const diagnostics = [];
  const context = {
    name,
    filePath,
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
