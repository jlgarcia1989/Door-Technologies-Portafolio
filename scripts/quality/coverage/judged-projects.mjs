// The projects that the coverage gates judge (design D4 of ci-pipeline): each project of the scope with what its
// exclusion registry leaves in, and the critical modules of each app. Those files decide what counts, so there
// is no project while one of them has a problem.

import { loadScope } from './coverage-scope.mjs';
import { CRITICAL_FILE, readCriticalModules } from './critical-modules.mjs';
import { readExclusions } from './exclusion-registry.mjs';
import { applyExclusions } from './exclusion-rules.mjs';

/** @typedef {import('../trace/trace-repository.mjs').Repository} Repository */
/** @typedef {import('./coverage-scope.mjs').MeasuredProject} MeasuredProject */

/**
 * @typedef {MeasuredProject & {
 *   exclusionCount: number, defensive: import('./exclusion-rules.mjs').DefensiveLines,
 * }} ProjectWithExclusions a project without the files that its registry leaves out, how many entries that
 *   registry holds, and the lines that it lists as defensive
 */
/** @typedef {ProjectWithExclusions & { critical: string[] }} JudgedProject with its critical modules */

/**
 * @param {Repository} repository
 * @param {MeasuredProject} project
 * @returns {{ project: ProjectWithExclusions, problems: string[] }}
 */
function applyRegistry(repository, project) {
  const name = project.exclusions;
  const { entries, problems } = readExclusions({ name, text: repository.read(name), project: project.name });
  const { files, defensive, problems: misfits } = applyExclusions({
    name, entries, files: project.files, read: (file) => /** @type {string} */ (repository.read(file)),
  });
  return {
    project: { ...project, files, exclusionCount: entries.length, defensive },
    // An unusable registry gives no entry, and then every ignore comment would look like one without its own.
    problems: problems.length > 0 ? problems : misfits,
  };
}

/**
 * @param {Repository} repository
 * @returns {{ projects: JudgedProject[], unmeasured: string[], problems: string[] }} the projects, and the files
 *   that can hold code and that none of them measures. Both are empty when there is a problem
 */
export function loadProjects(repository) {
  const scope = loadScope(repository);
  if (scope.problems.length > 0) {
    return { ...scope, projects: [] };
  }
  const results = scope.projects.map((project) => applyRegistry(repository, project));
  const projects = results.map(({ project }) => project);
  const { modules, problems } = readCriticalModules(repository.read(CRITICAL_FILE), projects.filter(({ isApp }) => isApp));
  const found = [...results.flatMap((result) => result.problems), ...problems];
  return found.length > 0
    ? { projects: [], unmeasured: [], problems: found }
    : {
      projects: projects.map((project) => ({ ...project, critical: modules.get(project.name) ?? [] })),
      unmeasured: scope.unmeasured,
      problems: [],
    };
}
