'use strict';
// The loads guard of design D3 of ci-pipeline. Every test process loads it with --require (the
// npm test script). From then on, resolving dotenv, server.js or a CV script throws before
// anything loads, for require and import alike. So no test process can read a .env file, run
// the server in its own process, or start a CV script, which starts its work as soon as it
// loads. The server and its fakes run in child processes, which do not inherit this guard.

const path = require('node:path');
const { registerHooks } = require('node:module');
const { fileURLToPath } = require('node:url');

const REPO_ROOT = path.resolve(__dirname, '..', '..');
const DOTENV_FOLDER = /(?:^|\/)node_modules\/dotenv\//;
const CV_SCRIPT_REASON = 'a CV script starts its work, with real services, as soon as it loads';
/** Files of the repository that no test process may load, with the reason. */
const FORBIDDEN_FILES = Object.freeze([
  ['server.js', 'server.js runs only in its own process, through the harness'],
  ['scripts/scrape-to-airtable.js', CV_SCRIPT_REASON],
  ['scripts/generate-pdf.js', CV_SCRIPT_REASON],
]);

/**
 * @param {string} file a path
 * @returns {string} the path with forward slashes, in lower case on Windows, which ignores case
 */
function comparable(file) {
  const forward = file.split(path.sep).join('/');
  return process.platform === 'win32' ? forward.toLowerCase() : forward;
}

/**
 * Says why a test process may not load a module, when it may not.
 * @param {string} url the module's resolved URL
 * @returns {string | undefined} the reason, or undefined when the module is allowed
 */
function forbiddenReason(url) {
  if (typeof url !== 'string' || !url.startsWith('file:')) {
    return undefined;
  }
  const file = comparable(fileURLToPath(url));
  if (DOTENV_FOLDER.test(file)) {
    return 'dotenv would read a .env file into the test process';
  }
  const root = comparable(REPO_ROOT);
  const match = FORBIDDEN_FILES.find(([relative]) => file === `${root}/${comparable(relative)}`);
  return match === undefined ? undefined : match[1];
}

registerHooks({
  resolve(specifier, context, nextResolve) {
    const resolved = nextResolve(specifier, context);
    const reason = forbiddenReason(resolved.url);
    if (reason !== undefined) {
      throw new Error(`a test process must not load ${specifier}: ${reason}`);
    }
    return resolved;
  },
});

module.exports = { forbiddenReason };
