'use strict';
// Spot-check that the harness tests fail for the right reason: apply one literal
// mutation at a time to a scratch copy of tests/support, run the matching test file,
// and expect a failure. Usage: node mutation-check.cjs <repo root> <work folder>
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync, spawnSync } = require('node:child_process');

const [repoRoot, work] = process.argv.slice(2);
if (!repoRoot || !work) {
  throw new Error('usage: node mutation-check.cjs <repo root> <work folder>');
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

/** [module, literal text to find (exactly once), replacement] */
const MUTATIONS = [
  ['canaries', '/^canary_[a-z0-9_]+$/', '/^canary_/'],
  ['canaries', ' || Array.isArray(variables)', ''],
  ['canaries', 'if (!PROVIDER_VARIABLES.includes(name)) {', 'if (!PROVIDER_VARIABLES.includes(String(name).toUpperCase())) {'],
  ['scan', "  scan('header name',", "  void ('header name',"],
  ['scan', "  scan('status message',", "  void ('status message',"],
  ['scan', 'if (entries.length === 0) {', 'if (entries.length < 0) {'],
  ['preconditions', 'const PROXY_VARIABLE = /_(?:PROXY|proxy)\\b/;', 'const PROXY_VARIABLE = /_PROXY\\b/;'],
  ['preconditions', '|=\\s*fetch\\s*[;,)]', ''],
  ['preconditions', '\\bnew\\s+(?:WebSocket|EventSource)\\b', '\\bnew\\s+WebSocket\\b'],
  ['preconditions', 'if (mentions !== plainLoads) {', 'if (false) {'],
  ['preconditions', "'dgram', 'undici',", "'dgram',"],
  ['preconditions', '/\\b(?:proxy|adapter)\\s*:/', '/\\bproxy\\s*:/'],
  ['preconditions', 'throw new Error(`${specifier} in ${path.relative(folder, fromFile)} points outside the server folder`);', 'void 0;'],
  ['preconditions', 'visit(resolveLocal(folder, file, match[1]));', 'void match;'],
  ['server-environment', "if (value === undefined && platform === 'win32') {", 'if (value === undefined) {'],
  ['server-environment', "environment.SystemRoot = readParentVariable(parentEnvironment, 'SystemRoot', platform);", 'void 0;'],
  ['server-environment', 'if (proxy === null || Number(proxy[1]) > HIGHEST_PORT) {', 'if (proxy === null) {'],
  ['server-environment', '/^http:\\/\\/127\\.0\\.0\\.1:([1-9]\\d{0,4})$/', '/^http:\\/\\/127\\.0\\.0\\.1:(\\d{1,5})/'],
  ['server-environment', '  assertProviderVariables(providerVariables);', '  void providerVariables;'],
  ['server-environment', '!path.isAbsolute(coverageDirectory)', 'false'],
  ['server-environment', 'return { ...environment, ...providerVariables };', 'return { ...parentEnvironment, ...environment, ...providerVariables };'],
  ['server-environment', "...(platform === 'win32' ? WINDOWS_ADDED_VARIABLES : [])", '...WINDOWS_ADDED_VARIABLES'],
  ['server-environment', "const keyOf = platform === 'win32' ? (name) => name.toUpperCase() : (name) => name;", 'const keyOf = (name) => name.toUpperCase();'],
  ['server-environment', "['NODE_CHANNEL_FD', 'NODE_CHANNEL_SERIALIZATION_MODE']", "['NODE_CHANNEL_FD']"],
  ['server-environment', 'if (!reported.has(keyOf(name))) {', 'if (false) {'],
  ['server-environment', " || !reportedNames.every((name) => typeof name === 'string')", ''],
  ['server-environment', "'HOMEDRIVE', 'HOMEPATH', 'LOGONSERVER',", "'HOMEDRIVE', 'HOMEPATH',"],
  ['provider-double', "target.startsWith('https://api.airtable.com/v0/')", "target.includes('api.airtable.com')"],
  ['provider-double', "target === 'https://api.emailjs.com/api/v1.0/email/send'", "target.startsWith('https://api.emailjs.com/api/v1.0/email/send')"],
  ['provider-double', 'const BODY_LIMIT_BYTES = 1024 * 1024;', 'const BODY_LIMIT_BYTES = 2 * 1024 * 1024;'],
  ['provider-double', "refused.push({ reason: target.startsWith('/') ? 'no absolute URL' : 'not a provider endpoint', method, target });", 'void 0;'],
  ['provider-double', "target.startsWith('/') ? 'no absolute URL'", "target.startsWith('//') ? 'no absolute URL'"],
  ['provider-double', 'if (refuseProviders) {', 'if (false) {'],
  ['provider-double', "refused.push({ reason: 'no answer set', method, target });", 'void 0;'],
  ['provider-double', "refused.push({ reason: 'connect tunnel', method: 'CONNECT', target: request.url ?? '' });", 'void 0;'],
  ['provider-double', "refused.push({ reason: 'upgrade', method: request.method ?? '', target: request.url ?? '' });", 'void 0;'],
  ['provider-double', "refused.push({ reason: 'malformed request', method: '', target: '' });", 'void 0;'],
  ['provider-double', 'calls.push({ provider, method, url: target, headers: { ...request.headers }, body });', 'void 0;'],
  ['provider-double', 'return calls.map((call) => ({ ...call }));', 'return calls;'],
  ['provider-double', 'return refused.map((record) => ({ ...record }));', 'return refused;'],
  ['provider-double', 'answers.clear();', 'void 0;'],
  ['provider-double', 'answers.clear();\n      refuseProviders = false;', 'answers.clear();'],
  ['provider-double', 'calls.length = 0;', 'void 0;'],
  ['provider-double', ' || status < LOWEST_STATUS || status > HIGHEST_STATUS', ''],
  ['provider-double', "if (typeof body !== 'string' && (typeof body !== 'object' || body === null)) {", 'if (body === undefined) {'],
  ['provider-double', "!Object.hasOwn(PROVIDER_ENDPOINTS, provider)", 'false'],
  ['provider-double', "server.listen(0, '127.0.0.1', () => {", 'server.listen(0, () => {'],
  ['provider-double', "isText ? 'text/plain; charset=utf-8' : 'application/json; charset=utf-8'", "'text/plain; charset=utf-8'"],
  ['provider-double', 'answers.set(provider, { status: answer.status, body: answer.body });', 'answers.set(provider, { status: 200, body: answer.body });'],
  ['positive-control', 'targets.length === EXPECTED_TARGETS.length && ', ''],
  ['positive-control', 'EXPECTED_TARGETS.every((target) => targets.includes(target))', 'true'],
  ['positive-control', 'ending !== 0 || ', ''],
  ['positive-control', 'providerCalls !== 0 || ', ''],
  ['positive-control', '  double.reset();', '  void 0;'],
  ['positive-control', ' || double.refused.length > 0', ''],
  ['positive-control', 'double.calls.length > 0 || ', ''],
  ['positive-control', " || !fs.existsSync(path.join(repoRoot, 'package.json'))", ''],
  ['positive-control', '!path.isAbsolute(repoRoot)', 'false'],
  ['positive-control', "typeof repoRoot !== 'string' || ", ''],
  ['positive-control-client', "const TARGETS = ['https://positive-control.invalid/', 'http://positive-control.invalid/'];", "const TARGETS = ['https://positive-control.invalid/'];", 'positive-control'],
  ['positive-control-client', '  process.exitCode = 1;', '  void 0;', 'positive-control'],
  ['request-helper', 'url.origin !== SITE_ORIGIN && url.origin !== serverOrigin', 'url.origin !== serverOrigin'],
  ['request-helper', ' && url.origin !== serverOrigin) {', ') {'],
  ['request-helper', 'isApiPath(url.pathname) || isApiPath(decodedPath)', 'isApiPath(url.pathname)'],
  ['request-helper', 'const lower = pathname.toLowerCase();', 'const lower = pathname;'],
  ['request-helper', "lower === '/api' || ", ''],
  ['request-helper', ' && !declared.has(url.pathname)', ''],
  ['request-helper', 'return `${url.pathname}${url.search}`;', 'return url.pathname;'],
  ['request-helper', 'if (process.env.NODE_USE_ENV_PROXY !== undefined) {', 'if (false) {'],
  ['request-helper', 'request.setTimeout(timeLimitMs, () => {', 'request.setTimeout(timeLimitMs * 1000, () => {'],
  ['request-helper', 'timeLimitMs <= 0', 'timeLimitMs < 0'],
  ['request-helper', '!Number.isInteger(timeLimitMs) || ', ''],
  ['request-helper', "typeof path === 'string' && path.startsWith('/api/')", "typeof path === 'string' && path.startsWith('/')"],
  ['request-helper', 'if (server === null || Number(server[1]) > HIGHEST_PORT) {', 'if (server === null) {'],
  ['request-helper', '/^http:\\/\\/127\\.0\\.0\\.1:([1-9]\\d{0,4})$/', '/^http:\\/\\/127\\.0\\.0\\.1:(\\d{1,5})$/'],
  ['request-helper', "if (typeof reference !== 'string') {", 'if (reference === undefined) {'],
  ['request-helper', 'decodedPath = decodeURIComponent(url.pathname);', 'decodedPath = url.pathname;'],
  ['request-helper', "statusMessage: response.statusMessage ?? '',", "statusMessage: '',"],
  ['request-helper', '            headers: response.headers,', '            headers: {},'],
  ['request-helper', ".update(body)", ".update(String(status))"],
  ['request-helper', 'request.end(body);', 'request.end();'],
  ['server-process', 'const problems = checkServerSources(readServerSources(entry));', 'const problems = [];'],
  ['server-process', "if (entry === '' || !fs.existsSync(entry)) {", "if (entry === '') {"],
  ['server-process', "typeof repoRoot === 'string' && path.isAbsolute(repoRoot) ? path.join(repoRoot, 'server.js') : ''", "typeof repoRoot === 'string' ? path.join(repoRoot, 'server.js') : ''"],
  ['server-process', 'if (environmentProblems.length > 0) {', 'if (false) {'],
  ['server-process', 'environmentProblems = checkEnvironmentNames(report.environmentNames, environment);', 'environmentProblems = [];'],
  ['server-process', '      if (child.exitCode === null && child.signalCode === null) {\n        child.kill();\n      }\n      await ended;', '      await ended;'],
  ['server-process', 'if (ending !== 0) {', 'if (false) {'],
  ['server-process', '      } finally {\n        fs.rmSync(workFolder, { recursive: true, force: true });', '      } finally {\n        void 0;'],
  ['server-process', '      await ended;\n    }\n    fs.rmSync(workFolder, { recursive: true, force: true });', '      await ended;\n    }'],
  ['server-process', "report.type === 'listening' &&", ''],
  ['server-process', 'if (Object.values(providerVariables).some((value) => text.includes(value))) {', 'if (false) {'],
  ['server-process', 'ms`)), limitMs);', 'ms`)), limitMs * 20);'],
  ['server-process', '    cwd: workFolder,', '    cwd: repoRoot,'],
  ['server-process', 'const ended = Promise.all([exited, errorOutputClosed]).then(([ending]) => ending);', "const ended = new Promise((resolve) => child.once('close', (code, signal) => resolve(code ?? signal)));"],
  ['server-process', '    chunks.push(chunk);', '    void chunk;'],
  ['server-preload', 'process.channel.unref();', 'void 0;', 'server-process'],
  ['server-preload', "process.on('disconnect', () => process.exit(0));", 'void 0;', 'server-process'],
  ['server-preload', "if (message !== null && typeof message === 'object' && message.type === 'stop') {", 'if (false) {', 'server-process'],
  ['server-preload', "if (typeof process.send !== 'function' || process.channel === undefined) {", 'if (false) {', 'server-process'],
  ['server-preload', 'environmentNames: Object.keys(process.env)', 'environmentNames: []', 'server-process'],
  ['server-preload', 'port: address.port,', 'port: 1,', 'server-process'],
  ['loads-guard', 'if (DOTENV_FOLDER.test(file)) {', 'if (false) {'],
  ['loads-guard', 'const DOTENV_FOLDER = /(?:^|\\/)node_modules\\/dotenv\\//;', 'const DOTENV_FOLDER = /node_modules\\/dotenv/;'],
  ['loads-guard', "return process.platform === 'win32' ? forward.toLowerCase() : forward;", 'return forward;'],
  ['loads-guard', "  ['server.js', 'server.js runs only in its own process, through the harness'],\n", ''],
  ['loads-guard', "  ['scripts/scrape-to-airtable.js', CV_SCRIPT_REASON],\n", ''],
  ['loads-guard', "  ['scripts/generate-pdf.js', CV_SCRIPT_REASON],\n", ''],
  ['loads-guard', "if (typeof url !== 'string' || !url.startsWith('file:')) {", "if (typeof url !== 'string') {"],
  ['loads-guard', 'throw new Error(`a test process must not load ${specifier}: ${reason}`);', 'void 0;'],
  ['loads-guard', 'throw new Error(`a test process must not load ${specifier}: ${reason}`);', 'void 0;', 'loads-guard-active'],
];

const supportSource = path.join(repoRoot, 'tests', 'support');
const supportCopy = path.join(work, 'tests', 'support');
let survivors = 0;
const foldersBefore = new Set(fs.readdirSync(os.tmpdir()));
const junction = path.join(work, 'node_modules');
const only = process.argv[4];
// The check removes the work folder at the end, so the folder must be new, outside the repository,
// and must not hold it: the check never removes anything it did not create.
if (isInside(repoRoot, work) || isInside(work, repoRoot)) {
  throw new Error('the work folder must be outside the repository, and must not hold it');
}
if (fs.lstatSync(work, { throwIfNoEntry: false }) !== undefined) {
  throw new Error('the work folder must not exist yet: the check creates it, and removes it at the end');
}
fs.mkdirSync(work);
// The copy holds every file git tracks, as in the working copy: the tests read the pages, and the
// server serves them. Only tracked files, so never .env; links are left out.
const tracked = execFileSync('git', ['ls-files', '-z'], { cwd: repoRoot, encoding: 'utf8' }).split('\0').filter(Boolean);
let copied = 0;
for (const file of tracked) {
  const source = path.join(repoRoot, file);
  const stat = fs.lstatSync(source, { throwIfNoEntry: false });
  if (stat === undefined || !stat.isFile()) {
    continue;
  }
  const target = path.join(work, file);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.copyFileSync(source, target);
  copied += 1;
}
console.log(`work copy: ${copied} tracked files`);
// The positive control loads the repository's axios: give the copy the same packages, through
// a junction that is unlinked on its own before the work folder is removed.
fs.symlinkSync(path.join(repoRoot, 'node_modules'), junction, 'junction');
const selected = MUTATIONS.filter(([name]) => only === undefined || name.startsWith(only));

/** Puts a fresh copy of tests/support in the work folder. */
function refreshSupportCopy() {
  fs.rmSync(path.join(work, 'tests'), { recursive: true, force: true });
  fs.mkdirSync(supportCopy, { recursive: true });
  fs.cpSync(supportSource, supportCopy, { recursive: true });
}

/**
 * Runs one test file of the copy with the flags of the npm test script.
 * @param {string} testName
 * @returns {{ passed: boolean, label: string }}
 */
function runTestFile(testName) {
  const runnerFlags = ['--test', '--test-force-exit', '--require', './tests/support/loads-guard.cjs'];
  const run = spawnSync(process.execPath, [...runnerFlags, path.join('tests', 'support', `${testName}.test.cjs`)], {
    cwd: work,
    encoding: 'utf8',
    timeout: 120000,
  });
  if (run.error !== undefined && run.error.code === 'ETIMEDOUT') {
    return { passed: false, label: 'still running at 120 s' };
  }
  const count = (word) => (new RegExp(`^ℹ ${word} (\\d+)$`, 'm').exec(run.stdout ?? '') ?? [])[1] ?? '?';
  // A test stopped by its own timeout counts as cancelled, not failed: the exit code decides.
  return { passed: run.status === 0, label: `exit ${run.status}, fail ${count('fail')}, cancelled ${count('cancelled')}` };
}

let packagesKept = false;
let leftovers = 0;
try {
// Baseline: without a mutation each test file must pass, or no mutant result means anything.
for (const testName of new Set(selected.map(([name, , , testName = name]) => testName))) {
  refreshSupportCopy();
  const baseline = runTestFile(testName);
  if (!baseline.passed) {
    throw new Error(`the baseline run of ${testName}.test.cjs does not pass (${baseline.label})`);
  }
  console.log(`baseline ${testName}: passes`);
}

for (const [name, find, replace, testName = name] of selected) {
  refreshSupportCopy();
  const moduleFile = path.join(supportCopy, `${name}.cjs`);
  const text = fs.readFileSync(moduleFile, 'utf8');
  const count = text.split(find).length - 1;
  if (count !== 1) {
    throw new Error(`mutation text found ${count} times in ${name}.cjs: ${find}`);
  }
  fs.writeFileSync(moduleFile, text.replace(find, () => replace));
  // A mutant is caught when its run does not pass: a failure, a cancelled test, or no end.
  const { passed, label } = runTestFile(testName);
  if (passed) {
    survivors += 1;
  }
  console.log(`${passed ? 'SURVIVED' : 'caught  '} ${name}: ${find.slice(0, 60).replaceAll('\n', ' ')} (${label})`);
}
} finally {
  // Always, even when a baseline fails: the junction first, on its own, then the copy.
  fs.unlinkSync(junction);
  packagesKept = fs.existsSync(path.join(repoRoot, 'node_modules', 'axios', 'package.json'));
  fs.rmSync(work, { recursive: true, force: true });
  // Mutants that skip a cleanup, or runs stopped at the time limit, leave the harness's
  // temporary folders behind: remove the ones that did not exist before this run.
  const HARNESS_FOLDERS = /^(server-under-test|fake-server|fake-repository|positive-control|server-coverage|server-environment|not-a-repository)-/;
  for (const name of fs.readdirSync(os.tmpdir())) {
    if (HARNESS_FOLDERS.test(name) && !foldersBefore.has(name)) {
      fs.rmSync(path.join(os.tmpdir(), name), { recursive: true, force: true });
      leftovers += 1;
    }
  }
  console.log(`harness folders left by mutants and removed: ${leftovers}, repository packages kept: ${packagesKept}`);
}
console.log(`mutations: ${selected.length}, survivors: ${survivors}, work folder removed: ${!fs.existsSync(work)}, repository packages kept: ${packagesKept}`);
process.exitCode = survivors === 0 ? 0 : 1;
