// The coverage ratchet (design D4 of ci-pipeline; the standard's registry rules, section 3): what an app
// measures never falls under its floor, and a floor rises with the measurement that beats it.

import { MEASURES, describeCount } from './measurement.mjs';

export const FLOORS_NAME = 'coverage-floors.json';

/** @typedef {import('./measurement.mjs').Measure} Measure */
/** @typedef {Record<Measure, number>} CoverageFloors */
/** @typedef {{ notes: string[], failures: string[] }} GateResult what a gate measured, and why it fails */

/**
 * @param {string} project
 * @param {Measure} name
 * @param {import('./measurement.mjs').Count} count
 * @param {number} floor a whole percentage
 * @returns {string[]}
 */
function floorProblems(project, name, count, floor) {
  const result = describeCount(project, name, count);
  if (count.percent < floor) {
    return [`${result}, under the floor of ${floor} %`];
  }
  const reached = Math.floor(count.percent);
  return reached === floor
    ? []
    : [`${result}, a whole point over the floor of ${floor} %: raise projects.${project}.${name} of ${FLOORS_NAME} to ${reached}`];
}

/**
 * @param {string} project
 * @param {import('./measurement.mjs').Measurement} measurement
 * @param {CoverageFloors | null} floors null for a project that has none, which is measured only
 * @returns {GateResult}
 */
export function judgeRatchet(project, measurement, floors) {
  return {
    notes: MEASURES.map((name) => (
      `${describeCount(project, name, measurement[name])}, ${floors === null ? 'no floor' : `floor ${floors[name]} %`}`)),
    failures: floors === null
      ? []
      : MEASURES.flatMap((name) => floorProblems(project, name, measurement[name], floors[name])),
  };
}
