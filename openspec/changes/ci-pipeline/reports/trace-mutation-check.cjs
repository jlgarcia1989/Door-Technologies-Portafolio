'use strict';
// Usage: node trace-mutation-check.cjs <repository root> <new work folder outside the repository>
// The mutation check of task 4.1 of ci-pipeline. It creates the work folder, which must not exist yet,
// with one copy of the trace check, its tests and the test support they load for each worker. Then it
// applies one mutation at a time to one module, runs that module's own tests and, while they pass, the
// tests of the rules and of the command line. The baseline must pass, each mutation's text must occur
// exactly once in its module, a mutated module must still parse, and a test must fail for every
// mutation. The work folder is removed at the end, even when the check stops early, and the check never
// removes anything it did not create. It exits with 0 when every mutation is caught, 1 when one
// survives, and 2 when it cannot run. Frozen evidence: no later change runs it.

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawn } = require('node:child_process');

const USAGE = 'usage: node trace-mutation-check.cjs <repository root> <new work folder outside the repository>';
const TRACE = 'scripts/quality/trace';
const SUPPORT = 'test/support';
const COPIED_SUPPORT = ['fixture-repository.cjs', 'spec-fixtures.cjs', 'loads-guard.cjs'];
const SHARED_TESTS = ['trace-rules.test.mjs', 'trace-check.test.mjs'];
const RUN_LIMIT_MS = 180000;
const WORKERS = Math.min(6, Math.max(1, os.availableParallelism() - 2));

