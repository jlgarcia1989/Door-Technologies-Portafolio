// The rule for the code that nothing measures yet (design D4 of ci-pipeline): it does not change until a
// suite measures it, because no gate could tell whether anything runs the change.

import { codeLines, pageCodeLines } from './code-lines.mjs';
import { locationsOf } from './line-locations.mjs';

const PAGE = /\.html?$/i;
const SITE_MODULE = /^js\//;

/** @typedef {import('./changed-lines.mjs').FileChange} FileChange */

/**
 * @typedef {object} UnmeasuredFiles
 * @property {string[]} files the files that can hold code and that no project of the scope measures
 * @property {Map<string, FileChange>} changes
 * @property {(file: string) => string} read gives the text of a file
 * @property {(file: string) => string} readBase gives the text that a file has in the base
 */

/**
 * @param {string} file
 * @param {string} text
 * @returns {Set<number>}
 */
function codeOf(file, text) {
  return PAGE.test(file) ? pageCodeLines(text) : codeLines(text);
}

/**
 * @param {string} file
 * @param {FileChange} change
 * @param {UnmeasuredFiles} unmeasured
 * @returns {string | null} what changed in the code of the file, or null when nothing did
 */
function describeChange(file, { isNew, added, removed }, { read, readBase }) {
  const code = codeOf(file, read(file));
  // Nothing measured a file at its new path, so a file that moved there counts whole.
  const changed = isNew ? code : code.intersection(added);
  if (changed.size > 0) {
    return `nothing measures the changed code ${locationsOf(file, changed).join(', ')}`;
  }
  // A line that is gone, or that became a comment, changes what the rest does.
  const gone = isNew || removed.size === 0 ? new Set() : codeOf(file, readBase(file)).intersection(removed);
  return gone.size === 0
    ? null
    : `nothing measures ${file}, where this code of the base changed or is gone: ${locationsOf(file, gone).join(', ')}`;
}

/**
 * @param {string} file
 * @returns {string} what has to happen before the file can change
 */
function remedyFor(file) {
  return PAGE.test(file) || SITE_MODULE.test(file)
    ? 'The change browser-test-suite measures browser code, and comes before this one'
    : 'coverage-scope.json must say which project measures it';
}

/**
 * @param {UnmeasuredFiles} unmeasured
 * @returns {import('./coverage-ratchet.mjs').GateResult}
 */
export function judgeUnmeasuredCode(unmeasured) {
  const { files, changes } = unmeasured;
  const failures = files.flatMap((file) => {
    const change = changes.get(file);
    const told = change === undefined ? null : describeChange(file, change, unmeasured);
    return told === null ? [] : [`${told}. ${remedyFor(file)}`];
  });
  return { notes: [`unmeasured code: changed in ${failures.length} of ${files.length} files`], failures };
}
