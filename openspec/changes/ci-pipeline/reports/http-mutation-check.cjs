'use strict';
// Usage: node http-mutation-check.cjs <repository root> <new work folder outside the repository>
// The red runs of tasks 5.2 and 5.4 of ci-pipeline, and the mutation check of the harness modules that
// section 5 added or changed. It creates the work folder, which must not exist yet, with one copy of the
// site and of its tests for each worker. Then it applies one mutation at a time to one file, and runs the
// tests that guard that file. The baselines must pass, each mutation's text must occur exactly once in its
// file, and the mutated file must still parse. A mutation is caught when every test that it names fails:
// one test of the harness, which runs alone, or one or more scenarios, and then the check prints every
// scenario that fails. It prints no message of a failing test, which could hold a configured value. The
// packages are reached through a link in each copy, which is removed on its own before the copy. The
// check removes the work folder at the end, even when it stops early, and never anything that it did not
// create. It exits with 0 when every mutation is caught, 1 when one survives, and 2 when it cannot run.
// Frozen evidence: no later change runs it.

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync, spawn } = require('node:child_process');

const USAGE = 'usage: node http-mutation-check.cjs <repository root> <new work folder outside the repository>';
const RUN_LIMIT_MS = 180000;
const WORKERS = Math.min(5, Math.max(1, os.availableParallelism() - 2));

const SERVER = 'server.js';
const PRODUCT_TESTS = 'test/provider-configuration.test.cjs';
const EVERY_PATH = 'every path answers without the configured values';
const FORMER_ROUTE = 'the former configuration route reveals nothing';
const MISSING = 'missing configuration answers without the configured values';
const READING = 'a table is read from the configured base with the API key';
const SAVING = 'a record is saved in the configured base with the API key';
const SENDING = 'a contact message becomes two e-mails with the EmailJS values, one for each template';

const SITE_ENDS = 'a site answers with the server of this repository, and ends with its test';
const LEAKS = 'a canary value in a response is listed by its variable and its place, and fails the test';
const REFUSED = 'a request that the double refuses fails the test, and no message holds a canary value';
const CONFIGURED = 'only the configured variables reach the server, each with a new canary value';
const DECLARED = 'a test may request only the API paths that it declares';
const CONTROL_ONCE = 'the positive control runs once for each repository, before its first server';
const CONTROL_FAILS = 'without a positive control that passes, no server starts, and nothing keeps listening';
const BAD_END = 'a server that does not start, or that ends with an error, leaves nothing listening';
const OTHER_ROOT = 'HARNESS_REPO_ROOT names another repository, and each test says so';
const EVIDENCE = 'the evidence of a test file lists the requests of its last run, and no canary value';
const IN_INDEX = 'a fixture holds every given file in its index, byte for byte';
const GIT_HOOK = 'the repository that the environment names, as in a git hook, stays as it was';
const REMOVED = 'the folder is removed when its test ends, even when the fixture cannot be built';
const PREFIX = 'the start of the folder name must be lower-case words that end with a hyphen';
const ADDED_NAMES = 'the environment check allows the names Node.js adds for the IPC channel and for the coverage';
const RESTORED = 'the variables hold their new values until the body ends, and then the earlier ones';

const GET_ROUTE = "app.get('/api/airtable/:tableId', async (req, res) => {\n    try {\n        const { tableId } = req.params;\n";
const FALLBACK = '// Fallback to index.html for SPA routing (if needed)\n';
/** The route as `2d15d41` still served it (task 5.2). */
const FORMER_CONFIGURATION_ROUTE = `app.get('/api/emailjs-config', (req, res) => {
    const SERVICE_ID  = process.env.EMAILJS_SERVICE_ID;
    const TEMPLATE_ID = process.env.EMAILJS_TEMPLATE_ID;
    const PUBLIC_KEY  = process.env.EMAILJS_PUBLIC_KEY;
    if (!SERVICE_ID || !TEMPLATE_ID || !PUBLIC_KEY) {
        return res.status(500).json({ error: 'EmailJS not configured' });
    }
    res.json({ SERVICE_ID, TEMPLATE_ID, PUBLIC_KEY });
});
`;