/** @type {Record<string, [string, string, string][]>} module -> name, the exact text, its replacement */
const MUTATIONS = {
  'trace-keys.mjs': [
    ['accents take a hyphen', "    .replace(DIACRITICS, '')\n", ''],
    ['accents not split from their letters', ".normalize('NFD')", ".normalize('NFC')"],
    ['capital letters lost', '    .toLowerCase()\n', ''],
    ['one hyphen for each character', '/[^a-z0-9]+/g', '/[^a-z0-9]/g'],
    ['outer hyphens kept', ".replace(OUTER_HYPHENS, '')", ''],
    ['closing hyphen kept', '/^-|-$/g', '/^-/g'],
    ['a capability alone is a key', '){1,2}$`', '){0,2}$`'],
    ['four parts are a key', '){1,2}$`', '){1,3}$`'],
    ['the start of a key is enough', '){1,2}$`', '){1,2}`'],
    ['a list with one key is a key', "typeof value === 'string' && TRACE_KEY", 'TRACE_KEY'],
  ],
  'openspec-specs.mjs': [
    ['tildes open no code block', '|~{3,})(.*)/', ')(.*)/'],
    ['an indented fence opens nothing', '/^\\s*(`{3,}|~{3,})(.*)/', '/^(`{3,}|~{3,})(.*)/'],
    ['a fence with text after it closes', '|~{3,})\\s*$/', '|~{3,})/'],
    ['inline code opens a code block', " && !(marker.startsWith('`') && info.includes('`'))", ''],
    ['a backtick after tildes opens nothing', "marker.startsWith('`') && info", 'info'],
    ['any marker closes a code block', 'closing[0] === fence[0] && ', ''],
    ['a shorter fence closes a code block', ' && closing.length >= fence.length', ''],
    ['the opening fence is text', 'return { content, fenced: opens };', 'return { content, fenced: false };'],
    ['headings count inside a code block', 'line.fenced ? null : pattern.exec(line.content)', 'pattern.exec(line.content)'],
    ['a scenario heading does not end the text', 'const HEADING = /^#{1,6}\\s/;', 'const HEADING = /^#{1,3}\\s/;'],
    ['a level-3 heading stays in the scenario', '/^#{1,3}\\s/', '/^#{1,2}\\s/'],
    ['the case of Requirement matters', '/^###\\s*Requirement:(.+)$/i', '/^###\\s*Requirement:(.+)$/'],
    ['a scenario needs its label', '/^####\\s+(.*)$/', '/^####\\s+(Scenario:.*)$/i'],
    ['the case of Scenario matters', '/^Scenario:\\s*/i', '/^Scenario:\\s*/'],
    ['a final number sign is always cut', '/[ \\t]+#+[ \\t]*$/', '/#+[ \\t]*$/'],
    ['closing number signs kept', ".replace(CLOSING_SEQUENCE, '')", ''],
    ['the case of Requirements matters', "title.toLowerCase() === 'requirements'", "title === 'Requirements'"],
    ['text above the first section breaks the reader', 'sections.at(-1)?.lines.push(line);', 'sections.at(-1).lines.push(line);'],
    ['the text runs past the first heading', '.slice(0, end === -1 ? lines.length : end)', '.slice(0)'],
    ['a text without a heading after it loses its last line', '.slice(0, end === -1 ? lines.length : end)', '.slice(0, end)'],
    ['code blocks count as text', '    .filter((line) => !line.fenced)\n', ''],
    ['the spaces around a line count as text', '    .map((line) => line.content.trim())\n', '    .map((line) => line.content)\n'],
    ['blank lines count as text', "    .filter((line) => line !== '');", ';'],
    ['metadata counts as text', '(line) => !METADATA.test(line)', '() => true'],
    ['a text of metadata only is lost', '(prose.length > 0 ? prose : written)', 'prose'],
    ['blank lines fill a scenario', " && line.content.trim() !== ''", ''],
    ['every scenario is empty', 'current.empty = false;', 'void current;'],
    ['the raw block loses its heading', '[block.heading, ...block.lines', '[...block.lines'],
    ['REMOVED takes no bullet', '\n      ?? matchOutsideCode({ ...line, content: line.content.trim() }, REMOVED_BULLET);', ';'],
    ['REMOVED takes no plus sign', 'const REMOVED_BULLET = /^[-*+]', 'const REMOVED_BULLET = /^[-*]'],
    ['REMOVED needs backticks', '`?###\\s*Requirement:(.+?)`?$/;\nconst RENAME', '`###\\s*Requirement:(.+?)`?$/;\nconst RENAME'],
    ['RENAMED needs a bullet', '(?:[-*+]\\s*)?(FROM|TO)', '(?:[-*+]\\s*)(FROM|TO)'],
    ['a rename line without its pair is read', "if ((side === 'TO') !== (from !== null)) {", 'if (false) {'],
    ['a last FROM without its TO is dropped', "  if (from !== null) {\n    throw new DeltaError('a RENAMED FROM or TO line has no pair');\n  }\n  return pairs;", '  return pairs;'],
    ['the case of a delta section matters', 'title.toLowerCase() === `${operation} requirements`', 'title === `${operation.toUpperCase()} Requirements`'],
    ['only the first section of an operation counts', '    .map(({ lines }) => lines);\n  const delta', '    .map(({ lines }) => lines).slice(0, 1);\n  const delta'],
    ['a delta without an operation is read', 'if (delta.renamed.length + delta.removed.length + delta.modified.length + delta.added.length === 0) {', 'if (false) {'],
    ['spacing tells names apart', "name.toLowerCase().replace(/\\s+/g, ' ')", 'name.toLowerCase()'],
    ['case tells names apart', "name.toLowerCase().replace(/\\s+/g, ' ')", "name.replace(/\\s+/g, ' ')"],
    ['similar names accepted', 'if (similar !== undefined) {', 'if (false) {'],
    ['a rename cannot change only the case', 'requirement.name !== otherName && ', ''],
    ['a synced rename is refused', 'if (place === -1 && isTaken) {', 'if (false) {'],
    ['a missing name is taken as a synced rename', 'if (place === -1 && isTaken) {', 'if (place === -1) {'],
    ['a rename may take a name in use', '  if (isTaken) {', '  if (false) {'],
    ['a renamed block keeps its old heading', 'raw: [`### Requirement: ${to}`, ...body].join(\'\\n\') };', 'raw: spec[place].raw };'],
    ['a renamed block keeps its old source', 'name: to, source, raw: [', 'name: to, raw: ['],
    ['REMOVED removes nothing', 'spec.splice(place, 1);', 'void 0;'],
    ['MODIFIED may drop a scenario', 'if (copy === -1) {', 'if (false) {'],
    ['MODIFIED may drop a copy of a scenario', '    titles.splice(copy, 1);\n', ''],
    ['MODIFIED changes nothing', 'spec[place] = requirement;', 'void 0;'],
    ['ADDED may change a requirement', '} else if (spec[place].raw !== requirement.raw) {', '} else if (false) {'],
    ['a synced ADDED is refused', '} else if (spec[place].raw !== requirement.raw) {', '} else {'],
    ['a new capability takes MODIFIED', 'if (spec === undefined && delta.modified.length + delta.renamed.length > 0) {', 'if (false) {'],
    ['a new capability takes RENAMED', 'delta.modified.length + delta.renamed.length > 0', 'delta.modified.length > 0'],
    ['the given spec changes', 'const merged = [...(spec ?? [])];', 'const merged = spec ?? [];'],
    [
      'REMOVED before RENAMED',
      '  delta.renamed.forEach((rename) => applyRename(merged, rename, delta.source));\n  delta.removed.forEach((name) => applyRemoval(merged, name));\n',
      '  delta.removed.forEach((name) => applyRemoval(merged, name));\n  delta.renamed.forEach((rename) => applyRename(merged, rename, delta.source));\n',
    ],
    [
      'ADDED before REMOVED',
      '  delta.removed.forEach((name) => applyRemoval(merged, name));\n  delta.modified.forEach((requirement) => applyModification(merged, requirement));\n  delta.added.forEach((requirement) => applyAddition(merged, requirement));\n',
      '  delta.added.forEach((requirement) => applyAddition(merged, requirement));\n  delta.removed.forEach((name) => applyRemoval(merged, name));\n  delta.modified.forEach((requirement) => applyModification(merged, requirement));\n',
    ],
    ['renames are not stated', 'return [...renamed, ...stated];', 'return stated;'],
    ['a renamed and changed requirement is stated twice', '    .filter(({ to }) => !stated.some(({ name }) => name === to))\n', ''],
    ['a stated rename loses its scenarios', 'scenarios: current?.scenarios ?? []', 'scenarios: []'],
  ],
  'spec-tags.mjs': [
    ['a capital letter hides a tag', '/^\\s*\\/\\/\\s*spec\\s*:/i', '/^\\s*\\/\\/\\s*spec\\s*:/'],
    ['any spacing makes a tag', '/^\\s*\\/\\/ spec: (\\S+)\\s*$/', '/^\\s*\\/\\/\\s*spec:\\s*(\\S+)\\s*$/'],
    ['text after the key is accepted', '(\\S+)\\s*$/;\nconst TEST_CALL', '(\\S+)/;\nconst TEST_CALL'],
    ['an awaited test is no test', '(?:await\\s+)?', ''],
    ['it is no test', '(?:test|it|describe|suite)', '(?:test|describe|suite)'],
    ['suite is no test', '(?:test|it|describe|suite)', '(?:test|it|describe)'],
    ['a hook is a test', '(?:\\.(?:only|skip|todo))?', '(?:\\.\\w+)?'],
    ['a skipped test is no test', '(?:only|skip|todo)', '(?:only|todo)'],
    ['a strict directive ends the header', "|(['\"])use strict\\1;?\\s*)?$/", ')?$/'],
    ['a hashbang ends the header', " && !(index === 0 && line.startsWith('#!'))", ''],
    ['a file without code has no header', 'firstCode === -1 ? lines.length : firstCode', 'firstCode'],
    ['tags of commented tests count', "withoutBlockComments(text.split('\\n'))", "text.split('\\n')"],
    ['code after a block comment is lost', 'rest = rest.slice(end + 2);', "return '';"],
    ['a block comment ends on its own opening', "isOpen ? 0 : rest.indexOf('/*') + 2", '0'],
    ['a block comment lasts one line', "      if (isOpen) {\n        return '';", "      if (isOpen) {\n        isOpen = false;\n        return '';"],
    ['tags do not stack', 'while (next < lines.length && TAG_LIKE.test(lines[next])) {', 'while (false) {'],
    ['a tag at the top belongs to nothing', 'index < header || ', ''],
    ['a malformed key is accepted', 'key: isTraceKey(key) ? key : null', 'key: key ?? null'],
    ['lines counted from zero', 'line: index + 1', 'line: index'],
    ['a tag keeps its indentation', 'written: line.trim()', 'written: line'],
  ],
  'trace-registries.mjs': [
    ['a list is an object', ' && !Array.isArray(value)', ''],
    ['null is an object', 'value !== null && typeof value', 'typeof value'],
    ['blank strings accepted', " && value.trim() !== ''", ''],
    ['a day past the end of its month accepted', "return !Number.isNaN(time) && new Date(time).toISOString().startsWith(value);", 'return !Number.isNaN(time);'],
    ['a day in any form accepted', "if (typeof value !== 'string' || !DAY.test(value)) {", "if (typeof value !== 'string') {"],
    ['a missing registry is empty', '    return unusable(`${name} is missing`);', '    return { value: { version: 1 }, problems: [] };'],
    ['any version accepted', 'isPlainObject(value) && value.version === 1', 'isPlainObject(value)'],
    ['approval without a reference', "['by', 'reference']", "['by']"],
    ['approval without a name', "['by', 'reference']", "['reference']"],
    ['approval without a date', 'return isDay(approval.on) ? problems', 'return true ? problems'],
    ['approval not checked', '    ...approvalProblems(value.approval),\n', ''],
    ['rule not checked', "    ...(isFilledString(value.rule) ? [] : ['rule must be a non-empty string']),\n", ''],
    ['unknown fields accepted', '(field) => !SCOPE_ENTRY_FIELDS.includes(field)', '() => false'],
    ['a change classified twice', 'if (classified.has(change)) {', 'if (false) {'],
    ['a change that is not active', 'if (!activeChanges.includes(change)) {', 'if (false) {'],
    ['any scope accepted', "if (scope !== 'in' && scope !== 'out') {", 'if (false) {'],
    ['out of scope without a reason', "if (scope === 'out' && !isFilledString(reason)) {", 'if (false) {'],
    ['an active change not classified', 'activeChanges.filter((change) => !classified.has(change))', 'activeChanges.filter(() => false)'],
    ['an invalid scope is still used', 'changes: problems.length > 0 ? [] : ', 'changes: '],
    ['a case without an id', 'return ids.every(isFilledString)', 'return true'],
    ['a missing checklist index is empty', 'if (cases === null) {', 'if (false) {'],
    ['a malformed key gets another message', 'if (!isTraceKey(key)) {', 'if (false) {'],
    ['a mark without a case', 'if (!isFilledString(id)) {', 'if (false) {'],
    ['a mark on an unknown key', 'if (!knownKeys.has(key)) {', 'if (false) {'],
    ['a mark on an unknown case', 'return cases.has(id) ? null', 'return true ? null'],
    ['an absolute path to the index', 'path.win32.isAbsolute(checklistIndex) || ', ''],
    ['a Windows path to the index', 'path.win32.isAbsolute', 'path.posix.isAbsolute'],
    ['a path to the index with ..', " || checklistIndex.split(/[\\\\/]/).includes('..')", ''],
    ['a path to the index with ..\\', 'checklistIndex.split(/[\\\\/]/)', "checklistIndex.split('/')"],
    ['marks that are no list', "return Array.isArray(marks) ? null : 'marks must be an array';", 'return null;'],
    ['a broken checklist index ignored', 'if (indexProblems.length > 0) {', 'if (false) {'],
    ['invalid marks still cover', 'marks: judged.filter(({ problem }) => problem === null).map(', 'marks: judged.map('],
    ['a floor with decimals', 'Number.isInteger(floor) && ', ''],
    ['a floor under 0', 'Number(floor) >= 0 && ', ''],
    ['a floor over 100', ' && Number(floor) <= 100', ''],
    ['floors without a basis', 'if (!isFilledString(basis)) {', 'if (false) {'],
    ['invalid floors still used', 'floors: problems.length > 0 ? null : ', 'floors: '],
  ],
  'trace-report.mjs': [
    ['line breaks break the report', "return text.replace(/\\s+/g, ' ').trim();", 'return text;'],
    ['a missing floor is a number', "floor === null ? 'none' : ", ''],
    ['a pipe breaks the table', ".replaceAll('|', '\\\\|')", ''],
    ['everything is covered', "covered ? 'covered' : 'not covered'", "'covered'"],
    ['scenarios without a row', '[requirement, ...requirement.scenarios]', '[requirement]'],
    ['manual cases without a mention', ', ...manual.map((id) => `manual case ${id}`)', ''],
    ['a requirement covered by its scenarios reads as uncovered', "covered ? 'all of its scenarios' : 'nothing yet'", "'nothing yet'"],
    ['a change without requirements says nothing', " || 'no requirement'", ''],
    ['empty sections stay', 'return lines.length > 0 ? [`## ${title}`', 'return true ? [`## ${title}`'],
    ['the reason of a change is lost', '(${onOneLine(reason)})', '()'],
    ['the job summary is overwritten', 'fs.appendFileSync(summaryPath, markdown);', 'fs.writeFileSync(summaryPath, markdown);'],
    ['the job summary gets nothing', 'if (summaryPath) {', 'if (false) {'],
    ['an empty summary path is written', 'if (summaryPath) {', 'if (summaryPath !== undefined) {'],
    ['the file name holds the time', ".slice(0, 'YYYY-MM-DD'.length)", ''],
  ],
  'trace-repository.mjs': [
    ['a relative root accepted', 'if (!path.isAbsolute(repoRoot)) {', 'if (false) {'],
    ['a folder without git gets another refusal', 'throw new RootError(`${repoRoot} is not a git work tree`, { cause: error });', 'throw error;'],
    ['a subfolder accepted as the root', "if (pathToTopLevel !== '') {", 'if (false) {'],
    ['tracked files skipped', "'--cached', ", ''],
    ['new files skipped', "'--others', ", ''],
    ['names split at line ends', "'ls-files', '-z'", "'ls-files'"],
    ['ignored files read', ", '--exclude-standard'", ''],
    ['deleted files read', ' && fs.existsSync(path.join(repoRoot, file))', ''],
    ['files in the order of git', 'fs.existsSync(path.join(repoRoot, file))).sort());', 'fs.existsSync(path.join(repoRoot, file))));'],
    ['the byte-order mark stays', ".replace(/^\\uFEFF/, '')", ''],
    ['Windows line ends stay', ".replace(/\\r\\n?/g, '\\n')", ''],
    ['files outside the list read', '(files.has(file)', '(true'],
  ],
  'trace-rules.mjs': [
    ['a file is taken as a change', 'parts.length > 1 && ', ''],
    ['the archive is a change', "parts[0] !== 'archive' && ", ''],
    ['a hidden folder is a change', " && !parts[0].startsWith('.')", ''],
    ['a spec outside a capability read', "capability !== '' && ", ''],
    ['a hidden capability read', " && !capability.split('/').some((part) => part.startsWith('.'))", ''],
    ['nested capabilities read', 'return specs.filter((spec) => !nested.includes(spec));', 'return specs;'],
    ['nested capabilities pass', '  problems.push(...nested.map(({ file }) => `${file}: nested capability folders are not supported`));\n', ''],
    ['a refused delta passes', '      problems.push(`change ${change}, capability ${capability}: ${error.message}`);\n', ''],
    ['a title without a key passes', "if (slug === '') {", 'if (false) {'],
    ['a shared key passes', 'if (taken.has(key)) {', 'if (false) {'],
    ['the capability is not a slug', "keyFor('requirement', slugify(capability), name)", "keyFor('requirement', capability, name)"],
    ['empty scenarios count', '      .filter(({ empty }) => !empty)\n', ''],
    ['changes out of scope are merged', "changes.filter(({ scope }) => scope === 'in')", 'changes'],
    ['requirements in the order of the files', '  inScope.sort((a, b) => (a.key < b.key ? -1 : 1));\n', ''],
    ['a malformed tag reads as stale', 'if (key === null) {\n    return `malformed', 'if (false) {\n    return `malformed'],
    ['a detached tag passes', 'if (!attached) {', 'if (false) {'],
    ['a stale tag passes', 'return knownKeys.has(key) ? null', 'return true ? null'],
    ['only .cjs tests read', '/\\.test\\.[cm]?js$/', '/\\.test\\.cjs$/'],
    ['every script is a test', '/\\.test\\.[cm]?js$/', '/\\.[cm]?js$/'],
    ['manual marks cover nothing', 'tests.length + manual.length > 0', 'tests.length > 0'],
    ['a requirement needs its own key', 'covered: own.covered || areAllCovered', 'covered: own.covered'],
    ['the own key of a requirement is ignored', 'covered: own.covered || areAllCovered', 'covered: areAllCovered'],
    ['a requirement without scenarios is covered', 'scenarios.length > 0 && scenarios.every', 'scenarios.every'],
    ['one scenario covers its requirement', 'scenarios.every(({ covered }) => covered)', 'scenarios.some(({ covered }) => covered)'],
    ['percentages rounded', 'Math.floor((covered * 10000) / total)', 'Math.round((covered * 10000) / total)'],
    ['nothing in scope gives no percentage', 'total === 0 ? 100 : ', ''],
    ['a percentage at its floor fails', 'percent >= floor', 'percent > floor'],
    ['any percentage passes', 'floor === null || percent >= floor', 'true'],
    ['the check always passes', 'passed: found.failures.length === 0', 'passed: true'],
    ['an invalid scope does not stop the run', 'if (scope.problems.length > 0) {', 'if (false) {'],
    ['the keys of changes out of scope are unknown', '[...inScope, ...outOfScope.flatMap(({ requirements }) => requirements)]', '[...inScope]'],
    ['the keys of scenarios are unknown', '[key, ...scenarios.map((scenario) => scenario.key)]', '[key]'],
    ['a text of 500 characters fails', 'text.length > REQUIREMENT_TEXT_LIMIT', 'text.length >= REQUIREMENT_TEXT_LIMIT'],
    ['a text of 501 characters passes', 'REQUIREMENT_TEXT_LIMIT = 500', 'REQUIREMENT_TEXT_LIMIT = 501'],
    ['problems of the specs pass', '    ...specProblems,\n', ''],
    ['long texts pass', 'if (text.length > REQUIREMENT_TEXT_LIMIT) {', 'if (false) {'],
    ['problems of the tags pass', '    ...tagProblems,\n', ''],
    ['problems of the marks pass', '    ...markProblems,\n', ''],
    ['problems of the floors pass', '    ...floorFileProblems,\n', ''],
    ['requirements under their floor pass', "    ...floorProblems('requirements', totals.requirements),\n", ''],
    ['scenarios under their floor pass', "    ...floorProblems('scenarios', totals.scenarios),\n", ''],
  ],
  'trace-check.mjs': [
    ['several roots accepted', 'if (args.length > 1) {', 'if (false) {'],
    ['the default root is wrong', "new URL('../../..', import.meta.url)", "new URL('../..', import.meta.url)"],
    ['failures not listed', '    report.failures.forEach((failure) => console.error(`- ${failure}`));\n', ''],
    ['a failure exits with 0', 'return report.passed ? 0 : 1;', 'return 0;'],
    ['a wrong root exits with 1', 'return 2;', 'return 1;'],
    ['the job summary is never named', 'process.env.GITHUB_STEP_SUMMARY', 'undefined'],
    ['a wrong root throws', 'if (!(error instanceof RootError)) {', 'if (true) {'],
    ['every outcome reads as a pass', "passed ? 'pass' : 'fail'", "'pass'"],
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

/**
 * @param {string} cwd
 * @param {string[]} args
 * @returns {Promise<{ status: number | null, output: string }>}
 */
function runNode(cwd, args) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, args, { cwd, stdio: ['ignore', 'pipe', 'ignore'], timeout: RUN_LIMIT_MS, windowsHide: true });
    let output = '';
    child.stdout.setEncoding('utf8').on('data', (chunk) => {
      output += chunk;
    });
    child.on('error', reject);
    child.on('close', (status) => resolve({ status, output }));
  });
}

