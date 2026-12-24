// The coverage ratchet (design D4 of ci-pipeline; the standard's registry rules, section 3): what an app
// measures never falls under its floor, and a floor rises with the measurement that beats it.

import { percentOf } from '../trace/floors.mjs';

export const FLOORS_NAME = 'coverage-floors.json';
/** What a floor exists for, with the word that the messages use. */
const MEASURED = /** @type {const} */ ({ line: 'lines', branch: 'branches' });
export const MEASURES = /** @type {Measure[]} */ (Object.keys(MEASURED));

/** @typedef {keyof typeof MEASURED} Measure */
/** @typedef {{ covered: number, total: number, percent: number }} Count */
/** @typedef {Record<Measure, Count>} Measurement */
/** @typedef {Record<Measure, number>} CoverageFloors */

/**
 * @param {number[]} hits how often each line or branch ran
 * @returns {Count}
 */
function countOf(hits) {
  const covered = hits.filter((times) => times > 0).length;
  return { covered, total: hits.length, percent: percentOf(covered, hits.length) };
}

/**
 * @param {import('./lcov.mjs').FileCoverage[]} files
 * @returns {Measurement} of all the files together
 */
export function measure(files) {
  return {
    line: countOf(files.flatMap(({ lines }) => [...lines.values()])),
    branch: countOf(files.flatMap(({ branches }) => branches.map(({ hits }) => hits))),
  };
}

/**
 * @param {string} project
 * @param {Measure} name
 * @param {Count} count
 * @returns {string}
 */
export function describeCount(project, name, { covered, total, percent }) {
  return `${project}: ${percent} % of its ${MEASURED[name]} ran (${covered} of ${total})`;
}

/**
 * @param {string} project
 * @param {Measurement} measurement
 * @param {CoverageFloors} floors whole percentages
 * @returns {string[]}
 */
export function ratchetProblems(project, measurement, floors) {
  return MEASURES.flatMap((name) => {
    const { percent } = measurement[name];
    const floor = floors[name];
    const result = describeCount(project, name, measurement[name]);
    if (percent < floor) {
      return [`${result}, under the floor of ${floor} %`];
    }
    const reached = Math.floor(percent);
    return reached === floor
      ? []
      : [`${result}, a whole point over the floor of ${floor} %: raise projects.${project}.${name} of ${FLOORS_NAME} to ${reached}`];
  });
}
