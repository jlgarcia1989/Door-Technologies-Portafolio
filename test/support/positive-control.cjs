'use strict';
// The positive control of design D3 of ci-pipeline. Once per test process, before the first
// server starts, a child with the same kind of environment as the server sends two requests
// through the repository's axios. The double must record exactly those two, or the suite
// stops: the double only sees clients that honor the proxy variables.

const { spawn } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { makeCanaries } = require('./canaries.cjs');
const { buildServerEnvironment } = require('./server-environment.cjs');

const CLIENT = path.join(__dirname, 'positive-control-client.cjs');
const EXPECTED_TARGETS = Object.freeze(['https://positive-control.invalid/', 'http://positive-control.invalid/']);
const TIME_LIMIT_MS = 15000;

/**
 * Runs the client in a new working folder and gives its exit code, or the signal that ended it.
 * @param {string} proxyUrl
 * @param {string} repoRoot
 * @returns {Promise<number | string | null>}
 */
async function runClient(proxyUrl, repoRoot) {
  const workFolder = fs.mkdtempSync(path.join(os.tmpdir(), 'positive-control-'));
  try {
    return await new Promise((resolve, reject) => {
      const child = spawn(process.execPath, [CLIENT, repoRoot], {
        cwd: workFolder,
        env: buildServerEnvironment({ proxyUrl, providerVariables: makeCanaries() }),
        stdio: 'ignore',
        timeout: TIME_LIMIT_MS,
      });
      child.once('error', reject);
      child.once('exit', (code, signal) => resolve(code ?? signal));
    });
  } finally {
    fs.rmSync(workFolder, { recursive: true, force: true });
  }
}

/**
 * Proves that the repository's axios sends its calls to the double, then clears the double.
 * @param {{ double: import('./provider-double.cjs').ProviderDouble, repoRoot: string }} options
 * @returns {Promise<void>} rejects when the control fails, and the suite must stop
 */
async function runPositiveControl({ double, repoRoot }) {
  if (typeof repoRoot !== 'string' || !path.isAbsolute(repoRoot) || !fs.existsSync(path.join(repoRoot, 'package.json'))) {
    throw new Error('the positive control needs the absolute path of a repository with a package.json');
  }
  if (double.calls.length > 0 || double.refused.length > 0) {
    throw new Error('the positive control needs a double with no records');
  }
  const ending = await runClient(double.url, repoRoot);
  const targets = double.refused.map((record) => record.target);
  const providerCalls = double.calls.length;
  const exact = targets.length === EXPECTED_TARGETS.length && EXPECTED_TARGETS.every((target) => targets.includes(target));
  if (ending !== 0 || providerCalls !== 0 || !exact) {
    throw new Error(
      `the positive control failed: the client ended with ${String(ending)}, and the double recorded ` +
        `${providerCalls} provider calls and ${targets.length} other requests, where it expected exactly the two ` +
        "positive-control requests. The repository's axios may not honor the proxy variables, so the suite stops.",
    );
  }
  double.reset();
}

module.exports = { runPositiveControl };