/** @typedef {[string, string, string, ...string[]]} MutationRow name, the exact text, its replacement, the tests that must fail */

/** @type {MutationRow[]} */
const SERVER_MUTATIONS = [
  // Task 5.2: the scenarios of "No response reveals provider configuration".
  ['the former configuration route is back', FALLBACK, `${FORMER_CONFIGURATION_ROUTE}${FALLBACK}`, EVERY_PATH, FORMER_ROUTE],
  ['every response has the base id in a header', 'app.use(cors());\n', "app.use(cors());\napp.use((req, res, next) => { res.set('X-Base', process.env.AIRTABLE_BASE_ID); next(); });\n", EVERY_PATH],
  ['an e-mail error answers with the request', 'error.response?.data || error.message;\n', 'error.config?.data || error.message;\n', EVERY_PATH],
  ['a failed read answers with its address', '{ error: "Failed to fetch data from Airtable" }', '{ error: error.config?.url }', EVERY_PATH],
  ['a failed save answers with its headers', '{ error: "Failed to post data to Airtable" }', '{ error: String(error.config?.headers) }', EVERY_PATH],
  ['a sent message answers with its payload', 'notification: adminRes.data', 'notification: adminPayload', EVERY_PATH],
  ['the site is not served', "app.use(express.static(path.join(__dirname, '')));\n", '', EVERY_PATH],
  ['a read without the API key goes on', `${GET_ROUTE}`, `${GET_ROUTE}        if (!process.env.AIRTABLE_API_KEY) { return res.status(500).json((await axios.get('https://api.airtable.com/v0/x/y')).data); }\n`, MISSING],
  ['a message without the public key goes on', '!SERVICE_ID || !TEMPLATE_ID || !PUBLIC_KEY', '!SERVICE_ID || !TEMPLATE_ID', MISSING],
  ['a refusal reveals the base id', `${GET_ROUTE}`, `${GET_ROUTE}        if (!process.env.AIRTABLE_API_KEY) { return res.status(500).json({ error: process.env.AIRTABLE_BASE_ID }); }\n`, MISSING],
  ['a refusal reveals the service id', "{ error: 'EmailJS keys not configured on the server.' }", '{ error: SERVICE_ID }', MISSING],
  // Task 5.4: the scenarios of "Provider configuration goes only to its provider".
  ['a wrong Airtable host for a read', 'axios.get(`https://api.airtable.com/', 'axios.get(`https://api.airtable.example/', READING],
  ['a read without the Authorization header', "'Authorization': `Bearer ${API_KEY}`\n", '\n', READING],
  ['a read of another table', 'axios.get(`https://api.airtable.com/v0/${BASE_ID}/${tableId}`', 'axios.get(`https://api.airtable.com/v0/${BASE_ID}/Other`', READING],
  ['a read ignores the configured base', `${GET_ROUTE}        const BASE_ID = process.env.AIRTABLE_BASE_ID || `, `${GET_ROUTE}        const BASE_ID = `, READING],
  ['a read sends an EmailJS value to Airtable', "'Authorization': `Bearer ${API_KEY}`\n", "'Authorization': `Bearer ${API_KEY}`, 'X-Extra': process.env.EMAILJS_PRIVATE_KEY\n", READING],
  ['a wrong Airtable host for a save', 'axios.post(`https://api.airtable.com/', 'axios.post(`https://api.airtable.example/', SAVING],
  ['a save without the Authorization header', "'Authorization': `Bearer ${API_KEY}`,\n", '\n', SAVING],
  ['a save without the body of the client', '${tableId}`, req.body, {', '${tableId}`, {}, {', SAVING],
  ['a message without accessToken in the notification', 'template_id: TEMPLATE_ID,\n            user_id:     PUBLIC_KEY,\n            ...(PRIVATE_KEY && { accessToken: PRIVATE_KEY }),', 'template_id: TEMPLATE_ID,\n            user_id:     PUBLIC_KEY,', SENDING],
  ['a message without accessToken in the confirmation', 'template_id: AUTOREPLY_TEMPLATE_ID,\n            user_id:     PUBLIC_KEY,\n            ...(PRIVATE_KEY && { accessToken: PRIVATE_KEY }),', 'template_id: AUTOREPLY_TEMPLATE_ID,\n            user_id:     PUBLIC_KEY,', SENDING],
  ['a confirmation with the template of the notification', 'template_id: AUTOREPLY_TEMPLATE_ID,', 'template_id: TEMPLATE_ID,', SENDING],
  ['a wrong EmailJS endpoint', "axios.post('https://api.emailjs.com/api/v1.0/email/send', userPayload,", "axios.post('https://api.emailjs.com/api/v1.0/email/send-form', userPayload,", SENDING],
  ['a message sends no confirmation', "axios.post('https://api.emailjs.com/api/v1.0/email/send', userPayload, { headers: { 'Content-Type': 'application/json' } })", "Promise.resolve({ data: 'OK' })", SENDING],
  ['a message sends an Airtable value to EmailJS', "to_email: to_email || ", "airtable: process.env.AIRTABLE_API_KEY, to_email: to_email || ", SENDING],
];

