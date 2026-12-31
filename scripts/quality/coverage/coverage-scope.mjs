// Reads coverage-scope.json, which records what the coverage gates measure (design D4 of ci-pipeline),
// and gives each project its source files. A glob that matches nothing is a problem: `node --test` passes
// with 0 tests when its globs match no file, and a gate would measure less without a word.

import path from 'node:path';
import { isFilledString, isPlainObject, openRegistry } from '../trace/registry-file.mjs';
import { isTestFile } from '../trace/spec-tags.mjs';

const SCOPE_NAME = 'coverage-scope.json';
const MANIFEST = 'project-structure.json';
export const SCOPE_FILE = `scripts/quality/coverage/${SCOPE_NAME}`;
const GLOB_FIELDS = /** @type {const} */ (['include', 'tests', 'fixtures']);
/** The extensions of the files that can hold code: those that Node.js or a browser runs, and the pages. */
export const CODE_EXTENSIONS = ['js', 'cjs', 'mjs', 'ts', 'cts', 'mts', 'html', 'htm'];
const HOLDS_CODE = new RegExp(`\\.(?:${CODE_EXTENSIONS.join('|')})$`, 'i');

/**
 * @typedef {object} ProjectScope
 * @property {string} name an app, named as in project-structure.json, or the tooling
 * @property {string[]} include the globs of its source code
 * @property {string[]} tests the globs of its test files, which npm test runs
 * @property {string[]} fixtures the globs of the data that only tests use
 * @property {string} exclusions the path of its exclusion registry, the only place that leaves source code out
 */

/**
 * @typedef {object} Scope
 * @property {ProjectScope[]} projects
 * @property {string[]} evidence the globs of what the changes keep as evidence, which nothing runs any more
 */

/**
 * @typedef {ProjectScope & { isApp: boolean, files: string[], fixtureCode: string[] }} MeasuredProject a project
 *   of the scope, whether the manifest declares it as an app, its source files, and its fixtures that can hold code
 */

/**
 * @param {unknown} value
 * @returns {boolean}
 */
function isGlobList(value) {
  return Array.isArray(value) && value.every(isFilledString);
}

/**
 * @param {string} name
 * @param {unknown} project
 * @returns {string[]}
 */
function projectProblems(name, project) {
  if (!isPlainObject(project)) {
    return [`projects.${name} must be an object`];
  }
  const unknown = Object.keys(project)
    .filter((field) => field !== 'exclusions' && !GLOB_FIELDS.some((known) => known === field))
    .map((field) => `projects.${name} has the unknown field ${field}`);
  const malformed = GLOB_FIELDS
    .filter((field) => !isGlobList(project[field]))
    .map((field) => `projects.${name}.${field} must be a list of globs`);
  const isEmpty = Array.isArray(project.include) && project.include.length === 0;
  return [
    ...unknown,
    ...malformed,
    ...(isEmpty ? [`projects.${name}.include must not be empty`] : []),
    ...(isFilledString(project.exclusions) ? [] : [`projects.${name}.exclusions must be the path of a registry`]),
  ];
}

/**
 * @param {string | null} text the text of coverage-scope.json, or null when it does not exist
 * @returns {Scope & { problems: string[] }} no project and no glob when there is a problem
 */
export function readScope(text) {
  const { value, problems: unusable } = openRegistry(SCOPE_NAME, text);
  if (unusable.length > 0) {
    return { projects: [], evidence: [], problems: unusable };
  }
  const entries = isPlainObject(value.projects) ? Object.entries(value.projects) : [];
  const problems = [
    ...(isFilledString(value.rule) ? [] : ['rule must be a non-empty string']),
    ...(entries.length > 0 ? [] : ['projects must be an object with at least one project']),
    ...entries.flatMap(([name, project]) => projectProblems(name, project)),
    ...(isGlobList(value.evidence) ? [] : ['evidence must be a list of globs']),
  ];
  const projects = entries.map(([name, project]) => (
    /** @type {ProjectScope} */ ({ name, .../** @type {object} */ (project) })));
  return problems.length > 0
    ? { projects: [], evidence: [], problems: problems.map((problem) => `${SCOPE_NAME}: ${problem}`) }
    : { projects, evidence: /** @type {string[]} */ (value.evidence), problems };
}

/**
 * @param {string} file
 * @param {string[]} globs
 * @returns {boolean}
 */
function matchesAny(file, globs) {
  return globs.some((glob) => path.posix.matchesGlob(file, glob));
}

/**
 * @param {string} folder
 * @returns {(file: string) => boolean} whether a file sits in a folder of that name, at any depth
 */
function isUnder(folder) {
  return (file) => path.posix.dirname(file).split('/').includes(folder);
}

/**
 * Finds what the lists that hold no source code take by mistake. Without this rule, one of them could hide
 * source code from every gate in silence.
 * @param {{ tests: string[], fixtures: string[], evidence: string[] }} globs
 * @param {string[]} files the files of the repository
 * @returns {string[]}
 */
