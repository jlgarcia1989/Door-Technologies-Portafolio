// The rules that the floors registries share (the standard's registry rules, section 3): each project has
// a floor for every measure, a whole percentage, with the basis of its measurement, and no floor goes down.
// The percentages compared with a floor are cut the same way everywhere. The coverage gates import this
// module too, for the reason that registry-file.mjs gives.

import { isFilledString, isPlainObject, openRegistry } from './registry-file.mjs';

/**
 * @param {number} covered
 * @param {number} total
 * @returns {number} the percentage, cut to two decimals: 99.999 % must not read as 100 %. With nothing
 *   to cover it is 100
 */
export function percentOf(covered, total) {
  return total === 0 ? 100 : Math.floor((covered * 10000) / total) / 100;
}

/**
 * @param {unknown} floor
 * @returns {boolean}
 */
function isWholePercent(floor) {
  return Number.isInteger(floor) && Number(floor) >= 0 && Number(floor) <= 100;
}

/**
 * @param {Record<string, unknown>} registry the value of the file, empty when nothing can read it
 * @returns {Record<string, unknown>} its entries, by project
 */
function entriesOf({ projects }) {
  return isPlainObject(projects) ? projects : {};
}

/**
 * @param {string} project
 * @param {unknown} entry
 * @param {unknown} before its entry in the base
 * @param {string[]} measures
 * @returns {string[]}
 */
function entryProblems(project, entry, before, measures) {
  if (!isPlainObject(entry)) {
    return [`projects.${project} must be an object`];
  }
  const earlier = isPlainObject(before) ? before : {};
  return [
    ...measures.filter((measure) => !isWholePercent(entry[measure]))
      .map((measure) => `projects.${project}.${measure} must be a whole number from 0 to 100`),
    ...(isFilledString(entry.basis) ? [] : [`projects.${project}.basis must be a non-empty string`]),
    ...measures.filter((measure) => Number(entry[measure]) < Number(earlier[measure])).map((measure) => (
      `projects.${project}.${measure} went down from ${earlier[measure]} to ${entry[measure]}. A floor never goes down: only the owner waives one`)),
  ];
}

/**
 * Reads the floors of a registry, and compares them with those of the base. A project that the base does not
 * hold to a floor yet starts with the one that it has now.
 * @template {string} Measure
 * @param {object} registry
 * @param {string} registry.name its file name
 * @param {string | null} registry.text null when the file does not exist
 * @param {string | null} registry.baseText its text in the base, null when the base does not hold it
 * @param {string[]} registry.projects those that a gate holds to their floors
 * @param {Measure[]} registry.measures what each project has a floor for
 * @returns {{ floors: Map<string, Record<Measure, number>>, problems: string[] }} the floors of each project,
 *   none when there is a problem
 */
export function readFloors({ name, text, baseText, projects, measures }) {
  const { value, problems: unusable } = openRegistry(name, text);
  if (unusable.length > 0) {
    return { floors: new Map(), problems: unusable };
  }
  const entries = entriesOf(value);
  const before = entriesOf(openRegistry(name, baseText).value);
  const problems = [
    ...projects.flatMap((project) => entryProblems(project, entries[project], before[project], measures)),
    ...Object.keys(entries).filter((project) => !projects.includes(project))
      .map((project) => `no gate reads projects.${project}, so it must go`),
  ];
  const floorsOf = (/** @type {string} */ project) => {
    const entry = /** @type {Record<Measure, number>} */ (entries[project]);
    return /** @type {Record<Measure, number>} */ (Object.fromEntries(measures.map((measure) => [measure, entry[measure]])));
  };
  return problems.length > 0
    ? { floors: new Map(), problems: problems.map((problem) => `${name}: ${problem}`) }
    : { floors: new Map(projects.map((project) => [project, floorsOf(project)])), problems };
}