const SITE = 'test/support/site-under-test.cjs';
const FOLDERS = 'test/support/fixture-repository.cjs';
const SERVER_ENVIRONMENT = 'test/support/server-environment.cjs';
const TEST_ENVIRONMENT = 'test/support/with-environment.cjs';

/** @type {Record<string, MutationRow[]>} harness module -> its mutations */
const HARNESS_MUTATIONS = {
  [SITE]: [
    ['no positive control', '  await passPositiveControl(repoRoot);\n', '', CONTROL_ONCE],
    ['a control for each site', 'positiveControls.get(repoRoot) ?? (async', 'undefined ?? (async', CONTROL_ONCE],
    ['the double of the control stays open', '    } finally {\n      await double.close();\n    }\n  })();', '    } finally {\n    }\n  })();', CONTROL_FAILS],
    ['the double of a failed start stays open', '  } catch (error) {\n    await double.close();\n', '  } catch (error) {\n', BAD_END],
    ['the server is not stopped', '      await stop();\n', '', SITE_ENDS],
    ['the double stays open', '    } finally {\n      await double.close();\n      writeEvidence', '    } finally {\n      writeEvidence', SITE_ENDS],
    ['a server that ends badly keeps the double open', '    try {\n      await stop();\n    } finally {\n      await double.close();\n      writeEvidence(evidenceFolder, t, exchanges);\n    }\n', '    await stop();\n    await double.close();\n    writeEvidence(evidenceFolder, t, exchanges);\n', BAD_END],
    ['a leak passes', "leaks.length > 0 ? ['a response holds a configured value:', ...leaks] : []", '[]', LEAKS],
    ['a refused request passes', "refused.length > 0 ? ['the double refused a request:', ...refused] : []", '[]', REFUSED],
    ['a refused address shows its values', 'mask(`${method} ${target}: ${reason}`)', '`${method} ${target}: ${reason}`', REFUSED],
    ['a requested path shows its values', 'mask(requester.localPathOf(reference))', 'requester.localPathOf(reference)', EVIDENCE],
    ['only the first value is masked', 'masked.replaceAll(value,', 'masked.replace(value,', REFUSED],
    ['a request is listed as it was written', 'mask(requester.localPathOf(reference))', 'mask(reference)', LEAKS],
    ['the responses are not scanned', 'findCanaries(response, canaries).map', '[].map', LEAKS],
    ['every request is listed as a GET', "const { method = 'GET' } = requestOptions;", "const method = 'GET';", EVIDENCE],
    ['the server gets every variable', 'makeCanaries(configured)', 'makeCanaries()', CONFIGURED],
    ['the declared API paths are lost', 'declaredApiPaths: apiPaths', 'declaredApiPaths: []', DECLARED],
    ['HARNESS_REPO_ROOT is ignored', 'const named = process.env.HARNESS_REPO_ROOT;', 'const named = undefined;', OTHER_ROOT],
    ['an empty HARNESS_REPO_ROOT is ignored', 'if (named === undefined) {', 'if (!named) {', OTHER_ROOT],
    ['another repository is not announced', '  t.diagnostic(`HARNESS_REPO_ROOT is set: the server under test is that of ${named}`);\n', '', OTHER_ROOT],
    ['the given repository is ignored', 'options.repoRoot ?? repositoryUnderTest(t)', 'repositoryUnderTest(t)', LEAKS],
    ['the evidence goes to its default folder', 'writeEvidence(evidenceFolder, t, exchanges);', 'writeEvidence(EVIDENCE_FOLDER, t, exchanges);', EVIDENCE],
    ['each test replaces the evidence', 'if (!begunEvidence.has(file)) {', 'if (true) {', EVIDENCE],
    ['the evidence of earlier runs stays', "    fs.writeFileSync(file, `# Requests of ${testFile}\\n`);\n", "    fs.appendFileSync(file, `# Requests of ${testFile}\\n`);\n", EVIDENCE],
    ['the evidence keeps the ending of the test file', "path.basename(testFile, '.test.cjs')", 'testFile', EVIDENCE],
    ['a test can clear the findings', 'return [...leaks];', 'return leaks;', LEAKS],
    ['a test can clear the record of the double', '    double: {\n', '    double: {\n      reset: double.reset,\n', REFUSED],
  ],
  [FOLDERS]: [
    ['any prefix', "  if (!/^[a-z][a-z-]*-$/.test(prefix)) {", '  if (false) {', PREFIX],
    ['the folder stays', '  t.after(() => fs.rmSync(folder, { recursive: true, force: true }));\n', '', REMOVED],
    ["git's variables stay", ".filter(([name]) => !name.startsWith('GIT_'))", '', GIT_HOOK],
    ['nothing in the index', "  git('add', '--all');\n", '', IN_INDEX],
    ['line endings converted', "['-c', 'core.autocrlf=false', ...args]", "['-c', 'core.autocrlf=true', ...args]", IN_INDEX],
  ],
  [SERVER_ENVIRONMENT]: [
    ['a run that measures coverage is refused', "'NODE_CHANNEL_SERIALIZATION_MODE', 'NODE_V8_COVERAGE']", "'NODE_CHANNEL_SERIALIZATION_MODE']", ADDED_NAMES],
  ],
  [TEST_ENVIRONMENT]: [
    ['the variables are not set', '  applyVariables(variables);\n  try {', '  try {', RESTORED],
    ['the earlier values are lost', '    applyVariables(earlier);\n', '', RESTORED],
    ['an unset variable holds a text', '    if (value === undefined) {', '    if (false) {', RESTORED],
    ['the values end before the body', 'return await body();', 'return body();', RESTORED],
  ],
};