/** @typedef {{ status: number | null, pass: number, fail: number, cancelled: number }} Run */

/**
 * Runs one test file of the trace check in a work copy.
 * @param {string} copy
 * @param {string} testFile
 * @returns {Promise<Run>}
 */
async function runTests(copy, testFile) {
  const { status, output } = await runNode(copy, ['--test', '--test-force-exit', '--require', `./${SUPPORT}/loads-guard.cjs`, `${TRACE}/${testFile}`]);
  /** @param {string} name */
  const count = (name) => Number((new RegExp(`^ℹ ${name} (\\d+)$`, 'm').exec(output) ?? [])[1] ?? Number.NaN);
  return { status, pass: count('pass'), fail: count('fail'), cancelled: count('cancelled') };
}

/** @param {Run} run */
const describeRun = ({ status, pass, fail, cancelled }) => `exit ${status}, pass ${pass}, fail ${fail}, cancelled ${cancelled}`;

/**
 * @param {string} module
 * @returns {string[]} the test files that may catch a mutation of the module, its own tests first
 */
const testFilesOf = (module) => [...new Set([module.replace('.mjs', '.test.mjs'), ...SHARED_TESTS])];

/**
 * Copies what the tests need into a new work copy.
 * @param {string} repoRoot
 * @param {string} copy
 */
