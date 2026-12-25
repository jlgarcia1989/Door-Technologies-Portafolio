// The command that runs the suites (design D4 of ci-pipeline). npm test holds it as text, and the
// coverage run adds its own flags to it, so both run the same tests in the same way.

// Without the exit, a test that fails while its server runs would keep the run alive. The guard keeps
// .env, server.js and the CV scripts out of every test process (design D3).
const SUITE_FLAGS = ['--test', '--test-force-exit', '--require', './test/support/loads-guard.cjs'];

/** @typedef {import('./coverage-scope.mjs').ProjectScope} ProjectScope */

/**
 * @param {ProjectScope[]} projects
 * @returns {string[]}
 */
function testGlobs(projects) {
  return projects.flatMap(({ tests }) => tests);
}

/**
 * @param {ProjectScope[]} projects
 * @returns {string} the text of the npm script `test`. The quotes keep the globs for Node.js, because
 *   some shells would expand them
 */
export function testCommand(projects) {
  return ['node', ...SUITE_FLAGS, ...testGlobs(projects).map((glob) => `"${glob}"`)].join(' ');
}

/**
 * @param {ProjectScope[]} projects
 * @param {string} reportFile the path of the LCOV report, from the root of the repository
 * @returns {string[]} the arguments of the Node.js process that runs the suites with coverage
 */
export function coverageArguments(projects, reportFile) {
  const included = projects.flatMap(({ include }) => include);
  // Without this list, Node.js leaves out its own one, which holds the whole test/ folder.
  const excluded = [...testGlobs(projects), ...projects.flatMap(({ fixtures }) => fixtures)];
  return [
    ...SUITE_FLAGS,
    '--experimental-test-coverage',
    '--test-coverage-include-all',
    ...included.map((glob) => `--test-coverage-include=${glob}`),
    ...excluded.map((glob) => `--test-coverage-exclude=${glob}`),
    '--test-reporter=spec',
    '--test-reporter-destination=stdout',
    '--test-reporter=lcov',
    `--test-reporter-destination=${reportFile}`,
    ...testGlobs(projects),
  ];
}

/**
 * @param {{ signal: NodeJS.Signals | null, error?: Error }} run one that has no exit code
 * @returns {string} why: it could not start, or a signal ended it. Windows gives an exit code in the place of a signal
 */
export function whyUnfinished({ signal, error }) {
  return error?.message ?? String(signal);
}
