'use strict';
// The child of the positive control (design D3 of ci-pipeline). It loads the repository's
// axios as server.js does, and sends one https:// and one http:// request to a host that
// never resolves. The test double must record both, which proves that this axios sends its
// calls to the proxy the environment names, the https:// ones through a tunnel, and trusts
// the certificate that it names. It prints nothing.
// Usage: node positive-control-client.cjs <absolute repository root>

const path = require('node:path');
const { createRequire } = require('node:module');

const TARGETS = ['https://positive-control.invalid/', 'http://positive-control.invalid/'];
const REQUEST_TIME_LIMIT_MS = 5000;

/**
 * @param {string} repoRoot
 * @returns {Promise<void>}
 */
async function sendTargets(repoRoot) {
  const axios = createRequire(path.join(repoRoot, 'package.json'))('axios');
  for (const url of TARGETS) {
    try {
      await axios.get(url, { timeout: REQUEST_TIME_LIMIT_MS });
    } catch {
      // The double refuses every request to this host. Its record is what counts.
    }
  }
}

sendTargets(process.argv[2]).catch(() => {
  process.exitCode = 1;
});
