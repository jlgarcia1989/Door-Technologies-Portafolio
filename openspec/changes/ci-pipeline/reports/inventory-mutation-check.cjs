'use strict';
// Usage: node inventory-mutation-check.cjs <repository root> <new work folder outside the repository>
// The mutation check of task 3.3 of ci-pipeline. It creates the work folder, which must not exist
// yet, and copies the inventory, its tests and the support modules they load into it. Then it
// applies one mutation at a time to inventory.cjs and runs the inventory's tests. The baseline must
// pass, each mutation must occur exactly once in the source, and the tests must fail for every
// mutation. The work folder is removed at the end, even when the check stops early, and the check
// never removes anything it did not create. Frozen evidence: no later change runs it.

const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const USAGE = 'usage: node inventory-mutation-check.cjs <repository root> <new work folder outside the repository>';
const COPIED = ['inventory.cjs', 'inventory.test.cjs', 'fixture-repository.cjs', 'request-helper.cjs', 'loads-guard.cjs'];
const RUN_LIMIT_MS = 180000;

/** @type {[string, string, string][]} name, the exact text, its replacement */
const MUTATIONS = [
  ['no pdf extension', '|pdf|', '|'],
  ['no fragment refusal', "written === '' || written.startsWith('#')", "written === ''"],
  ['no scheme refusal', 'if (local === null && SCHEME.test(written)) {', 'if (false) {'],
  ['no template detection', "if (value.includes('${')) {", 'if (false) {'],
  ['no host check', "if (url.host !== 'local') {", 'if (false) {'],
  ['no decoding', 'decodeURIComponent(url.pathname)', 'url.pathname'],
  [
    'decoding error thrown',
    "  try {\n    return { kind: 'local', sitePath: decodeURIComponent(url.pathname) };\n  } catch {\n    return UNREADABLE;\n  }",
    "  return { kind: 'local', sitePath: decodeURIComponent(url.pathname) };",
  ],
  ['look-alike origin accepted', 'return /^[/?#]/.test(rest) ? rest : null;', 'return rest;'],
  ['bare origin refused', "  if (rest === '') {\n    return '/';\n  }\n", ''],
  ['no content attribute', '|content|', '|'],
  ['no poster attribute', '|poster|', '|'],
  ['no data-src attribute', '|data-src)', ')'],
  ['attributes in lower case only', '(.*?)\\2/gis;', '(.*?)\\2/gs;'],
  ['content filter dropped', '      continue;\n', ''],
  ['srcset not split', "candidates.split(',')", '[candidates]'],
  ['srcset ignored', 'html.matchAll(SRCSET)', '[].values()'],
  ['inline styles ignored', 'html.matchAll(CSS_URL)', '[].values()'],
  ['inline scripts ignored', "scanScript(scan, code, file, '/', 'inline ');", 'void code;'],
  ['inline label lost', "'/', 'inline ');", "'/', '');"],
  ['import label changed', '(${kindPrefix}import)`', '(${kindPrefix}imports)`'],
  ['import specifiers scanned again', "code.replace(IMPORT_SPECIFIER, '')", 'code'],
  ['query kept in the extension test', 'value.split(/[?#]/)[0]', 'value'],
  ['imports resolve against the root', "scanScript(scan, read(file), file, folderOf(file), '');", "scanScript(scan, read(file), file, '/', '');"],
  ['script strings resolve against the module', "record(scan, 'scriptStrings', value, '/',", "record(scan, 'scriptStrings', value, moduleBase,"],
  ['stylesheets resolve against the root', 'isImport ? match[4] : match[2], folderOf(file),', "isImport ? match[4] : match[2], '/',"],
  ['stylesheet labels swapped', "isImport ? '@import' : 'url'", "isImport ? 'url' : '@import'"],
  ['root file source lost', "'a root file of the site'", "'a root file'"],
  ['robots rule missed', '/^Sitemap:\\s*(\\S+)/gim', '/^Sitemaps:\\s*(\\S+)/gim'],
  ['sitemap label changed', "kind: 'loc'", "kind: 'location'"],
  ['nested files taken as pages', "return !file.includes('/') && file.endsWith('.html');", "return file.endsWith('.html');"],
  ['fragments ignored', '/^components\\/[^/]+\\.html$/.test(name)', 'false'],
  ['modules ignored', "name.startsWith('js/')", "name.startsWith('jsx/')"],
  ['stylesheets ignored', "name.startsWith('css/')", "name.startsWith('cssx/')"],
  ['pages not requested', "request(`/${page}`, ['a page of the site']);", 'void 0;'],
  ['site root not requested', "request('/', ['the site root']);", 'void 0;'],
  ['site root without its file', "sitePath === '/' ? 'index.html' : sitePath.slice(1)", 'sitePath.slice(1)'],
  ['missing index.html passes', "problems.add('index.html is not tracked, so / has nothing to serve');", 'void 0;'],
  ['owned lists ignored', '} else if (Object.hasOwn(owned[listName], sitePath)) {', '} else if (false) {'],
  ['tracked entries never stale', 'problems.add(`stale ${listName} entry ${sitePath} (${owner}): git tracks it now`);', 'void 0;'],
  ['unused entries never stale', '} else if (!found.has(sitePath)) {', '} else if (false) {'],
  ['untracked run-time references pass', '    if (!isTracked(sitePath)) {\n      problems.add(`run-time', '    if (false) {\n      problems.add(`run-time'],
  ['run-time references never stale', '} else if (files.has(sitePath)) {', '} else if (false) {'],
  ['run-time references not requested', 'request(sitePath, [`a run-time reference, owned by ${owner}`]);', 'void 0;'],
  ['no letter-case note', 'const near = trackedByLowerCase.get(fileOf(sitePath).toLowerCase());', 'const near = undefined;'],
  ['no order at all', '  if (a < b) {\n    return -1;\n  }\n  return a > b ? 1 : 0;', '  return 0;'],
  ['unreadable references lost', 'const problems = new Set(scan.unreadable);', 'const problems = new Set();'],
  ['templates not recorded', 'scan.dynamic.add(`${source}: ${resolution.template}`);', 'void 0;'],
  ['sources of a finding unsorted', 'const sorted = [...sources].sort(byCodeUnit);', 'const sorted = [...sources];'],
  ['files unsorted', '      .sort(([a], [b]) => byCodeUnit(a, b))\n', ''],
  ['known missing unsorted', 'knownMissing: findings.knownMissing.sort(bySitePath),', 'knownMissing: findings.knownMissing,'],
  ['not URLs unsorted', 'notUrls: findings.notUrls.sort(bySitePath),', 'notUrls: findings.notUrls,'],
  ['dynamic unsorted', 'dynamic: [...scan.dynamic].sort(byCodeUnit),', 'dynamic: [...scan.dynamic],'],
  ['problems unsorted', 'problems: [...problems].sort(byCodeUnit),', 'problems: [...problems],'],
  ['owned lists not checked', 'if (!isPlainObject(owned)) {', 'if (false) {'],
  ['arrays taken as objects', ' && !Array.isArray(value)', ''],
  ['unknown lists accepted', 'if (!OWNED_LIST_NAMES.includes(name)) {', 'if (false) {'],
  ['malformed lists accepted', 'if (!isPlainObject(list)) {', 'if (false) {'],
  ['site paths not checked', "if (!sitePath.startsWith('/')) {", 'if (false) {'],
  ['blank owner accepted', "if (typeof owner !== 'string' || owner.trim() === '') {", "if (typeof owner !== 'string') {"],
  ['subfolder accepted', "if (toTopLevel.trim() !== '') {", 'if (false) {'],
  ['relative root accepted', "if (typeof repoRoot !== 'string' || !path.isAbsolute(repoRoot)) {", "if (typeof repoRoot !== 'string') {"],
  ['work tree refusal lost', 'throw new Error(`${repoRoot} is not a git work tree`);', "throw new Error('refused');"],
  ['ls-files without -z', "['ls-files', '-z']", "['ls-files']"],
];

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