function strayProblems({ tests, fixtures, evidence }, files) {
  /** @param {string} name @param {string[]} globs @param {(file: string) => boolean} belongs @param {string} place */
  const straysOf = (name, globs, belongs, place) => files
    .filter((file) => matchesAny(file, globs) && !belongs(file))
    .map((file) => `${name} glob matches ${file}, which is ${place}`);
  return [
    ...straysOf('a tests', tests, isTestFile, 'no test file'),
    ...straysOf('a fixtures', fixtures, isUnder('test'), 'in no test folder'),
    ...straysOf('an evidence', evidence, isUnder('reports'), 'in no reports folder'),
  ];
}

/**
 * Gives each project its source files: those that its include globs match, without the test files and
 * the fixtures of any project, and without the evidence.
 * @param {Scope} scope
 * @param {string[]} files the files of the repository
 * @returns {{ sources: Map<string, string[]>, unmeasured: string[], problems: string[] }} the source files
 *   of each project, and the files that can hold code and that no project measures, in the order of the
 *   files. There is one problem for each glob that matches nothing, for each test file that npm test never
 *   runs, and for each file that one of the other lists takes by mistake
 */
export function assignSources({ projects, evidence }, files) {
  const testGlobs = projects.flatMap(({ tests }) => tests);
  const fixtureGlobs = projects.flatMap(({ fixtures }) => fixtures);
  const code = files.filter((file) => !matchesAny(file, [...testGlobs, ...fixtureGlobs, ...evidence]));
  const idle = projects.flatMap((project) => GLOB_FIELDS.flatMap((field) => {
    const [candidates, kind] = field === 'include' ? [code, 'source file'] : [files, 'file'];
    return project[field]
      .filter((glob) => !candidates.some((file) => matchesAny(file, [glob])))
      .map((glob) => `the glob ${glob} of ${project.name} matches no ${kind}`);
  }));
  const idleEvidence = evidence
    .filter((glob) => !files.some((file) => matchesAny(file, [glob])))
    .map((glob) => `the glob ${glob} of the evidence matches no file`);
  const neverRun = files
    .filter((file) => isTestFile(file) && !matchesAny(file, testGlobs))
    .map((file) => `no test glob matches ${file}`);
  const strays = strayProblems({ tests: testGlobs, fixtures: fixtureGlobs, evidence }, files);
  const included = projects.flatMap(({ include }) => include);
  return {
    sources: new Map(projects.map(({ name, include }) => [name, code.filter((file) => matchesAny(file, include))])),
    unmeasured: code.filter((file) => HOLDS_CODE.test(file) && !matchesAny(file, included)),
    problems: [...idle, ...idleEvidence, ...neverRun, ...strays].map((problem) => `${SCOPE_NAME}: ${problem}`),
  };
}

/**
 * @param {string | null} text the text of coverage-scope.json, or null when it does not exist
 * @param {string[]} files
 * @returns {Set<string>} those that a project of that scope measures: none when the scope has a problem
 */
export function findMeasured(text, files) {
  const { sources } = assignSources(readScope(text), files);
  return new Set([...sources.values()].flat());
}

/**
 * @param {string | null} text the text of project-structure.json, or null when it does not exist
 * @returns {{ apps: string[], problems: string[] }} the names of the apps, none when there is a problem
 */
function readAppNames(text) {
  const { value, problems } = openRegistry(MANIFEST, text);
  if (problems.length > 0) {
    return { apps: [], problems };
  }
  const names = Array.isArray(value.apps) ? value.apps.map((app) => (isPlainObject(app) ? app.name : undefined)) : [];
  return names.length > 0 && names.every(isFilledString)
    ? { apps: names, problems: [] }
    : { apps: [], problems: [`${MANIFEST}: apps must be a list of apps with their names`] };
}

/**
 * Reads the scope of a repository, and checks it against its files and its manifest.
 * @param {import('../trace/trace-repository.mjs').Repository} repository
 * @returns {{ projects: MeasuredProject[], unmeasured: string[], problems: string[] }} the projects, and the
 *   files that can hold code and that none of them measures. Both are empty when there is a problem,
 *   because no measurement can be trusted then
 */
export function loadScope(repository) {
  const scope = readScope(repository.read(SCOPE_FILE));
  if (scope.problems.length > 0) {
    return { projects: [], unmeasured: [], problems: scope.problems };
  }
  const { sources, unmeasured, problems } = assignSources(scope, repository.files);
  const { apps, problems: manifestProblems } = readAppNames(repository.read(MANIFEST));
  const missing = apps
    .filter((app) => !sources.has(app))
    .map((app) => `${SCOPE_NAME}: the app ${app} of ${MANIFEST} has no entry`);
  const found = [...problems, ...manifestProblems, ...missing];
  const projects = scope.projects.map((project) => ({
    ...project,
    isApp: apps.includes(project.name),
    files: /** @type {string[]} */ (sources.get(project.name)),
    fixtureCode: repository.files.filter((file) => HOLDS_CODE.test(file) && matchesAny(file, project.fixtures)),
  }));
  return found.length > 0 ? { projects: [], unmeasured: [], problems: found } : { projects, unmeasured, problems: [] };
}