function makeCopy(repoRoot, copy) {
  const scripts = fs.readdirSync(path.join(repoRoot, TRACE)).filter((file) => file.endsWith('.mjs'));
  for (const [folder, files] of /** @type {[string, string[]][]} */ ([[TRACE, scripts], [SUPPORT, COPIED_SUPPORT]])) {
    fs.mkdirSync(path.join(copy, folder), { recursive: true });
    files.forEach((file) => fs.copyFileSync(path.join(repoRoot, folder, file), path.join(copy, folder, file)));
  }
}

/** @typedef {{ module: string, name: string, original: string, mutated: string }} Mutation */

/**
 * @param {string} repoRoot
 * @returns {Mutation[]}
 */
function readMutations(repoRoot) {
  return Object.entries(MUTATIONS).flatMap(([module, mutations]) => {
    const original = fs.readFileSync(path.join(repoRoot, TRACE, module), 'utf8');
    return mutations.map(([name, text, replacement]) => {
      const occurrences = original.split(text).length - 1;
      if (occurrences !== 1) {
        stop(`${module}, mutation "${name}": its text occurs ${occurrences} times, not once`);
      }
      return { module, name, original, mutated: original.replace(text, () => replacement) };
    });
  });
}

/**
 * @param {string} copy
 * @param {Mutation} mutation
 * @returns {Promise<boolean>} whether a test failed
 */
