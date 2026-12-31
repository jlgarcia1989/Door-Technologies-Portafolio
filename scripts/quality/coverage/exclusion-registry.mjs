// Reads an exclusion registry (design D4 of ci-pipeline; the standard's registry rules, section 5). It is the only
// place that leaves code out of a measurement, and each of its entries says why. This module checks the form
// of the registry, and exclusion-rules.mjs compares it with the files.

import { isFilledString, isPlainObject, openRegistry } from '../trace/registry-file.mjs';

const KINDS = ['file', 'attribute', 'inline', 'branch'];
const DEFENSIVE = 'defensive-unreachable';
const CATEGORIES = [
  'generated', 'migration', 'dto', 'data', 'platform-glue', 'composition-root', 'third-party-shim', DEFENSIVE,
];
const LOCATION = /^(.+):([1-9]\d*)$/;

/**
 * @typedef {object} Exclusion
 * @property {'file' | 'attribute' | 'inline' | 'branch'} kind
 * @property {string} pattern a glob for a file, a name for an attribute, and path:line for the other two
 * @property {string} category
 * @property {string} reason
 * @property {string} [code] of a branch entry: the exact code of its line
 * @property {string} [evidence] of a branch entry: the proof that its line cannot run
 */

/**
 * @param {string} pattern written path:line
 * @returns {{ file: string, line: number }}
 */
export function locationOf(pattern) {
  const [, file, line] = /** @type {RegExpExecArray} */ (LOCATION.exec(pattern));
  return { file, line: Number(line) };
}

/**
 * @param {unknown} entry
 * @returns {string[]} what is wrong with its form
 */
function entryProblems(entry) {
  if (!isPlainObject(entry)) {
    return ['must be an object'];
  }
  const { kind, pattern, category, reason, code, evidence } = entry;
  const isBranch = kind === 'branch';
  const hasLine = isBranch || kind === 'inline';
  /** @type {[isRight: boolean, problem: string][]} */
  const rules = [
    [KINDS.some((known) => known === kind), `has the unknown kind ${kind}`],
    [CATEGORIES.some((known) => known === category), `has the unknown category ${category}`],
    [isFilledString(pattern), 'has no pattern'],
    [isFilledString(reason), 'has no reason'],
    [!isBranch || category === DEFENSIVE, `must have the category ${DEFENSIVE}, as every branch entry has`],
    [isBranch || category !== DEFENSIVE, `has the category ${DEFENSIVE}, which only a branch entry has`],
    [!hasLine || LOCATION.test(String(pattern)), 'needs a pattern written path:line'],
    [!isBranch || isFilledString(code), 'has no code'],
    [!isBranch || isFilledString(evidence), 'has no evidence'],
  ];
  return rules.filter(([isRight]) => !isRight).map(([, problem]) => problem);
}

/**
 * @param {unknown[]} entries
 * @returns {string[]} one problem for each entry whose pattern an earlier one has
 */
function repeatedPatterns(entries) {
  const patterns = entries.map((entry) => (isPlainObject(entry) ? entry.pattern : undefined));
  return patterns.flatMap((pattern, index) => (
    isFilledString(pattern) && patterns.indexOf(pattern) < index ? [`entries[${index}] repeats the pattern ${pattern}`] : []));
}

/**
 * @param {object} registry
 * @param {string} registry.name its path, with which each problem starts
 * @param {string | null} registry.text null when the file does not exist
 * @param {string} registry.project whose registry it must be
 * @returns {{ entries: Exclusion[], problems: string[] }} no entry when there is a problem
 */
export function readExclusions({ name, text, project }) {
  const { value, problems: unusable } = openRegistry(name, text);
  if (unusable.length > 0) {
    return { entries: [], problems: unusable };
  }
  const entries = Array.isArray(value.entries) ? value.entries : [];
  const problems = [
    ...(value.project === project ? [] : [`project must be ${project}`]),
    ...(Array.isArray(value.entries) ? [] : ['entries must be a list']),
    ...entries.flatMap((entry, index) => entryProblems(entry).map((problem) => `entries[${index}] ${problem}`)),
    ...repeatedPatterns(entries),
  ];
  return { entries: problems.length > 0 ? [] : entries, problems: problems.map((problem) => `${name}: ${problem}`) };
}
