// Reads the registries of the trace check, and checks them by the standard's registry rules (sections
// 1 to 3): the release scope, the manual marks with their checklist index, and the floors. Each reader
// returns what it could trust, and one line for each problem.

import path from 'node:path';
import { isTraceKey } from './trace-keys.mjs';

const SCOPE_NAME = 'release-scope.json';
const MARKS_NAME = 'manual-uat.json';
const FLOORS_NAME = 'trace-floors.json';
const SCOPE_ENTRY_FIELDS = ['change', 'scope', 'reason', 'note'];
const DAY = /^\d{4}-\d{2}-\d{2}$/;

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
 * @param {unknown} value
 * @returns {value is Record<string, unknown>}
 */
function isPlainObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

/**
 * @param {unknown} value
 * @returns {value is string}
 */
function isFilledString(value) {
  return typeof value === 'string' && value.trim() !== '';
}

/**
 * @param {unknown} value
 * @returns {boolean} whether the value is a day of the calendar, written YYYY-MM-DD
 */
function isDay(value) {
  if (typeof value !== 'string' || !DAY.test(value)) {
    return false;
  }
  const time = Date.parse(`${value}T00:00:00Z`);
  // A day past the end of its month, such as 2026-02-30, may roll over to the next month.
  return !Number.isNaN(time) && new Date(time).toISOString().startsWith(value);
}

/**
 * @param {string} name the registry's file name
 * @param {string | null} text null when the file does not exist
 * @returns {{ value: Record<string, unknown>, problems: string[] }} an empty value when there is a
 *   problem
 */
function openRegistry(name, text) {
  /** @param {string} problem */
  const unusable = (problem) => ({ value: {}, problems: [problem] });
  if (text === null) {
    return unusable(`${name} is missing`);
  }
  let value;
  try {
    value = JSON.parse(text);
  } catch {
    return unusable(`${name} is not valid JSON`);
  }
  return isPlainObject(value) && value.version === 1 ? { value, problems: [] } : unusable(`${name}: version must be 1`);
}

/**
 * @param {unknown} approval
 * @returns {string[]}
 */
function approvalProblems(approval) {
  if (!isPlainObject(approval)) {
    return ['approval must be an object'];
  }
  const problems = ['by', 'reference']
    .filter((field) => !isFilledString(approval[field]))
    .map((field) => `approval.${field} must be a non-empty string`);
  return isDay(approval.on) ? problems : [...problems, 'approval.on must be a date written YYYY-MM-DD'];
}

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
 * @returns {{ floors: Floors | null, problems: string[] }} no floor when there is a problem
 */
export function readFloors(text) {
  const { value, problems: unusable } = openRegistry(FLOORS_NAME, text);
  if (unusable.length > 0) {
    return { floors: null, problems: unusable };
  }
  const project = isPlainObject(value.projects) ? value.projects.traceability : undefined;
  if (!isPlainObject(project)) {
    return { floors: null, problems: [`${FLOORS_NAME}: projects.traceability must be an object`] };
  }
  const { requirements, scenarios, basis } = project;
  const problems = Object.entries({ requirements, scenarios })
    .filter(([, floor]) => !(Number.isInteger(floor) && Number(floor) >= 0 && Number(floor) <= 100))
    .map(([field]) => `projects.traceability.${field} must be a whole number from 0 to 100`);
  if (!isFilledString(basis)) {
    problems.push('projects.traceability.basis must be a non-empty string');
  }
  return {
    floors: problems.length > 0 ? null : /** @type {Floors} */ ({ requirements, scenarios }),
    problems: problems.map((problem) => `${FLOORS_NAME}: ${problem}`),
  };
}
