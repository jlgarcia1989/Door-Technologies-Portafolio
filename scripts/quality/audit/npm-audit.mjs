// Runs `npm audit` for the gate (design D8 of ci-pipeline). A setting of the machine or of the environment can
// hide an advisory: with `offline`, npm asks nobody and reports none. So the command line, which wins over both,
// names each setting that chooses what npm asks and where. The gate accepts no .npmrc in the repository, because
// one can also change how npm runs (npm-files.mjs).

import { spawnSync } from 'node:child_process';

const FIXED_OPTIONS = [
  '--json',
  '--package-lock',
  '--no-offline',
  '--registry=https://registry.npmjs.org/',
  '--include=optional',
  '--include=peer',
];
const SCOPE_OPTIONS = { all: '--include=dev', runtime: '--omit=dev' };
/** A report has no limit of its own, and one that is cut is no JSON. */
const MOST_OUTPUT = 64 * 1024 * 1024;

/**
 * Audits the locked versions of a repository. What npm says about its own failures goes to the error output.
 * @param {string} npmCli the path of npm's own script
 * @param {string} repoRoot
 * @param {keyof typeof SCOPE_OPTIONS} scope every package, or those that the app needs to run
 * @returns {string} what npm printed. Its exit code says nothing more: it is 1 for advisories and for errors
 */
export function runNpmAudit(npmCli, repoRoot, scope) {
  return spawnSync(process.execPath, [npmCli, 'audit', ...FIXED_OPTIONS, SCOPE_OPTIONS[scope]], {
    cwd: repoRoot,
    encoding: 'utf8',
    maxBuffer: MOST_OUTPUT,
    stdio: ['ignore', 'pipe', 'inherit'],
    windowsHide: true,
  }).stdout;
}
