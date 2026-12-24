'use strict';
// Usage: node coverage-mutation-check.cjs <repository root> <new work folder outside the repository>
// The mutation check of section 6 of ci-pipeline's tasks: the coverage gates, and the modules of the
// trace check that they share or that changed with them. mutation-engine.cjs says how it works.

const { runMutationCheck } = require('./mutation-engine.cjs');

const TRACE = 'scripts/quality/trace';
const COVERAGE = 'scripts/quality/coverage';
const RULES_TEST = `${COVERAGE}/coverage-rules.test.mjs`;

/** @param {string} module @returns {string} the test file next to a module */
const ownTest = (module) => module.replace('.mjs', '.test.mjs');

runMutationCheck({
  name: 'coverage-mutation-check.cjs',
  copied: ['server.js', 'package.json', 'project-structure.json', 'scripts', 'test'],
  files: {
    [`${TRACE}/registry-file.mjs`]: {
      tests: [ownTest(`${TRACE}/registry-file.mjs`)],
      mutations: [
        ['a list is an object', ' && !Array.isArray(value)', ''],
        ['null is an object', 'value !== null && typeof value', 'typeof value'],
        ['a blank text is filled', " && value.trim() !== ''", ''],
        ['a missing registry is empty', '    return unusable(`${name} is missing`);', '    return { value: { version: 1 }, problems: [] };'],
        ['any version is accepted', 'isPlainObject(value) && value.version === 1', 'isPlainObject(value)'],
        ['a version written as text is accepted', 'value.version === 1', 'Number(value.version) === 1'],
      ],
    },
    [`${TRACE}/floors.mjs`]: {
      tests: [ownTest(`${TRACE}/floors.mjs`)],
      mutations: [
        ['percentages are rounded', 'Math.floor((covered', 'Math.round((covered'],
        ['nothing to cover is 0 %', 'total === 0 ? 100 :', 'total === 0 ? 0 :'],
        ['a floor with decimals', 'Number.isInteger(floor) && ', ''],
        ['a floor under 0', 'Number(floor) >= 0 && ', ''],
        ['a floor over 100', ' && Number(floor) <= 100', ''],
        ['floors without a basis', 'if (!isFilledString(entry.basis)) {', 'if (false) {'],
        ['the floors of the first project', 'value.projects[project]', 'Object.values(value.projects)[0]'],
        ['only the first measure is checked', '  const problems = measures\n', '  const problems = measures.slice(0, 1)\n'],
        ['invalid floors are used', 'floors: problems.length > 0 ? null : floors', 'floors'],
      ],
    },
    [`${TRACE}/command-line.mjs`]: {
      tests: [ownTest(`${TRACE}/command-line.mjs`)],
      mutations: [
        ['several roots are accepted', 'if (args.length > 1) {', 'if (false) {'],
        ['the wrong folder without a root', "new URL('../../..'", "new URL('../..'"],
        ['every error is about the root', 'if (!(error instanceof RootError)) {', 'if (false) {'],
        ['a wrong root gives 1', 'return 2;', 'return 1;'],
        ['the command has no name', '`${name}: ${error.message}`', 'error.message'],
        ['the body gives no exit code', 'return run(openRepository(repoRoot), repoRoot);', 'run(openRepository(repoRoot), repoRoot);\n    return 0;'],
      ],
    },
    [`${TRACE}/spec-tags.mjs`]: {
      tests: [ownTest(`${TRACE}/spec-tags.mjs`)],
      mutations: [
        ['any name that ends with test.js is a test file', 'const TEST_FILE = /\\.test', 'const TEST_FILE = /test'],
        ['a test file may go on after its extension', '[cm]?js$/;\nconst TAG_LIKE', '[cm]?js/;\nconst TAG_LIKE'],
        ['only .test.js is a test file', 'const TEST_FILE = /\\.test\\.[cm]?js$/', 'const TEST_FILE = /\\.test\\.js$/'],
      ],
    },
    [`${TRACE}/trace-rules.mjs`]: {
      tests: [ownTest(`${TRACE}/trace-rules.mjs`)],
      mutations: [
        ['tags are read in every file', 'repository.files.filter(isTestFile)', 'repository.files'],
        ['every percentage is 100', 'percent: percentOf(covered, total)', 'percent: percentOf(total, total)'],
      ],
    },
    [`${TRACE}/trace-registries.mjs`]: {
      tests: [ownTest(`${TRACE}/trace-registries.mjs`)],
      mutations: [
        ['the floors of another project', "project: 'traceability'", "project: 'trace'"],
        ['no floor for the scenarios', "measures: ['requirements', 'scenarios']", "measures: ['requirements']"],
      ],
    },
    [`${TRACE}/trace-check.mjs`]: {
      tests: [ownTest(`${TRACE}/trace-check.mjs`)],
      mutations: [
        ['a failure passes', 'return report.passed ? 0 : 1;', 'return 0;'],
        ['the job summary gets nothing', 'summaryPath: process.env.GITHUB_STEP_SUMMARY', 'summaryPath: undefined'],
        ['the arguments are not read', 'process.argv.slice(2)', '[]'],
        ['the failures are not listed', '    report.failures.forEach((failure) => console.error(`- ${failure}`));\n', ''],
      ],
    },
    [`${COVERAGE}/lcov.mjs`]: {
      tests: [ownTest(`${COVERAGE}/lcov.mjs`)],
      mutations: [
        ['backslashes stay in the paths', ".replaceAll('\\\\', '/')", ''],
        ['Windows line ends stay', 'text.split(/\\r?\\n/)', "text.split('\\n')"],
        ['a line may have two hit counts', 'return isFirst;', 'return true;'],
        ['text after a hit count is accepted', 'const LINE_HITS = /^DA:(\\d+),(\\d+)$/', 'const LINE_HITS = /^DA:(\\d+),(\\d+)/'],
        ['the hits of a branch come from another column', '\\d+,\\d+,(\\d+)$/', '\\d+,(\\d+),\\d+$/'],
        ['branches are lost', '    branches.push({ line, hits });\n', ''],
        ['any record is accepted', "record !== '' && !NOT_USED.test(record)", 'false'],
        ['records outside a file are accepted', '(current === null || !addHits(', '(current !== null && !addHits('],
        ['a file may be listed twice', ' && !report.has(file)', ''],
        ['a file may start inside another', 'if (current === null && file !== undefined', 'if (file !== undefined'],
        ['an end outside a file is accepted', 'current !== null && record === END_OF_FILE', 'record === END_OF_FILE'],
        ['a cut report is accepted', "  if (current !== null) {\n    throw new LcovError(`the coverage report ends", "  if (false) {\n    throw new LcovError(`the coverage report ends"],
        ['a report without files is accepted', 'if (report.size === 0) {', 'if (false) {'],
        ['lines counted from zero', 'line ${index + 1} of', 'line ${index} of'],
      ],
    },
    [`${COVERAGE}/coverage-scope.mjs`]: {
      tests: [ownTest(`${COVERAGE}/coverage-scope.mjs`)],
      mutations: [
        ['a project may be a list', 'if (!isPlainObject(project)) {', 'if (project === null) {'],
        ['unknown fields are accepted', '.filter((field) => !GLOB_FIELDS.some((known) => known === field))', '.filter(() => false)'],
        ['a glob may be blank', ' && project[field].every(isFilledString)', ''],
        ['a project may measure nothing', "(isEmpty ? [`projects.${name}.include must not be empty`] : [])", '[]'],
        ['the rule is not checked', "    ...(isFilledString(value.rule) ? [] : ['rule must be a non-empty string']),\n", ''],
        ['a scope may have no project', "    ...(entries.length > 0 ? [] : ['projects must be an object with at least one project']),\n", ''],
        ['an invalid scope is used', 'projects: problems.length > 0 ? [] : projects', 'projects'],
        ['test files are source code', '[...testGlobs, ...projects.flatMap(({ fixtures }) => fixtures)]', 'projects.flatMap(({ fixtures }) => fixtures)'],
        ['fixtures are source code', '[...testGlobs, ...projects.flatMap(({ fixtures }) => fixtures)]', 'testGlobs'],
        ['an include glob may match tests only', "field === 'include' ? [code, 'source file']", "field === 'include' ? [files, 'source file']"],
        ['a glob may match nothing', '.filter((glob) => !candidates.some((file) => matchesAny(file, [glob])))', '.filter(() => false)'],
        ['a test file may never run', 'isTestFile(file) && !matchesAny(file, testGlobs)', 'false'],
        ['every file that no test glob matches is a problem', 'isTestFile(file) && !matchesAny', '!matchesAny'],
        ['every project measures all the code', 'code.filter((file) => matchesAny(file, include))', 'code'],
        ['only the first glob counts', 'return globs.some(', 'return globs.slice(0, 1).some('],
        ['the manifest may hold no app', 'names.length > 0 && ', ''],
        ['an app may have no name', 'names.length > 0 && names.every(isFilledString)', 'names.length > 0'],
        ['a scope with problems is matched to the files', '  if (scope.problems.length > 0) {', '  if (false) {'],
        ['the problems of the manifest are ignored', '...manifestProblems, ', ''],
        ['an app may be missing', '.filter((app) => !sources.has(app))', '.filter(() => false)'],
        ['no project is an app', 'isApp: apps.includes(project.name)', 'isApp: false'],
        ['a project with problems is measured', 'projects: found.length > 0 ? [] : projects', 'projects'],
      ],
    },
    [`${COVERAGE}/coverage-scope.json`]: {
      tests: [ownTest(`${COVERAGE}/coverage-scope.mjs`), ownTest(`${COVERAGE}/test-command.mjs`)],
      mutations: [
        ['the tests of the scripts are left out', '"tests": ["scripts/**/*.test.mjs"]', '"tests": []'],
        ['a tests glob matches nothing', '"scripts/**/*.test.mjs"', '"scripts/**/*.test.mjs", "e2e/**/*.test.mjs"'],
        ['the server is not measured', '"include": ["server.js", ', '"include": ['],
        ['the harness is a fixture', '"test/support/spec-fixtures.cjs"', '"test/support/provider-*.cjs"'],
      ],
    },
    'package.json': {
      tests: [ownTest(`${COVERAGE}/test-command.mjs`)],
      mutations: [
        ['npm test loses a glob', ' \\"scripts/**/*.test.mjs\\"', ''],
        ['npm test loses the loads guard', ' --require ./test/support/loads-guard.cjs', ''],
        ['the coverage run is something else', '"node scripts/quality/coverage/run-coverage.mjs"', '"node --test --experimental-test-coverage"'],
      ],
    },
    [`${COVERAGE}/test-command.mjs`]: {
      tests: [ownTest(`${COVERAGE}/test-command.mjs`)],
      mutations: [
        ['a hanging test keeps the run alive', "'--test-force-exit', ", ''],
        ['files that never load are not reported', "    '--test-coverage-include-all',\n", ''],
        ['fixtures are reported', ', ...projects.flatMap(({ fixtures }) => fixtures)', ''],
        ['Node.js chooses what to leave out', '    ...excluded.map((glob) => `--test-coverage-exclude=${glob}`),\n', ''],
        ['the globs have no quotes', '`"${glob}"`', 'glob'],
        ['only the tests of the first project run', 'return projects.flatMap(({ tests }) => tests);', 'return projects.slice(0, 1).flatMap(({ tests }) => tests);'],
      ],
    },
    [`${COVERAGE}/run-coverage.mjs`]: {
      tests: [ownTest(`${COVERAGE}/run-coverage.mjs`)],
      mutations: [
        ['an earlier report stays', '    fs.rmSync(reportPath, { force: true });\n', ''],
        ['the problems of the scope are ignored', 'if (problems.length > 0) {', 'if (false) {'],
        ['the problems are not listed', '      problems.forEach((problem) => console.error(`${NAME}: ${problem}`));\n', ''],
        ['a failing suite passes', 'return status ?? 1;', 'return 0;'],
        ['the folder of the report is not made', '    fs.mkdirSync(path.dirname(reportPath), { recursive: true });\n', ''],
        ['the suites of another folder', 'cwd: repoRoot,', 'cwd: path.dirname(repoRoot),'],
      ],
    },
    [`${COVERAGE}/coverage-ratchet.mjs`]: {
      tests: [ownTest(`${COVERAGE}/coverage-ratchet.mjs`)],
      mutations: [
        ['what never ran is covered', 'times > 0', 'times >= 0'],
        ['only the first file is measured', 'files.flatMap(({ lines })', 'files.slice(0, 1).flatMap(({ lines })'],
        ['branches count as lines', 'files.flatMap(({ branches }) => branches.map(({ hits }) => hits))', 'files.flatMap(({ lines }) => [...lines.values()])'],
        ['a measurement at its floor fails', 'if (percent < floor) {', 'if (percent <= floor) {'],
        ['a measurement under its floor passes', 'if (percent < floor) {', 'if (false) {'],
        ['a floor never has to rise', 'return reached === floor', 'return true'],
        ['a floor rises before a whole point', 'const reached = Math.floor(percent);', 'const reached = Math.round(percent);'],
        ['branches have no floor', 'Object.keys(MEASURED)', "['line']"],
        ['lines have no floor', 'Object.keys(MEASURED)', "['branch']"],
      ],
    },
    [`${COVERAGE}/coverage-rules.mjs`]: {
      tests: [RULES_TEST],
      mutations: [
        ['a missing report is empty', 'if (text === null) {', 'if (false) {'],
        ['a report that cannot be read breaks the check', 'if (!(error instanceof LcovError)) {', 'if (true) {'],
        ['a last line end starts a line', "text.replace(/\\n$/, '')", 'text'],
        ['a file may be left out', '    return [`the coverage report leaves out ${file}`];', '    return [];'],
        ['a report may not fit its file', 'return reported === count ? []', 'return true ? []'],
        ['a report may hold more lines', 'reported === count ?', 'reported >= count ?'],
        ['the problems of the scope are ignored', '  if (scope.problems.length > 0) {', '  if (false) {'],
        ['the problems of the report are ignored', '  if (problems.length > 0) {', '  if (false) {'],
        ['a report that does not fit is measured', '  if (misfits.length > 0) {', '  if (false) {'],
        ['only the first file is measured', 'measure(files.map(', 'measure(files.slice(0, 1).map('],
        ['the tooling has floors too', 'if (!isApp) {', 'if (false) {'],
        ['no project has floors', 'if (!isApp) {', 'if (true) {'],
        ['an app may have no floors', '...floorProblems, ', ''],
        ['the ratchet is not applied', '...(floors === null ? [] : ratchetProblems(name, measurement, floors))', ''],
      ],
    },
    [`${COVERAGE}/coverage-check.mjs`]: {
      tests: [ownTest(`${COVERAGE}/coverage-check.mjs`)],
      mutations: [
        ['a failure passes', 'return failures.length === 0 ? 0 : 1;', 'return 0;'],
        ['a failure reads as a pass', "failures.length === 0 ? 'pass' : 'fail'", "'pass'"],
        ['the failures are not listed', '    failures.forEach((failure) => console.error(`- ${failure}`));\n', ''],
        ['the measurements are not printed', '    projects.flatMap(describeProject).forEach((line) => console.log(line));\n', ''],
        ['every project reads as without floors', 'floors === null ?', 'true ?'],
        ['a missing report breaks the check', 'fs.existsSync(reportPath) ?', 'true ?'],
      ],
    },
  },
});
