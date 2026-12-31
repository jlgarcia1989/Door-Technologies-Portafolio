// Reads the registries of the trace check, and checks them by the standard's registry rules (sections
// 1 to 3): the release scope, the manual marks with their checklist index, and the floors. Each reader
// returns what it could trust, and one line for each problem.

import path from 'node:path';
import { readFloors } from './floors.mjs';
import {
  approvalProblems, isFilledString, isPlainObject, openRegistry,
} from './registry-file.mjs';
import { isTraceKey } from './trace-keys.mjs';

const SCOPE_NAME = 'release-scope.json';
const MARKS_NAME = 'manual-uat.json';
const FLOORS_NAME = 'trace-floors.json';
const FLOORS_PROJECT = 'traceability';
const SCOPE_ENTRY_FIELDS = ['change', 'scope', 'reason', 'note'];

/**
 * @typedef {{ change: string, scope: 'in' | 'out', reason?: string, note?: string }} ScopeEntry
 */

/**
 * @typedef {{ key: string, case: string }} ManualMark
 */

/**
 * @typedef {{ requirements: number, scenarios: number }} Floors
 */

/**
 * @param {unknown} entry
 * @param {{ activeChanges: string[], classified: Set<string> }} context the active changes, and those
 *   that an earlier entry classified; the entry's change is added to them
 * @returns {string[]}
 */
function scopeEntryProblems(entry, { activeChanges, classified }) {
  if (!isPlainObject(entry) || !isFilledString(entry.change)) {
    return ['an entry of changes has no change name'];
  }
  const { change, scope, reason } = entry;
  const problems = Object.keys(entry)
    .filter((field) => !SCOPE_ENTRY_FIELDS.includes(field))
    .map((field) => `the entry of ${change} has the unknown field ${field}`);
  if (classified.has(change)) {
    problems.push(`the change ${change} is classified twice`);
  }
  classified.add(change);
  if (!activeChanges.includes(change)) {
    problems.push(`the change ${change} is not active`);
  }
  if (scope !== 'in' && scope !== 'out') {
    problems.push(`the change ${change} has the scope ${scope}; it must be in or out`);
  }
  if (scope === 'out' && !isFilledString(reason)) {
    problems.push(`the change ${change} is out of scope without a reason`);
  }
  return problems;
}

/**
 * @param {unknown} changes
 * @param {string[]} activeChanges
 * @returns {string[]}
 */
function scopeChangesProblems(changes, activeChanges) {
  if (!Array.isArray(changes)) {
    return ['changes must be an array'];
  }
  /** @type {Set<string>} */
  const classified = new Set();
  const problems = changes.flatMap((entry) => scopeEntryProblems(entry, { activeChanges, classified }));
  const unclassified = activeChanges.filter((change) => !classified.has(change));
  return [...problems, ...unclassified.map((change) => `the active change ${change} is not classified`)];
}

/**
 * @param {string | null} text the text of release-scope.json, or null when it does not exist
 * @param {string[]} activeChanges the names of the folders of the active changes
 * @returns {{ changes: ScopeEntry[], problems: string[] }} no change when there is a problem
 */
export function readReleaseScope(text, activeChanges) {
  const { value, problems: unusable } = openRegistry(SCOPE_NAME, text);
  if (unusable.length > 0) {
    return { changes: [], problems: unusable };
  }
  const problems = [
    ...approvalProblems(value.approval),
    ...(isFilledString(value.rule) ? [] : ['rule must be a non-empty string']),
    ...scopeChangesProblems(value.changes, activeChanges),
  ];
  return {
    changes: problems.length > 0 ? [] : /** @type {ScopeEntry[]} */ (value.changes),
    problems: problems.map((problem) => `${SCOPE_NAME}: ${problem}`),
  };
}

/**
 * @param {string} file the path of the checklist index
 * @param {string | null} text its text, or null when it does not exist
 * @returns {{ cases: Set<unknown> | null, problems: string[] }} the ids of its cases, or null when
 *   they are not known
 */
