// Reads the audit registry (design D8 of ci-pipeline): the advisories that the owner accepts for a time. Each
// entry names the change that ends it, its last day and the owner's approval. This module checks the form of
// the registry, and audit-rules.mjs compares it with what npm reports.

import {
  approvalProblems, isDay, isFilledString, isPlainObject, openRegistry,
} from '../trace/registry-file.mjs';
import { isAdvisoryId, labelOf } from './audit-report.mjs';

const NAME = 'audit-baseline.json';
export const BASELINE_FILE = `scripts/quality/audit/${NAME}`;
/** The fields of an entry that hold a text, by its list. A waiver also states its risk. */
const TEXT_FIELDS = { development: ['package', 'change'], waivers: ['package', 'change', 'risk'] };

/**
 * @typedef {object} Accepted
 * @property {string} package
 * @property {string} advisory its GHSA id
 * @property {string} change the change that ends the entry
 * @property {string} expires the last day on which the entry holds
 * @property {boolean} isApproved
 */

/**
 * @param {unknown} approval
 * @returns {boolean} whether its fields are all empty, as they are until the owner gives it
 */
function isPending(approval) {
  return isPlainObject(approval) && ['by', 'on', 'reference'].every((field) => approval[field] === '');
}

/**
 * @param {Record<string, unknown>} entry
 * @param {string[]} textFields
 * @returns {string[]} what is wrong with its form
 */
function entryProblems(entry, textFields) {
  return [
    ...textFields.filter((field) => !isFilledString(entry[field])).map((field) => `${field} must be a non-empty string`),
    ...(isAdvisoryId(entry.advisory) ? [] : ['advisory must be a GHSA id']),
    ...(isDay(entry.expires) ? [] : ['expires must be a date written YYYY-MM-DD']),
    ...(isPending(entry.approval) ? [] : approvalProblems(entry.approval)),
  ];
}

/**
 * @param {keyof typeof TEXT_FIELDS} list
 * @param {unknown} entries
 * @returns {string[]}
 */
function listProblems(list, entries) {
  if (!Array.isArray(entries)) {
    return [`${list} must be a list`];
  }
  /** @type {Set<string>} */
  const labels = new Set();
  return entries.flatMap((entry, index) => {
    const place = `${list}[${index}]`;
    if (!isPlainObject(entry)) {
      return [`${place} must be an object`];
    }
    const problems = entryProblems(entry, TEXT_FIELDS[list]);
    if (problems.length > 0) {
      return problems.map((problem) => `${place}: ${problem}`);
    }
    const label = labelOf(/** @type {Accepted} */ (entry));
    if (labels.has(label)) {
      return [`${place} repeats ${label}`];
    }
    labels.add(label);
    return [];
  });
}

/**
 * @param {unknown} entries of a list without a problem
 * @returns {Accepted[]}
 */
function acceptedIn(entries) {
  return /** @type {(Accepted & { approval: unknown })[]} */ (entries).map(({
    package: name, advisory, change, expires, approval,
  }) => ({
    package: name, advisory, change, expires, isApproved: !isPending(approval),
  }));
}

/**
 * @param {string | null} text the text of audit-baseline.json, or null when it does not exist
 * @returns {{ development: Accepted[], waivers: Accepted[], problems: string[] }} no entry when there is a
 *   problem
 */
export function readBaseline(text) {
  /** @param {string[]} problems */
  const unusable = (problems) => ({ development: [], waivers: [], problems });
  const { value: { rule, development, waivers }, problems: missing } = openRegistry(NAME, text);
  if (missing.length > 0) {
    return unusable(missing);
  }
  const problems = [
    ...(isFilledString(rule) ? [] : ['rule must be a non-empty string']),
    ...listProblems('development', development),
    ...listProblems('waivers', waivers),
  ];
  return problems.length > 0
    ? unusable(problems.map((problem) => `${NAME}: ${problem}`))
    : { development: acceptedIn(development), waivers: acceptedIn(waivers), problems };
}
