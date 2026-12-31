// Reads package-lock.json for the lockfile check (design D7 of ci-pipeline). Each entry is a copy of a package
// in a folder, and npm keeps copies of one version in several folders. The first entry is the project itself.
// The check prints names, versions, folders and fields, so it only reads those that npm would write.

import { isPlainObject, openJson } from '../trace/registry-file.mjs';

/** The lockfile of the app. */
export const LOCKFILE = 'package-lock.json';

/** The folder of the project's own entry. */
const PROJECT = '';
/** The lists of an entry that name what it needs, each with a range. */
export const LISTS = ['dependencies', 'devDependencies', 'optionalDependencies', 'peerDependencies'];
/** What npm derives from the place of an entry, in the order in which it writes them. */
const FLAGS = ['extraneous', 'peer', 'dev', 'optional', 'devOptional'];
/** The fields that are no part of what was published: the flags, and a notice that can come at any time. */
const UNPUBLISHED = [...FLAGS, 'deprecated'];

const PACKAGE = String.raw`(?:@[A-Za-z0-9~-][\w.~-]*/)?[A-Za-z0-9~-][\w.~-]*`;
const PACKAGE_NAME = new RegExp(`^${PACKAGE}$`);
const PACKAGE_FOLDER = new RegExp(`^node_modules/${PACKAGE}(?:/node_modules/${PACKAGE})*$`);
const VERSION = /^\d+\.\d+\.\d+(?:[-+][\w.+-]+)?$/;
const FIELD = /^\w+$/;

const byNumber = new Intl.Collator('en', { numeric: true }).compare;

/**
 * @typedef {object} Entry
 * @property {string} path its folder, such as node_modules/send/node_modules/ms
 * @property {string} name of the package
 * @property {string} id the package and its version, such as ms@2.1.3
 * @property {Record<string, any>} content what was published with the version, equal in each of its copies
 * @property {string[]} flags the flags that it has
 */

/**
 * @param {Record<string, unknown>} fields
 * @returns {string[]} each name of a field that npm would not write
 */
function fieldProblems(fields) {
  return Object.keys(fields).filter((field) => !FIELD.test(field)).map((field) => `${JSON.stringify(field)} is not the name of a field`);
}

/**
 * @param {unknown} list
 * @returns {boolean} whether it gives a range for each package that it names
 */
function isRangeList(list) {
  return isPlainObject(list) && Object.entries(list).every(([name, range]) => PACKAGE_NAME.test(name) && typeof range === 'string');
}

/**
 * @param {string} path
 * @param {unknown} fields
 * @returns {string[]} why the check cannot read the entry
 */
function entryProblems(path, fields) {
  const isProject = path === PROJECT;
  const label = isProject ? 'the project' : JSON.stringify(path);
  if (!isProject && !PACKAGE_FOLDER.test(path)) {
    return [`${label} is not the folder of a package`];
  }
  if (!isPlainObject(fields)) {
    return [`${label}: must be an object`];
  }
  const { version, peerDependenciesMeta = {} } = fields;
  // The project may have no version. A link has none either, and this project has no link.
  const hasVersion = isProject || (typeof version === 'string' && VERSION.test(version));
  return [
    ...fieldProblems(fields),
    ...LISTS.filter((list) => fields[list] !== undefined && !isRangeList(fields[list])).map((list) => `${list} must give a range for each package`),
    ...(isPlainObject(peerDependenciesMeta) ? [] : ['peerDependenciesMeta must be an object']),
    ...(hasVersion ? [] : ['must have a version']),
  ].map((problem) => `${label}: ${problem}`);
}

/**
 * @param {string} path
 * @param {Record<string, unknown>} fields
 * @returns {Entry}
 */
function toEntry(path, fields) {
  const name = path.replace(/^(?:.*\/)?node_modules\//, '');
  return {
    path,
    name,
    id: path === PROJECT ? 'the project' : `${name}@${fields.version}`,
    content: Object.fromEntries(Object.entries(fields).filter(([field]) => !UNPUBLISHED.includes(field))),
    flags: FLAGS.filter((flag) => Boolean(fields[flag])),
  };
}

/**
 * @param {Iterable<Entry>} entries
 * @returns {Set<string>} their packages with their versions, such as ms@2.1.3
 */
export function idsOf(entries) {
  return new Set([...entries].map(({ id }) => id));
}

/**
 * @param {Entry[]} entries of packages
 * @returns {Map<string, string[]>} package -> its versions, from the lowest number to the highest
 */
export function versionsOf(entries) {
  const copies = Map.groupBy(entries, ({ name }) => name);
  return new Map([...copies].map(([name, found]) => [name, [...new Set(found.map(({ content }) => content.version))].sort(byNumber)]));
}

/**
 * @param {string | null} text of package-lock.json, or null when it does not exist
 * @returns {{ header: Record<string, unknown>, entries: Entry[], problems: string[] }} what the file says about
 *   itself, and its entries; both are empty when there is a problem
 */
export function readLockfile(text) {
  /** @param {string[]} problems */
  const unreadable = (problems) => ({ header: {}, entries: [], problems });
  const { value, problems } = openJson(LOCKFILE, text);
  if (problems.length > 0) {
    return unreadable(problems);
  }
  if (!isPlainObject(value) || value.lockfileVersion !== 3) {
    return unreadable([`${LOCKFILE}: lockfileVersion must be 3`]);
  }
  const { packages, ...header } = value;
  if (!isPlainObject(packages) || !Object.hasOwn(packages, PROJECT)) {
    return unreadable([`${LOCKFILE}: packages must be an object with an entry for the project`]);
  }
  const found = [...fieldProblems(header), ...Object.entries(packages).flatMap(([path, fields]) => entryProblems(path, fields))];
  if (found.length > 0) {
    return unreadable(found.map((problem) => `${LOCKFILE}: ${problem}`));
  }
  const entries = Object.entries(packages).map(([path, fields]) => toEntry(path, /** @type {Record<string, unknown>} */ (fields)));
  return { header, entries, problems };
}