/**
 * Runs the inventory's tests in the work folder.
 * @param {string} work
 * @returns {{ status: number | null, pass: number, fail: number, cancelled: number }}
 */
function runTests(work) {
  const run = spawnSync(
    process.execPath,
    ['--test', '--test-force-exit', '--require', './test/support/loads-guard.cjs', path.join('test', 'support', 'inventory.test.cjs')],
    { cwd: work, encoding: 'utf8', timeout: RUN_LIMIT_MS, windowsHide: true },
  );
  /** @param {string} name */
  const count = (name) => Number((new RegExp(`^ℹ ${name} (\\d+)$`, 'm').exec(run.stdout ?? '') ?? [])[1] ?? Number.NaN);
  return { status: run.status, pass: count('pass'), fail: count('fail'), cancelled: count('cancelled') };
}

function main() {
  const [repoArg, workArg] = process.argv.slice(2);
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
  const support = path.join(work, 'test', 'support');
  const target = path.join(support, 'inventory.cjs');
  const original = fs.readFileSync(path.join(repoRoot, 'test', 'support', 'inventory.cjs'), 'utf8');
  // Not recursive: it fails, with nothing to remove, if the folder appeared since the check above.
  fs.mkdirSync(work);
  let survivors = 0;
  try {
    fs.mkdirSync(support, { recursive: true });
    for (const file of COPIED) {
      fs.copyFileSync(path.join(repoRoot, 'test', 'support', file), path.join(support, file));
    }
    const baseline = runTests(work);
    console.log(`baseline: exit ${baseline.status}, pass ${baseline.pass}, fail ${baseline.fail}, cancelled ${baseline.cancelled}`);
    if (baseline.status !== 0 || baseline.fail !== 0 || !(baseline.pass > 0)) {
      stop('the baseline does not pass');
    }
    for (const [name, text, replacement] of MUTATIONS) {
      const occurrences = original.split(text).length - 1;
      if (occurrences !== 1) {
        stop(`mutation "${name}": its text occurs ${occurrences} times, not once`);
      }
      fs.writeFileSync(target, original.replace(text, () => replacement));
      const run = runTests(work);
      const caught = run.status !== 0 && run.fail + run.cancelled > 0;
      if (!caught) {
        survivors += 1;
      }
      console.log(`${caught ? 'caught  ' : 'SURVIVED'} ${name}: exit ${run.status}, pass ${run.pass}, fail ${run.fail}, cancelled ${run.cancelled}`);
    }
  } finally {
    fs.rmSync(work, { recursive: true, force: true });
  }
  console.log(`mutations caught: ${MUTATIONS.length - survivors} of ${MUTATIONS.length}`);
  process.exitCode = survivors === 0 ? 0 : 1;
}

try {
  main();
} catch (error) {
  if (!(error instanceof Stopped)) {
    throw error;
  }
  console.error(`stopped: ${error.message}`);
  process.exitCode = 2;
}