/** A reason to stop the check, which exits with code 2 once its work folder is removed. */
class Stopped extends Error {}

/**
 * @param {string} message
 * @returns {never}
 */
function stop(message) {
  throw new Stopped(message);
}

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

/** @returns {NodeJS.ProcessEnv} the environment without git's variables, which could name another repository */
const environment = () => Object.fromEntries(Object.entries(process.env).filter(([name]) => !name.startsWith('GIT_')));

/**
 * Runs Node.js with a new temporary folder beside the copy, because a mutation can leave files there.
 * @param {string} copy
 * @param {string[]} args
 * @returns {Promise<{ status: number | null, output: string }>}
 */
function runNode(copy, args) {
  const temporary = fs.mkdtempSync(path.join(path.dirname(copy), 'temporary-'));
  const env = { ...environment(), TEMP: temporary, TMP: temporary, TMPDIR: temporary };
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, args, { cwd: copy, env, stdio: ['ignore', 'pipe', 'ignore'], timeout: RUN_LIMIT_MS, windowsHide: true });
    let output = '';
    child.stdout.setEncoding('utf8').on('data', (chunk) => {
      output += chunk;
    });
    child.on('error', reject);
    child.on('close', (status) => resolve({ status, output }));
  });
}

/** @typedef {{ passed: boolean, pass: number, failing: string[] }} Run */

