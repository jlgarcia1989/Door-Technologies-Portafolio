// What the ratchet and the diff coverage measure in the same way (design D4 of ci-pipeline): how many lines
// ran, and how many branches. A branch belongs to the line where it starts.

import { percentOf } from '../trace/floors.mjs';

/** @typedef {import('./lcov.mjs').FileCoverage} FileCoverage */
/** @typedef {keyof typeof COUNTED} Measure */
/** @typedef {{ covered: number, total: number, percent: number }} Count */
/** @typedef {Record<Measure, Count>} Measurement */

/** What the gates count, with its word in the messages and its hits in a report. */
const COUNTED = /** @type {const} */ ({
  line: { word: 'lines', hitsOf: (/** @type {FileCoverage} */ { lines }) => [...lines].map(([line, hits]) => ({ line, hits })) },
  branch: { word: 'branches', hitsOf: (/** @type {FileCoverage} */ { branches }) => branches },
});
export const MEASURES = /** @type {Measure[]} */ (Object.keys(COUNTED));

/**
 * @param {FileCoverage[]} files
 * @returns {Measurement} of all the files together
 */
export function measure(files) {
  /** @param {Measure} name @returns {Count} */
  const countOf = (name) => {
    const all = files.flatMap((file) => COUNTED[name].hitsOf(file));
    const covered = all.filter(({ hits }) => hits > 0).length;
    return { covered, total: all.length, percent: percentOf(covered, all.length) };
  };
  return { line: countOf('line'), branch: countOf('branch') };
}

/**
 * @param {FileCoverage} coverage
 * @param {Set<number>} wanted line numbers
 * @returns {FileCoverage} only those lines, with the branches that start on them
 */
export function onlyLines({ lines, branches }, wanted) {
  return {
    lines: new Map([...lines].filter(([line]) => wanted.has(line))),
    branches: branches.filter(({ line }) => wanted.has(line)),
  };
}

/**
 * @param {FileCoverage} coverage
 * @param {Measure} name
 * @returns {number[]} the lines that did not run, or those where a branch that did not run starts
 */
export function missedLines(coverage, name) {
  return COUNTED[name].hitsOf(coverage).filter(({ hits }) => hits === 0).map(({ line }) => line);
}

/**
 * @param {string} project
 * @param {Measure} name
 * @param {Count} count
 * @param {'changed'} [which] of its lines or branches, when they are not all of them
 * @returns {string}
 */
export function describeCount(project, name, { covered, total, percent }, which) {
  const counted = [which, COUNTED[name].word].filter(Boolean).join(' ');
  return `${project}: ${percent} % of its ${counted} ran (${covered} of ${total})`;
}
