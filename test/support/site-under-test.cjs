'use strict';
// The site that an HTTP test drives (design D3 of ci-pipeline): the server of the repository
// under test with new canary values, the double that stands in for both providers, and the scan
// of every response. It ends with its test, and fails it when a rule of the harness was broken.

const fs = require('node:fs');
const path = require('node:path');
const { PROVIDER_VARIABLES, makeCanaries } = require('./canaries.cjs');
const { runPositiveControl } = require('./positive-control.cjs');
const { startProviderDouble } = require('./provider-double.cjs');
const { createRequester, describeResponse } = require('./request-helper.cjs');
const { findCanaries } = require('./scan.cjs');
const { startServer } = require('./server-process.cjs');

const HARNESS_REPOSITORY = path.resolve(__dirname, '..', '..');
const EVIDENCE_FOLDER = path.join(HARNESS_REPOSITORY, 'artifacts', 'http');

/**
 * @typedef {object} SiteOptions
 * @property {readonly string[]} [configured] the provider variables that the server gets; all by default
 * @property {string[]} [apiPaths] the /api/ paths that the test may request; none by default
 * @property {string} [repoRoot] the repository whose server runs; see repositoryUnderTest for the default
 * @property {string} [evidenceFolder] where the list of requests goes; artifacts/http by default
 */

/**
 * @typedef {object} Site
 * @property {string} repoRoot the repository whose server runs
 * @property {Pick<import('./provider-double.cjs').ProviderDouble, 'answer' | 'refuseProviderCalls' | 'calls'>} double
 * @property {Record<string, string>} canaries the value of each configured variable
 * @property {import('./request-helper.cjs').Requester['send']} send sends a request, and scans its response
 * @property {string[]} leaks a copy of the findings so far: one line for each request, variable and place
 */

/** @type {Map<string, Promise<void>>} a repository -> its positive control */
const positiveControls = new Map();
/** @type {Set<string>} the evidence files that this process began */
const begunEvidence = new Set();

/**
 * @param {import('node:test').TestContext} t
 * @returns {string} this repository, or the one that HARNESS_REPO_ROOT names, as for a red run on a worktree
 */
function repositoryUnderTest(t) {
  const named = process.env.HARNESS_REPO_ROOT;
  if (named === undefined) {
    return HARNESS_REPOSITORY;
  }
  t.diagnostic(`HARNESS_REPO_ROOT is set: the server under test is that of ${named}`);
  return named;
}

/**
 * Runs the positive control of a repository, with a double of its own, once per test process.
 * @param {string} repoRoot
 * @returns {Promise<void>} rejects every time when the control failed
 */
function passPositiveControl(repoRoot) {
  const control = positiveControls.get(repoRoot) ?? (async () => {
    const double = await startProviderDouble();
    try {
      await runPositiveControl({ double, repoRoot });
    } finally {
      await double.close();
    }
  })();
  positiveControls.set(repoRoot, control);
  return control;
}

/**
 * Adds the requests of a test to the evidence of its file, which the first test of a run begins.
 * @param {string} folder
 * @param {import('node:test').TestContext} t
 * @param {string[]} exchanges one line for each request
 * @returns {void}
 */
function writeEvidence(folder, t, exchanges) {
  const testFile = path.basename(/** @type {string} */ (t.filePath));
  const file = path.join(folder, `${path.basename(testFile, '.test.cjs')}.md`);
  if (!begunEvidence.has(file)) {
    begunEvidence.add(file);
    fs.mkdirSync(folder, { recursive: true });
    fs.writeFileSync(file, `# Requests of ${testFile}\n`);
  }
  fs.appendFileSync(file, `\n## ${t.fullName}\n\n${exchanges.map((exchange) => `- ${exchange}\n`).join('')}`);
}

/**
 * Runs every step, also after one that fails.
 * @param {(() => void | Promise<void>)[]} steps
 * @returns {Promise<string[]>} the message of each failure
 */
async function runEveryStep(steps) {
  /** @type {string[]} */
  const failures = [];
  for (const step of steps) {
    try {
      await step();
    } catch (error) {
      failures.push(/** @type {Error} */ (error).message);
    }
  }
  return failures;
}

/**
 * Starts the server and the double for one test. Both end with the test, which then fails when a
 * response held a configured value, when the double refused a request, or when the server did not
 * end cleanly. A test that fails, for that or in its body, also prints what the harness knows.
 * @param {import('node:test').TestContext} t
 * @param {SiteOptions} [options]
 * @returns {Promise<Site>}
 */
async function startSite(t, options = {}) {
  const { configured = PROVIDER_VARIABLES, apiPaths = [], evidenceFolder = EVIDENCE_FOLDER } = options;
  const repoRoot = options.repoRoot ?? repositoryUnderTest(t);
  await passPositiveControl(repoRoot);
  const canaries = makeCanaries(configured);
  /** @param {string} text @returns {string} the text, with the name of a variable in place of its value */
  const mask = (text) => Object.entries(canaries).reduce((masked, [name, value]) => masked.replaceAll(value, `<${name}>`), text);
  /** @type {string[]} */
  const exchanges = [];
  /** @type {string[]} */
  const leaks = [];

  const double = await startProviderDouble();
  let server;
  try {
    server = await startServer({ repoRoot, double, providerVariables: canaries });
  } catch (error) {
    await double.close();
    throw error;
  }
  const { stop, origin, describeOutput } = server;
  // One cleanup ends everything, because Node.js skips the cleanups that follow a failed one.
  t.after(async () => {
    const failures = await runEveryStep([stop, double.close, () => writeEvidence(evidenceFolder, t, exchanges)]);
    const refused = double.refused.map(({ method, target, reason }) => mask(`${method} ${target}: ${reason}`));
    const problems = [
      ...(leaks.length > 0 ? [['a response holds a configured value:', ...leaks].join('\n')] : []),
      ...(refused.length > 0 ? [['the double refused a request:', ...refused].join('\n')] : []),
      ...failures,
    ];
    // Node.js drops the error of a cleanup when the body of the test failed, but no diagnostic.
    if (problems.length > 0 || !t.passed) {
      [...problems, `the server under test: ${describeOutput()}`].forEach((line) => t.diagnostic(line));
    }
    if (problems.length > 0) {
      throw new Error(problems.join('\n'));
    }
  });
  // After the cleanup, because a wrong path throws here.
  const requester = createRequester({ serverOrigin: origin, declaredApiPaths: apiPaths });

  return {
    repoRoot,
    // Without reset, so that a test cannot clear the record of the refused requests.
    double: {
      answer: double.answer,
      refuseProviderCalls: double.refuseProviderCalls,
      get calls() {
        return double.calls;
      },
    },
    canaries,
    async send(reference, requestOptions = {}) {
      const response = await requester.send(reference, requestOptions);
      const { method = 'GET' } = requestOptions;
      const target = mask(requester.localPathOf(reference));
      exchanges.push(describeResponse(method, target, response));
      leaks.push(...findCanaries(response, canaries).map(({ name, where }) => `${method} ${target}: ${name} in ${where}`));
      return response;
    },
    get leaks() {
      return [...leaks];
    },
  };
}

module.exports = { startSite };
