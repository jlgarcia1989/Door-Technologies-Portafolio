'use strict';
// The engine of the mutation checks of the gates (tasks 6.1 on of ci-pipeline). A check gives it the
// files that its tests need, and the mutations of each file with the test files that guard it.
//
// It creates the work folder, which must not exist yet, with one git repository for each worker, copied
// from the files that git tracks or would track, so never from .env. Then it applies one mutation at a
// time to one file, and runs the guarding tests until one fails. Every test file must pass before, the
// text of each mutation must occur exactly once in its file, and a mutated file must still parse. The
// tests make their temporary folders inside the work folder, because a mutated file may leave some
// behind. The work folder is removed at the end, even when the check stops early, and nothing else is.
//
// It exits with 0 when every mutation is caught, 1 when one survives, and 2 when it cannot run. Frozen
// evidence: no later change runs it.

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync, spawn } = require('node:child_process');

const RUN_FLAGS = ['--test', '--test-force-exit', '--require', './test/support/loads-guard.cjs'];
const RUN_LIMIT_MS = 60000;
const WORKERS = Math.min(6, Math.max(1, os.availableParallelism() - 2));

/**
 * @typedef {object} MutatedFile
 * @property {string[]} tests the test files that guard it, the fastest or closest first
 * @property {[string, string, string][]} mutations name, the exact text, its replacement
 */

/**
 * @typedef {object} MutationCheck
 * @property {string} name the file name of the check
 * @property {string[]} copied the paths that its tests need, from the root of the repository
 * @property {Record<string, MutatedFile>} files path -> its mutations
 */

/** @typedef {{ file: string, name: string, tests: string[], original: string, mutated: string }} Mutation */
/** @typedef {{ status: number | null, pass: number, fail: number, cancelled: number }} Run */

/** A reason to stop the check, which exits with 2 once its work folder is removed. */
class Stopped extends Error {}

/**
 * Whether `child` is `parent` itself or a path inside it.
 * @param {string} parent
 * @param {string} child
 * @returns {boolean}
 */
function isInside(parent, child) {
  const relative = path.relative(parent, child);
  return relative === '' || (relative !== '..' && !relative.startsWith(`..${path.sep}`) && !path.isAbsolute(relative));
}

/**
 * @param {string} name the file name of the check
 * @param {string[]} args
 * @returns {{ repoRoot: string, work: string }}
 */
function readArguments(name, args) {
  if (args.length !== 2) {
    throw new Stopped(`usage: node ${name} <repository root> <new work folder outside the repository>`);
  }
  const [repoRoot, work] = args.map((argument) => path.resolve(argument));
  if (isInside(repoRoot, work) || isInside(work, repoRoot)) {
    throw new Stopped('the work folder must be outside the repository, and must not hold it');
  }
  if (fs.lstatSync(work, { throwIfNoEntry: false }) !== undefined) {
    throw new Stopped('the work folder must not exist yet: the check creates it, and removes it at the end');
  }
  return { repoRoot, work };
}

/**
 * @param {string} copy
 * @returns {string} the folder next to it for the temporary files of its tests
 */
const temporaryOf = (copy) => `${copy}-temporary`;

/**
 * @param {string} copy the folder where it runs
 * @param {string[]} args
 * @returns {Promise<{ status: number | null, output: string }>}
 */
function runNode(copy, args) {
  const [TEMP, TMP, TMPDIR] = Array(3).fill(temporaryOf(copy));
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, args, {
      cwd: copy, env: { ...process.env, TEMP, TMP, TMPDIR }, stdio: ['ignore', 'pipe', 'ignore'], timeout: RUN_LIMIT_MS, windowsHide: true,
    });
    let output = '';
    child.stdout.setEncoding('utf8').on('data', (chunk) => {
      output += chunk;
    });
    child.on('error', reject);
    child.on('close', (status) => resolve({ status, output }));
  });
}

/**
 * @param {string} copy
 * @param {string} testFile
 * @returns {Promise<Run>}
 */
async function runTests(copy, testFile) {
  const { status, output } = await runNode(copy, [...RUN_FLAGS, testFile]);
  /** @param {string} name */
  const count = (name) => Number((new RegExp(`^ℹ ${name} (\\d+)$`, 'm').exec(output) ?? [])[1] ?? Number.NaN);
  return { status, pass: count('pass'), fail: count('fail'), cancelled: count('cancelled') };
}

/** @param {Run} run */
const describeRun = ({ status, pass, fail, cancelled }) => `exit ${status}, pass ${pass}, fail ${fail}, cancelled ${cancelled}`;

/**
 * Makes a git repository with the given files of another.
 * @param {string} repoRoot
 * @param {string[]} files
 * @param {string} copy
 */
