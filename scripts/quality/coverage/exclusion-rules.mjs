// Compares an exclusion registry with the files of its project (design D4 of ci-pipeline; the standard's registry
// rules, section 5), and tells the gates what it leaves out. An entry that names nothing any more is a problem
// too, because it would leave out the next file or line that takes its place.

import path from 'node:path';
import { locationOf } from './exclusion-registry.mjs';
import { holdsLogic } from './file-logic.mjs';
import { findIgnoreComments } from './ignore-comments.mjs';
import { measure, onlyLines } from './measurement.mjs';

/** The categories of the files that hold no logic. */
const WITHOUT_LOGIC = ['dto', 'data', 'generated'];

/** @typedef {import('./exclusion-registry.mjs').Exclusion} Exclusion */
/** @typedef {import('./lcov.mjs').FileCoverage} FileCoverage */
/** @typedef {(file: string) => string} ReadFile gives the text of a measured file */
/** @typedef {Map<string, Set<number>>} DefensiveLines path -> its lines that cannot run, from the branch entries */

/**
 * @param {Exclusion} entry of the kind file
 * @param {string[]} files
 * @param {ReadFile} read
 * @returns {{ matched: string[], problems: string[] }}
 */
function matchFiles({ pattern, category }, files, read) {
  const matched = files.filter((file) => path.posix.matchesGlob(file, pattern));
  const withLogic = WITHOUT_LOGIC.includes(category) ? matched.filter((file) => holdsLogic(read(file))) : [];
  return {
    matched,
    problems: [
      ...(matched.length === 0 ? [`the entry ${pattern} matches no measured file`] : []),
      ...withLogic.map((file) => `the entry ${pattern} leaves out ${file} as ${category}, and that file holds logic`),
    ],
  };
}

/**
 * @param {Exclusion[]} entries of the kind inline
 * @param {string[]} files
 * @param {ReadFile} read
 * @returns {string[]} one problem for each entry without its ignore comment, and for each comment without its
 *   entry
 */
function commentProblems(entries, files, read) {
  const comments = new Set(files.flatMap((file) => findIgnoreComments(read(file)).map((line) => `${file}:${line}`)));
  const named = new Set(entries.map(({ pattern }) => pattern));
  return [
    ...[...named.difference(comments)].map((pattern) => `the entry ${pattern} names no ignore comment of a measured file`),
    ...[...comments.difference(named)].map((location) => `${location} holds an ignore comment, and no inline entry names it`),
  ];
}

/**
 * @param {Exclusion[]} entries of the kind branch
 * @param {string[]} files
 * @param {ReadFile} read
 * @returns {string[]} one problem for each entry whose line does not hold its code
 */
function codeProblems(entries, files, read) {
  return entries.flatMap(({ pattern, code }) => {
    const { file, line } = locationOf(pattern);
    const expected = /** @type {string} */ (code).trim();
    const text = files.includes(file) ? read(file).split('\n')[line - 1] : undefined;
    return text?.trim() === expected ? [] : [`the entry ${pattern} names no line of a measured file that is: ${expected}`];
  });
}

/**
 * @param {Exclusion[]} entries of the kind branch
 * @returns {DefensiveLines}
 */
function linesOf(entries) {
  /** @type {DefensiveLines} */
  const lines = new Map();
  for (const { file, line } of entries.map(({ pattern }) => locationOf(pattern))) {
    lines.set(file, (lines.get(file) ?? new Set()).add(line));
  }
  return lines;
}

/**
 * Applies the entries of a registry to the measured files of its project.
 * @param {{ name: string, entries: Exclusion[], files: string[], read: ReadFile }} registry its path, its
 *   entries, and the files with their texts
 * @returns {{ files: string[], defensive: DefensiveLines, problems: string[] }} the files that it does not
 *   leave out, and what the other two say only while there is no problem
 */
export function applyExclusions({ name, entries, files, read }) {
  /** @param {Exclusion['kind']} wanted */
  const ofKind = (wanted) => entries.filter(({ kind }) => kind === wanted);
  const matches = ofKind('file').map((entry) => matchFiles(entry, files, read));
  const leftOut = new Set(matches.flatMap(({ matched }) => matched));
  const measured = files.filter((file) => !leftOut.has(file));
  const problems = [
    ...matches.flatMap((match) => match.problems),
    ...ofKind('attribute').map(({ pattern }) => `the entry ${pattern} names an attribute, and JavaScript has none`),
    ...commentProblems(ofKind('inline'), measured, read),
    ...codeProblems(ofKind('branch'), measured, read),
  ];
  return { files: measured, defensive: linesOf(ofKind('branch')), problems: problems.map((problem) => `${name}: ${problem}`) };
}

/**
 * Finds the entries that a report proves wrong: a defensive line that ran, with all of its branches, can be
 * reached after all.
 * @param {{ name: string, defensive: DefensiveLines, coverage: Map<string, FileCoverage> }} registry its path,
 *   its defensive lines, and the coverage of the measured files
 * @returns {string[]} one problem for each of those lines
 */
export function findReachedLines({ name, defensive, coverage }) {
  return [...defensive].flatMap(([file, lines]) => [...lines].flatMap((line) => {
    const measurement = measure([onlyLines(/** @type {FileCoverage} */ (coverage.get(file)), new Set([line]))]);
    const ran = measurement.line.covered === 1 && measurement.branch.covered === measurement.branch.total;
    return ran ? [`${name}: the entry ${file}:${line} must go, because its line ran with all of its branches`] : [];
  }));
}
