// Diff coverage (design D4 of ci-pipeline; constitution 3.6): enough of what a change touched runs in the
// suites, however much of the rest does. Each file of a project without floors is held to the same minimums,
// whether it changed or not.

import { locationsOf } from './line-locations.mjs';
import { MEASURES, describeCount, measure, missedLines } from './measurement.mjs';

/** @typedef {import('./coverage-ratchet.mjs').GateResult} GateResult */
/** @typedef {Map<string, import('./lcov.mjs').FileCoverage>} Coverage the path of each file -> its coverage */

/** The percentages that the changed lines reach, and the branches that start on them (constitution 3.6). */
const MINIMUMS = Object.freeze({ line: 90, branch: 80 });

/**
 * @param {string} subject what the messages name
 * @param {Coverage} coverage of its files
 * @param {'changed'} [which] of their lines and branches, when they are not all of them
 * @returns {GateResult}
 */
function holdToMinimums(subject, coverage, which) {
  const measurement = measure([...coverage.values()]);
  const results = MEASURES.map((name) => ({
    name, minimum: MINIMUMS[name], told: describeCount(subject, name, measurement[name], which),
  }));
  return {
    notes: results.map(({ told, minimum }) => `${told}, minimum ${minimum} %`),
    failures: results.filter(({ name, minimum }) => measurement[name].percent < minimum).map(({ name, told, minimum }) => {
      const missed = [...coverage].flatMap(([file, own]) => locationsOf(file, missedLines(own, name)));
      return `${told}, under the minimum of ${minimum} %. Not run: ${missed.join(', ')}`;
    }),
  };
}

/**
 * @param {string} project
 * @param {Coverage} changed of the changed lines that hold code
 * @returns {GateResult}
 */
export function judgeDiffCoverage(project, changed) {
  return [...changed.values()].every(({ lines }) => lines.size === 0)
    ? { notes: [`diff coverage of ${project}: not run: no measured changed line`], failures: [] }
    : holdToMinimums(project, changed, 'changed');
}

/**
 * Holds each file to the minimums by itself. A project that is no app has no floor, so nothing else would tell
 * when a change deletes the tests of one of its files.
 * @param {string} project
 * @param {Coverage} coverage
 * @returns {GateResult}
 */
export function judgeEachFile(project, coverage) {
  const results = [...coverage].map(([file, own]) => holdToMinimums(file, new Map([[file, own]])).failures);
  const passing = results.filter((failures) => failures.length === 0).length;
  return { notes: [`minimums of each file of ${project}: ${passing} of ${coverage.size} reach them`], failures: results.flat() };
}
