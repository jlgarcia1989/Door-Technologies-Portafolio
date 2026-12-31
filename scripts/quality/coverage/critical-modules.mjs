// The critical modules (design D4 of ci-pipeline; constitution 3.6): where a defect costs the most, all of the
// code runs in the suites. Their registry holds a list for each app, and a path that names nothing is a
// problem, so neither a typo nor a renamed file turns the rule off in silence.

import { isFilledString, isPlainObject, openRegistry } from '../trace/registry-file.mjs';
import { locationsOf } from './line-locations.mjs';
import { MEASURES, describeCount, measure, missedLines } from './measurement.mjs';

const NAME = 'critical-modules.json';
export const CRITICAL_FILE = `scripts/quality/coverage/${NAME}`;

/** @typedef {import('./lcov.mjs').FileCoverage} FileCoverage */

/**
 * @param {{ name: string, files: string[] }} app
 * @param {unknown} list
 * @returns {string[]}
 */
function listProblems({ name, files }, list) {
  if (!Array.isArray(list) || !list.every(isFilledString)) {
    return [`projects.${name} must be a list of files`];
  }
  return list.filter((file) => !files.includes(file)).map((file) => `projects.${name} names ${file}, and ${name} measures no such file`);
}

/**
 * @param {string | null} text the text of critical-modules.json, or null when it does not exist
 * @param {{ name: string, files: string[] }[]} apps with their measured files
 * @returns {{ modules: Map<string, string[]>, problems: string[] }} the critical modules of each app, none when
 *   there is a problem
 */
export function readCriticalModules(text, apps) {
  const { value, problems: unusable } = openRegistry(NAME, text);
  if (unusable.length > 0) {
    return { modules: new Map(), problems: unusable };
  }
  const lists = isPlainObject(value.projects) ? value.projects : {};
  const problems = [
    ...(isFilledString(value.basis) ? [] : ['basis must be a non-empty string']),
    ...apps.flatMap((app) => listProblems(app, lists[app.name])),
    ...Object.keys(lists)
      .filter((project) => !apps.some(({ name }) => name === project))
      .map((project) => `projects.${project} is no app of project-structure.json`),
  ];
  return problems.length > 0
    ? { modules: new Map(), problems: problems.map((problem) => `${NAME}: ${problem}`) }
    : { modules: new Map(apps.map(({ name }) => [name, /** @type {string[]} */ (lists[name])])), problems };
}

/**
 * @param {string} app
 * @param {string[]} files its critical modules
 * @param {Map<string, FileCoverage>} coverage of the code of each one, without the lines that cannot run
 * @returns {import('./coverage-ratchet.mjs').GateResult}
 */
export function judgeCriticalModules(app, files, coverage) {
  if (files.length === 0) {
    return { notes: [`critical modules of ${app}: none`], failures: [] };
  }
  const results = files.flatMap((file) => {
    const own = /** @type {FileCoverage} */ (coverage.get(file));
    const measurement = measure([own]);
    return MEASURES.map((name) => ({
      told: describeCount(`critical module ${file}`, name, measurement[name]),
      missed: locationsOf(file, missedLines(own, name)),
    }));
  });
  return {
    notes: results.map(({ told }) => told),
    failures: results.filter(({ missed }) => missed.length > 0)
      .map(({ told, missed }) => `${told}, and it needs 100 %. Not run: ${missed.join(', ')}`),
  };
}
