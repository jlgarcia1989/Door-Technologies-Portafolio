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

/**
 * @typedef {object} ProjectScope
 * @property {string} name an app, named as in project-structure.json, or the tooling
 * @property {string[]} include the globs of its source code
 * @property {string[]} tests the globs of its test files, which npm test runs
 * @property {string[]} fixtures the globs of the data that only tests use
 */

/**
 * @typedef {ProjectScope & { isApp: boolean, files: string[] }} MeasuredProject a project of the scope,
 *   whether the manifest declares it as an app, and its source files
 */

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
    .filter((field) => !GLOB_FIELDS.some((known) => known === field))
    .map((field) => `projects.${name} has the unknown field ${field}`);
  const malformed = GLOB_FIELDS
    .filter((field) => !(Array.isArray(project[field]) && project[field].every(isFilledString)))
    .map((field) => `projects.${name}.${field} must be a list of globs`);
  const isEmpty = Array.isArray(project.include) && project.include.length === 0;
  return [...unknown, ...malformed, ...(isEmpty ? [`projects.${name}.include must not be empty`] : [])];
}

/**
 * @param {string | null} text the text of coverage-scope.json, or null when it does not exist
 * @returns {{ projects: ProjectScope[], problems: string[] }} no project when there is a problem
 */
export function readScope(text) {
  const { value, problems: unusable } = openRegistry(SCOPE_NAME, text);
  if (unusable.length > 0) {
    return { projects: [], problems: unusable };
  }
  const entries = isPlainObject(value.projects) ? Object.entries(value.projects) : [];
  const problems = [
    ...(isFilledString(value.rule) ? [] : ['rule must be a non-empty string']),
    ...(entries.length > 0 ? [] : ['projects must be an object with at least one project']),
    ...entries.flatMap(([name, project]) => projectProblems(name, project)),
  ];
  const projects = entries.map(([name, project]) => (
    /** @type {ProjectScope} */ ({ name, .../** @type {object} */ (project) })));
  return {
    projects: problems.length > 0 ? [] : projects,
    problems: problems.map((problem) => `${SCOPE_NAME}: ${problem}`),
  };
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
 * Gives each project its source files: those that its include globs match, without the test files and
 * the fixtures of any project.
 * @param {ProjectScope[]} projects
 * @param {string[]} files the files of the repository
 * @returns {{ sources: Map<string, string[]>, problems: string[] }} the source files of each project, in
 *   the order of the files, with one problem for each glob that matches nothing and for each test file
 *   that npm test never runs
 */
export function assignSources(projects, files) {
  const testGlobs = projects.flatMap(({ tests }) => tests);
  const code = files.filter((file) => !matchesAny(file, [...testGlobs, ...projects.flatMap(({ fixtures }) => fixtures)]));
  const idle = projects.flatMap((project) => GLOB_FIELDS.flatMap((field) => {
    const [candidates, kind] = field === 'include' ? [code, 'source file'] : [files, 'file'];
    return project[field]
      .filter((glob) => !candidates.some((file) => matchesAny(file, [glob])))
      .map((glob) => `the glob ${glob} of ${project.name} matches no ${kind}`);
  }));
  const neverRun = files
    .filter((file) => isTestFile(file) && !matchesAny(file, testGlobs))
    .map((file) => `no test glob matches ${file}`);
  return {
    sources: new Map(projects.map(({ name, include }) => [name, code.filter((file) => matchesAny(file, include))])),
    problems: [...idle, ...neverRun].map((problem) => `${SCOPE_NAME}: ${problem}`),
  };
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
 * @returns {{ projects: MeasuredProject[], problems: string[] }} no project when there is a problem,
 *   because no measurement can be trusted then
 */
export function loadScope(repository) {
  const scope = readScope(repository.read(SCOPE_FILE));
  if (scope.problems.length > 0) {
    return { projects: [], problems: scope.problems };
  }
  const { sources, problems } = assignSources(scope.projects, repository.files);
  const { apps, problems: manifestProblems } = readAppNames(repository.read(MANIFEST));
  const missing = apps
    .filter((app) => !sources.has(app))
    .map((app) => `${SCOPE_NAME}: the app ${app} of ${MANIFEST} has no entry`);
  const found = [...problems, ...manifestProblems, ...missing];
  const projects = scope.projects.map((project) => (
    { ...project, isApp: apps.includes(project.name), files: /** @type {string[]} */ (sources.get(project.name)) }));
  return { projects: found.length > 0 ? [] : projects, problems: found };
}
