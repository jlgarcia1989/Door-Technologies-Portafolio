// The rules of the lockfile check (design D7 of ci-pipeline): an upgrade changes the packages that it names,
// and what their new versions require, and nothing else. The rules compare versions, not folders: npm keeps
// copies of a version in several folders, and an upgrade moves them.

import { isDeepStrictEqual } from 'node:util';
import { openGraph } from './dependency-graph.mjs';
import { entryFailures } from './entry-rules.mjs';
import { idsOf, LISTS, LOCKFILE, readLockfile, versionsOf } from './lockfile.mjs';
import { explainNewVersions } from './new-versions.mjs';
import { describeChanges } from './upgrade-notes.mjs';

/** @typedef {import('../trace/command-line.mjs').GateResult} GateResult */
/** @typedef {import('./dependency-graph.mjs').Graph} Graph */
/** @typedef {import('./lockfile.mjs').Entry} Entry */

/**
 * @typedef {object} Upgrade
 * @property {Graph} base
 * @property {Graph} current
 * @property {Set<string>} named the packages to upgrade
 * @property {Set<string>} known the versions that the base has, such as ms@2.1.3
 * @property {Map<string, string>} reasons each new version that the upgrade explains, and why it is there
 */

const list = new Intl.ListFormat('en-GB');

/**
 * @param {Record<string, unknown>} before
 * @param {Record<string, unknown>} after
 * @returns {string[]} the fields that differ, in code-unit order
 */
function changedFields(before, after) {
  const fields = new Set([...Object.keys(before), ...Object.keys(after)]);
  return [...fields].filter((field) => !isDeepStrictEqual(before[field], after[field])).sort();
}

/**
 * @param {Upgrade} upgrade
 * @returns {string[]} each named package that does not change, which tells a wrong name or a wrong base
 */
function namedFailures({ base, current, named }) {
  const [before, after] = [base, current].map(({ packages }) => versionsOf(packages));
  return [...named].flatMap((name) => {
    if (!before.has(name)) {
      return [`${name} is named, and the base has no such package`];
    }
    return isDeepStrictEqual(before.get(name), after.get(name)) ? [`${name} is named, and none of its versions changed`] : [];
  });
}

/**
 * @param {Upgrade} upgrade
 * @returns {string[]} each change to the project's own entry, but the ranges of the named packages
 */
function projectFailures({ base, current, named }) {
  const [before, after] = [base, current].map(({ project }) => project.content);
  /** @param {string | undefined} range */
  const quote = (range) => (range === undefined ? 'none' : JSON.stringify(range));
  return changedFields(before, after).flatMap((field) => {
    if (!LISTS.includes(field)) {
      return [`the project's ${field} changed`];
    }
    const [from, to] = [before, after].map((content) => content[field] ?? {});
    return changedFields(from, to)
      .filter((name) => !(named.has(name) && Object.hasOwn(from, name) && Object.hasOwn(to, name)))
      .map((name) => `the project's ${field}: ${name} changed from ${quote(from[name])} to ${quote(to[name])}`);
  });
}

/**
 * @param {Upgrade} upgrade
 * @returns {string[]} each new version that the upgrade does not explain, with who gets it
 */
function newFailures({ current, known, reasons }) {
  const unexplained = [...idsOf(current.packages)].filter((id) => !known.has(id) && !reasons.has(id));
  return unexplained.flatMap((id) => {
    const users = idsOf([...current.dependencies]
      .filter(([, needs]) => needs.some(({ target }) => target?.id === id))
      .map(([entry]) => entry));
    // One that nobody needs fails by the rules for each entry.
    return users.size === 0 ? [] : [`nothing in the upgrade requires ${id}, which ${list.format(users)} ${users.size === 1 ? 'gets' : 'get'}`];
  });
}

/**
 * @param {Entry} entry
 * @param {Entry[]} copies of its version in the base
 * @returns {string[]} what was published with the version, and is not the same now
 */
function contentFailures({ id, content }, copies) {
  if (copies.some((copy) => isDeepStrictEqual(copy.content, content))) {
    return [];
  }
  return [`${id} has no new version, and its ${list.format(changedFields(copies[0].content, content))} changed`];
}

/**
 * @param {Entry} entry
 * @param {Entry[]} copies of its version in the base
 * @param {Upgrade} upgrade
 * @returns {string[]} each package that it needs, and of which it gets another version than those copies got
 */
function targetFailures(entry, copies, { base, current, named, known }) {
  const before = copies.flatMap((copy) => base.dependencies.get(copy));
  return current.dependencies.get(entry)
    // It may get any version of a named package, and another rule judges the new versions.
    .filter(({ target }) => target === null || (known.has(target.id) && !named.has(target.name)))
    .flatMap(({ name, target }) => {
      /** @param {Entry | null} copy */
      const label = (copy) => copy?.id ?? `no copy of ${name}`;
      const got = new Set(before.filter((need) => need.name === name).map((need) => label(need.target)));
      // What it did not need before is a change of its content, which another rule judges.
      return got.size === 0 || got.has(label(target)) ? [] : [`${entry.id} gets ${label(target)}, and in the base it got ${list.format(got)}`];
    });
}

/**
 * @param {Upgrade} upgrade
 * @returns {string[]} what changes for the versions that the base has too, and for the project
 */
function keptFailures(upgrade) {
  const { base, current } = upgrade;
  const copiesInBase = Map.groupBy(base.dependencies.keys(), ({ id }) => id);
  return [...current.dependencies.keys()].filter(({ id }) => copiesInBase.has(id)).flatMap((entry) => {
    const copies = /** @type {Entry[]} */ (copiesInBase.get(entry.id));
    // Another rule judges the content of the project's own entry.
    return [...(entry === current.project ? [] : contentFailures(entry, copies)), ...targetFailures(entry, copies, upgrade)];
  });
}

/**
 * @param {object} input
 * @param {string | null} input.base the lockfile of the base, or null when it has none
 * @param {string | null} input.current the lockfile to judge, or null when there is none
 * @param {string[]} input.named the packages to upgrade
 * @returns {GateResult}
 */
export function checkUpgrade(input) {
  const [before, after] = [input.base, input.current].map(readLockfile);
  const unreadable = [...before.problems.map((problem) => `in the base, ${problem}`), ...after.problems];
  if (unreadable.length > 0) {
    return { notes: [], failures: unreadable };
  }
  const [base, current] = [before, after].map(({ entries }) => openGraph(entries));
  const named = new Set(input.named);
  const upgrade = { base, current, named, known: idsOf(base.packages), reasons: explainNewVersions({ base, current, named }) };
  // Several copies of a version can fail for the same reason.
  const failures = new Set([
    ...namedFailures(upgrade),
    ...changedFields(before.header, after.header).map((field) => `${LOCKFILE}'s ${field} changed`),
    ...projectFailures(upgrade),
    ...newFailures(upgrade),
    ...keptFailures(upgrade),
    ...entryFailures(current),
  ]);
  return { notes: describeChanges(upgrade), failures: [...failures] };
}