/**
 * @param {string} copy
 * @param {string} testFile
 * @param {string} [only] the name of the one test to run; every test by default
 * @returns {Promise<Run>}
 */
async function runTests(copy, testFile, only) {
  const filter = only === undefined ? [] : [`--test-name-pattern=^${only}$`];
  const { status, output } = await runNode(copy, ['--test', '--test-force-exit', ...filter, '--require', './test/support/loads-guard.cjs', testFile]);
  const failing = [...output.matchAll(/^✖ (.+) \([\d.]+ms\)$/gm)].map(([, name]) => name);
  const pass = Number((/^ℹ pass (\d+)$/m.exec(output) ?? [])[1] ?? 0);
  return { passed: status === 0 && failing.length === 0 && pass > 0, pass, failing: [...new Set(failing)] };
}

/** @typedef {{ file: string, testFile: string, name: string, original: string, mutated: string, guards: string[] }} Mutation */

/**
 * @param {string} repoRoot
 * @returns {Mutation[]}
 */
function readMutations(repoRoot) {
  return Object.entries({ [SERVER]: SERVER_MUTATIONS, ...HARNESS_MUTATIONS }).flatMap(([file, mutations]) => {
    const original = fs.readFileSync(path.join(repoRoot, file), 'utf8');
    const testFile = file === SERVER ? PRODUCT_TESTS : file.replace('.cjs', '.test.cjs');
    return mutations.map(([name, text, replacement, ...guards]) => {
      const occurrences = original.split(text).length - 1;
      if (occurrences !== 1) {
        stop(`${file}, mutation "${name}": its text occurs ${occurrences} times, not once`);
      }
      return { file, testFile, name, original, mutated: original.replace(text, () => replacement), guards };
    });
  });
}

/**
 * Copies every file that git tracks or would track into a new repository, and links the packages.
 * @param {string} repoRoot
 * @param {string} copy
 * @returns {void}
 */
