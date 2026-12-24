// Diff coverage (design D4 of ci-pipeline; constitution 3.6): enough of what a change touched runs in the
// suites, however much of the rest does.

import { locationsOf } from './line-locations.mjs';
import { MEASURES, describeCount, measure, missedLines } from './measurement.mjs';

/** The percentages that the changed lines reach, and the branches that start on them (constitution 3.6). */
const MINIMUMS = Object.freeze({ line: 90, branch: 80 });

/**
 * @param {string} project
 * @param {Map<string, import('./lcov.mjs').FileCoverage>} changed the path of each changed file -> the
 *   coverage of its changed lines that hold code
 * @returns {import('./coverage-ratchet.mjs').GateResult}
 */
export function judgeDiffCoverage(project, changed) {
  const measurement = measure([...changed.values()]);
  if (measurement.line.total === 0) {
    return { notes: [`diff coverage of ${project}: not run: no measured changed line`], failures: [] };
  }
  const results = MEASURES.map((name) => ({
    name, minimum: MINIMUMS[name], told: describeCount(project, name, measurement[name], 'changed'),
  }));
  return {
    notes: results.map(({ told, minimum }) => `${told}, minimum ${minimum} %`),
    failures: results.filter(({ name, minimum }) => measurement[name].percent < minimum).map(({ name, told, minimum }) => {
      const missed = [...changed].flatMap(([file, coverage]) => locationsOf(file, missedLines(coverage, name)));
      return `${told}, under the minimum of ${minimum} %. Not run: ${missed.join(', ')}`;
    }),
  };
}
