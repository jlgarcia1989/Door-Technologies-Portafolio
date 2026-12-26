// Which new versions an upgrade explains (design D7 of ci-pipeline). npm changes more than the packages that
// it is told to upgrade: their new versions can require newer versions of others, and npm takes the newest
// version of what only they need. Any other new version is no part of the upgrade.

import { reach } from './dependency-graph.mjs';
import { idsOf } from './lockfile.mjs';

/** @typedef {import('./dependency-graph.mjs').Dependency} Dependency */
/** @typedef {import('./dependency-graph.mjs').Graph} Graph */
/** @typedef {import('./lockfile.mjs').Entry} Entry */
/** @typedef {[id: string, reason: string]} Explanation a new version, and why it is there */

/**
 * @param {Entry} entry
 * @param {Dependency} dependency of it
 * @returns {string} what its package asks for, whatever its own version. No name of a package has a space
 */
function requestOf(entry, { name, range }) {
  return `${entry.name} ${name} ${range}`;
}

/**
 * @param {Entry[]} copies of a new version
 * @param {Graph} current
 * @param {Set<string>} asked what each package asked for in the base
 * @returns {Explanation[]} each version that they get for something that their package did not ask for before
 */
function requiredBy(copies, current, asked) {
  return copies.flatMap((copy) => current.dependencies.get(copy)
    .filter((dependency) => dependency.target !== null && !asked.has(requestOf(copy, dependency)))
    .map(({ range, target }) => [target.id, `${copy.id} asks for ${JSON.stringify(range)}`]));
}

/**
 * @param {object} upgrade
 * @param {Graph} upgrade.base
 * @param {Graph} upgrade.current
 * @param {Set<string>} upgrade.named the packages to upgrade
 * @returns {Map<string, string>} each version that the base does not have and the upgrade explains, such as
 *   ms@2.1.3, and the reason
 */
export function explainNewVersions({ base, current, named }) {
  const known = idsOf(base.packages);
  const asked = new Set([...base.dependencies].flatMap(([entry, needs]) => needs.map((need) => requestOf(entry, need))));
  const added = Map.groupBy(current.packages.filter(({ id }) => !known.has(id)), ({ id }) => id);
  const needed = idsOf(reach(current, () => true));
  /** @type {Map<string, string>} */
  const reasons = new Map();
  /** @param {Explanation[]} explanations of any versions. The first one of a new version counts */
  const explain = (explanations) => {
    for (const [id, reason] of explanations) {
      if (added.has(id) && !reasons.has(id)) {
        reasons.set(id, reason);
      }
    }
  };

  explain([...added].filter(([, [{ name }]]) => named.has(name)).map(([id]) => [id, 'named']));
  let count;
  do {
    count = reasons.size;
    // This loop also visits the versions that it explains.
    for (const id of reasons.keys()) {
      explain(requiredBy(added.get(id), current, asked));
    }
    const elsewhere = idsOf(reach(current, ({ target }) => !reasons.has(target.id)));
    explain([...needed].filter((id) => !elsewhere.has(id)).map((id) => [id, 'only new versions lead to it']));
  } while (reasons.size > count);
  return reasons;
}