function makeCopy(repoRoot, files, copy) {
  fs.mkdirSync(temporaryOf(copy));
  for (const file of files) {
    fs.mkdirSync(path.dirname(path.join(copy, file)), { recursive: true });
    fs.copyFileSync(path.join(repoRoot, file), path.join(copy, file));
  }
  /** @param {...string} args */
  const git = (...args) => execFileSync('git', ['-c', 'core.autocrlf=false', ...args], { cwd: copy, stdio: 'ignore' });
  git('init', '--quiet');
  git('add', '--all');
}

/**
 * @param {string} repoRoot
 * @param {MutationCheck['files']} files
 * @returns {Mutation[]}
 */
function readMutations(repoRoot, files) {
  return Object.entries(files).flatMap(([file, { tests, mutations }]) => {
    const original = fs.readFileSync(path.join(repoRoot, file), 'utf8');
    return mutations.map(([name, text, replacement]) => {
      const occurrences = original.split(text).length - 1;
      if (occurrences !== 1) {
        throw new Stopped(`${file}, mutation "${name}": its text occurs ${occurrences} times, not once`);
      }
      return { file, name, tests, original, mutated: original.replace(text, () => replacement) };
    });
  });
}

/**
 * @param {string} copy
 * @param {string} file
 * @returns {Promise<boolean>}
 */
async function parses(copy, file) {
  if (!file.endsWith('.json')) {
    return (await runNode(copy, ['--check', file])).status === 0;
  }
  try {
    JSON.parse(fs.readFileSync(path.join(copy, file), 'utf8'));
    return true;
  } catch {
    return false;
  }
}

/**
 * @param {string} copy
 * @param {Mutation} mutation
 * @returns {Promise<boolean>} whether a test failed
 */
async function isCaught(copy, { file, name, tests, original, mutated }) {
  const target = path.join(copy, file);
  fs.writeFileSync(target, mutated);
  try {
    if (!(await parses(copy, file))) {
      throw new Stopped(`${file}, mutation "${name}": the mutated file does not parse`);
    }
    for (const testFile of tests) {
      const run = await runTests(copy, testFile);
      if (run.status !== 0 && run.fail + run.cancelled > 0) {
        console.log(`caught   ${file}, ${name}: ${path.basename(testFile)}, ${describeRun(run)}`);
        return true;
      }
    }
  } finally {
    fs.writeFileSync(target, original);
  }
  console.log(`SURVIVED ${file}, ${name}`);
  return false;
}

/**
 * Waits for every run to end, even when one fails, so that none uses the work folder once it is removed.
 * @param {Promise<unknown>[]} runs
 */
async function allEnded(runs) {
  const failed = (await Promise.allSettled(runs)).find(({ status }) => status === 'rejected');
  if (failed !== undefined) {
    throw /** @type {PromiseRejectedResult} */ (failed).reason;
  }
}

/**
 * @param {MutationCheck} check
 * @param {string[]} args
 * @returns {Promise<number>} the exit code
 */
async function run({ name, copied, files }, args) {
  const { repoRoot, work } = readArguments(name, args);
  const mutations = readMutations(repoRoot, files);
  const total = mutations.length;
  const listed = execFileSync('git', ['ls-files', '-z', '--cached', '--others', '--exclude-standard', '--', ...copied], { cwd: repoRoot, encoding: 'utf8' })
    .split('\0')
    .filter((file) => file !== '' && fs.existsSync(path.join(repoRoot, file)));
  let caught = 0;
  // Not recursive: it fails, with nothing to remove, if the folder appeared since the check above.
  fs.mkdirSync(work);
  try {
    const copies = Array.from({ length: WORKERS }, (_, index) => path.join(work, `copy-${index + 1}`));
    copies.forEach((copy) => makeCopy(repoRoot, [...new Set(listed)], copy));
    const testFiles = [...new Set(Object.values(files).flatMap(({ tests }) => tests))];
    await allEnded(copies.map(async (copy, worker) => {
      for (const testFile of testFiles.filter((_, index) => index % copies.length === worker)) {
        const baseline = await runTests(copy, testFile);
        console.log(`baseline ${testFile}: ${describeRun(baseline)}`);
        if (baseline.status !== 0 || baseline.fail !== 0 || !(baseline.pass > 0)) {
          throw new Stopped(`the baseline of ${testFile} does not pass`);
        }
      }
    }));
    await allEnded(copies.map(async (copy) => {
      while (mutations.length > 0) {
        const wasCaught = await isCaught(copy, /** @type {Mutation} */ (mutations.shift()));
        caught += wasCaught ? 1 : 0;
      }
    }));
  } finally {
    fs.rmSync(work, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  }
  console.log(`mutations caught: ${caught} of ${total}`);
  return caught === total ? 0 : 1;
}

/**
 * Runs a mutation check with the arguments of the command line, and sets the exit code.
 * @param {MutationCheck} check
 * @returns {Promise<void>}
 */
async function runMutationCheck(check) {
  try {
    process.exitCode = await run(check, process.argv.slice(2));
  } catch (error) {
    if (!(error instanceof Stopped)) {
      throw error;
    }
    console.error(`stopped: ${error.message}`);
    process.exitCode = 2;
  }
}

module.exports = { runMutationCheck };