function makeCopy(repoRoot, copy) {
  /** @param {string} cwd @param {string[]} args */
  const git = (cwd, args) => execFileSync('git', args, { cwd, env: environment(), encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
  for (const file of git(repoRoot, ['ls-files', '-z', '--cached', '--others', '--exclude-standard']).split('\0').filter(Boolean)) {
    fs.mkdirSync(path.dirname(path.join(copy, file)), { recursive: true });
    fs.copyFileSync(path.join(repoRoot, file), path.join(copy, file));
  }
  git(copy, ['init', '--quiet']);
  git(copy, ['add', '--all']);
  fs.symlinkSync(path.join(repoRoot, 'node_modules'), path.join(copy, 'node_modules'), 'junction');
}

/**
 * @param {string} copy
 * @param {Mutation} mutation
 * @returns {Promise<boolean>} whether the tests caught it
 */
async function isCaught(copy, { file, testFile, name, original, mutated, guards }) {
  const target = path.join(copy, file);
  fs.writeFileSync(target, mutated);
  try {
    if ((await runNode(copy, ['--check', target])).status !== 0) {
      stop(`${file}, mutation "${name}": the mutated file does not parse`);
    }
    const { failing } = await runTests(copy, testFile, file === SERVER ? undefined : guards[0]);
    const caught = guards.length > 0 && guards.every((guard) => failing.includes(guard));
    console.log(`${caught ? 'caught  ' : 'SURVIVED'} ${file}, ${name}: ${failing.map((test) => `"${test}"`).join(', ') || 'no failing test'}`);
    return caught;
  } finally {
    fs.writeFileSync(target, original);
  }
}

/**
 * Waits for every run to end, even when one fails, so that none uses the work folder once it is removed.
 * @param {Promise<unknown>[]} runs
 * @returns {Promise<void>}
 */
async function allEnded(runs) {
  const failed = (await Promise.allSettled(runs)).find(({ status }) => status === 'rejected');
  if (failed !== undefined) {
    throw /** @type {PromiseRejectedResult} */ (failed).reason;
  }
}

/**
 * @param {string[]} args
 * @returns {{ repoRoot: string, work: string }}
 */
function readArguments([repoArg, workArg]) {
  if (!repoArg || !workArg) {
    stop(USAGE);
  }
  const repoRoot = path.resolve(repoArg);
  const work = path.resolve(workArg);
  if (isInside(repoRoot, work) || isInside(work, repoRoot)) {
    stop('the work folder must be outside the repository, and must not hold it');
  }
  if (fs.lstatSync(work, { throwIfNoEntry: false }) !== undefined) {
    stop('the work folder must not exist yet: the check creates it, and removes it at the end');
  }
  if (fs.statSync(path.dirname(work), { throwIfNoEntry: false })?.isDirectory() !== true) {
    stop('the parent folder of the work folder must exist');
  }
  return { repoRoot, work };
}

/**
 * Runs the tests of every mutated file at the same time, as the mutations will, on files with no mutation.
 * @param {string[]} copies
 * @param {string[]} testFiles
 * @returns {Promise<void>}
 */
async function checkBaselines(copies, testFiles) {
  await allEnded(copies.map(async (copy, index) => {
    const testFile = testFiles[index % testFiles.length];
    const { passed, pass, failing } = await runTests(copy, testFile);
    console.log(`baseline ${testFile}: pass ${pass}, fail ${failing.length}`);
    if (!passed) {
      stop(`the baseline of ${testFile} does not pass`);
    }
  }));
}

async function main() {
  const { repoRoot, work } = readArguments(process.argv.slice(2));
  const mutations = readMutations(repoRoot);
  const total = mutations.length;
  const testFiles = [...new Set(mutations.map(({ testFile }) => testFile))];
  let caught = 0;
  // Not recursive: it fails, with nothing to remove, if the folder appeared since the check above.
  fs.mkdirSync(work);
  const copies = Array.from({ length: Math.max(WORKERS, testFiles.length) }, (_, index) => path.join(work, `copy-${index + 1}`));
  try {
    copies.forEach((copy) => makeCopy(repoRoot, copy));
    await checkBaselines(copies, testFiles);
    await allEnded(copies.slice(0, WORKERS).map(async (copy) => {
      while (mutations.length > 0) {
        const wasCaught = await isCaught(copy, /** @type {Mutation} */ (mutations.shift()));
        caught += wasCaught ? 1 : 0;
      }
    }));
  } finally {
    // Each link first, so that removing a copy can never reach the packages of the repository.
    for (const link of copies.map((copy) => path.join(copy, 'node_modules'))) {
      if (fs.lstatSync(link, { throwIfNoEntry: false })?.isSymbolicLink() === true) {
        fs.unlinkSync(link);
      }
    }
    fs.rmSync(work, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  }
  console.log(`mutations caught: ${caught} of ${total}`);
  process.exitCode = caught === total ? 0 : 1;
}

main().catch((error) => {
  if (!(error instanceof Stopped)) {
    throw error;
  }
  console.error(`stopped: ${error.message}`);
  process.exitCode = 2;
});