async function isCaught(copy, { module, name, original, mutated }) {
  const target = path.join(copy, TRACE, module);
  fs.writeFileSync(target, mutated);
  try {
    if ((await runNode(copy, ['--check', target])).status !== 0) {
      stop(`${module}, mutation "${name}": the mutated module does not parse`);
    }
    for (const testFile of testFilesOf(module)) {
      const run = await runTests(copy, testFile);
      if (run.status !== 0 && run.fail + run.cancelled > 0) {
        console.log(`caught   ${module}, ${name}: ${testFile}, ${describeRun(run)}`);
        return true;
      }
    }
  } finally {
    fs.writeFileSync(target, original);
  }
  console.log(`SURVIVED ${module}, ${name}`);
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

async function main() {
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
  const mutations = readMutations(repoRoot);
  const total = mutations.length;
  let caught = 0;
  // Not recursive: it fails, with nothing to remove, if the folder appeared since the check above.
  fs.mkdirSync(work);
  try {
    const copies = Array.from({ length: WORKERS }, (_, index) => path.join(work, `copy-${index + 1}`));
    copies.forEach((copy) => makeCopy(repoRoot, copy));
    const testFiles = [...new Set(Object.keys(MUTATIONS).flatMap(testFilesOf))];
    await allEnded(testFiles.map(async (testFile, index) => {
      const run = await runTests(copies[index % copies.length], testFile);
      console.log(`baseline ${testFile}: ${describeRun(run)}`);
      if (run.status !== 0 || run.fail !== 0 || !(run.pass > 0)) {
        stop(`the baseline of ${testFile} does not pass`);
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
  process.exitCode = caught === total ? 0 : 1;
}

main().catch((error) => {
  if (!(error instanceof Stopped)) {
    throw error;
  }
  console.error(`stopped: ${error.message}`);
  process.exitCode = 2;
});
