// The rule that the floors registries share (the standard's registry rules, section 3): each project has
// a floor for every measure, a whole percentage, with the basis of its measurement. The percentages
// compared with a floor are cut the same way everywhere. The coverage gates import this module too, for
// the reason that registry-file.mjs gives.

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
 * @template {string} Measure
 * @param {object} registry
 * @param {string} registry.name its file name
 * @param {string | null} registry.text null when the file does not exist
 * @param {string} registry.project the project whose floors are read
 * @param {Measure[]} registry.measures what each project has a floor for
 * @returns {{ floors: Record<Measure, number> | null, problems: string[] }} no floor when there is a
 *   problem
 */
export function readProjectFloors({ name, text, project, measures }) {
  const { value, problems: unusable } = openRegistry(name, text);
  if (unusable.length > 0) {
    return { floors: null, problems: unusable };
  }
  const entry = isPlainObject(value.projects) ? value.projects[project] : undefined;
  if (!isPlainObject(entry)) {
    return { floors: null, problems: [`${name}: projects.${project} must be an object`] };
  }
  const problems = measures
    .filter((measure) => !isWholePercent(entry[measure]))
    .map((measure) => `${name}: projects.${project}.${measure} must be a whole number from 0 to 100`);
  if (!isFilledString(entry.basis)) {
    problems.push(`${name}: projects.${project}.basis must be a non-empty string`);
  }
  const floors = /** @type {Record<Measure, number>} */ (Object.fromEntries(measures.map((measure) => [measure, entry[measure]])));
  return { floors: problems.length > 0 ? null : floors, problems };
}