function readChecklistIndex(file, text) {
  if (text === null) {
    return { cases: null, problems: [] };
  }
  let index;
  try {
    index = JSON.parse(text);
  } catch {
    return { cases: null, problems: [`the checklist index ${file} is not valid JSON`] };
  }
  if (!isPlainObject(index) || !Array.isArray(index.cases)) {
    return { cases: null, problems: [`the checklist index ${file} must hold a cases array`] };
  }
  const ids = index.cases.map((item) => (isPlainObject(item) ? item.id : undefined));
  return ids.every(isFilledString)
    ? { cases: new Set(ids), problems: [] }
    : { cases: null, problems: [`a case of the checklist index ${file} has no id`] };
}

/**
 * @param {unknown} mark
 * @param {{ knownKeys: Set<string>, index: string, cases: Set<unknown> | null }} context the keys that
 *   the specs define, and the checklist index with the ids of its cases
 * @returns {string | null}
 */
function markProblem(mark, { knownKeys, index, cases }) {
  const { key, case: id } = isPlainObject(mark) ? mark : {};
  if (!isTraceKey(key)) {
    return `a mark has the malformed key ${key}`;
  }
  if (!isFilledString(id)) {
    return `the mark ${key} has no case`;
  }
  const name = `the mark ${key} (${id})`;
  if (!knownKeys.has(key)) {
    return `${name} names no requirement or scenario`;
  }
  if (cases === null) {
    return `${name} needs the checklist index ${index}, which does not exist`;
  }
  return cases.has(id) ? null : `${name} names a case that the checklist index does not hold`;
}

/**
 * @param {Record<string, unknown>} registry
 * @returns {string | null} what makes the whole registry unusable
 */
function marksShapeProblem({ checklistIndex, marks }) {
  if (!isFilledString(checklistIndex)) {
    return 'checklistIndex must be a non-empty string';
  }
  // The Windows rules also know the absolute paths of the other systems.
  if (path.win32.isAbsolute(checklistIndex) || checklistIndex.split(/[\\/]/).includes('..')) {
    return 'checklistIndex must be a relative path inside the repository';
  }
  return Array.isArray(marks) ? null : 'marks must be an array';
}

/**
 * @param {{ read: (file: string) => string | null, file: string, knownKeys: Set<string> }} options
 *   how to read a file of the repository (null when it does not exist), the path of
 *   manual-uat.json, and every key that the specs define
 * @returns {{ marks: ManualMark[], problems: string[] }} the valid marks only
 */
export function readManualMarks({ read, file, knownKeys }) {
  const { value, problems: unusable } = openRegistry(MARKS_NAME, read(file));
  if (unusable.length > 0) {
    return { marks: [], problems: unusable };
  }
  const shapeProblem = marksShapeProblem(value);
  if (shapeProblem !== null) {
    return { marks: [], problems: [`${MARKS_NAME}: ${shapeProblem}`] };
  }
  const { checklistIndex, marks } = /** @type {{ checklistIndex: string, marks: unknown[] }} */ (value);
  const { cases, problems: indexProblems } = readChecklistIndex(checklistIndex, read(checklistIndex));
  if (indexProblems.length > 0) {
    return { marks: [], problems: indexProblems.map((problem) => `${MARKS_NAME}: ${problem}`) };
  }
  const judged = marks.map((mark) => ({ mark, problem: markProblem(mark, { knownKeys, index: checklistIndex, cases }) }));
  return {
    marks: judged.filter(({ problem }) => problem === null).map(({ mark }) => /** @type {ManualMark} */ (mark)),
    problems: judged.filter(({ problem }) => problem !== null).map(({ problem }) => `${MARKS_NAME}: ${problem}`),
  };
}

/**
 * @param {string | null} text the text of trace-floors.json, or null when it does not exist
 * @param {string | null} baseText the same in the base
 * @returns {{ floors: Floors | null, problems: string[] }} no floor when there is a problem
 */
export function readTraceFloors(text, baseText) {
  const { floors, problems } = readFloors({
    name: FLOORS_NAME, text, baseText, projects: [FLOORS_PROJECT], measures: ['requirements', 'scenarios'],
  });
  return { floors: floors.get(FLOORS_PROJECT) ?? null, problems };
}
