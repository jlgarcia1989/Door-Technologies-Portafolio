// What the lockfile check prints for the review of an upgrade (design D7 of ci-pipeline), whether it passes or
// not: the versions of each changed package before and after, with the reason of each new one, which of them run
// a script when they are installed, and what else production gets.

import { reach } from './dependency-graph.mjs';
import { idsOf, versionsOf } from './lockfile.mjs';

/** @typedef {import('./dependency-graph.mjs').Graph} Graph */

/**
 * @param {Graph} graph
 * @returns {Set<string>} the versions that a project without its development dependencies gets
 */
function runtimeOf(graph) {
  return idsOf(reach(graph, ({ isDev }) => !isDev));
}

/**
 * @param {object} upgrade
 * @param {Graph} upgrade.base
 * @param {Graph} upgrade.current
 * @param {Map<string, string>} upgrade.reasons each new version that the upgrade explains, and why it is there
 * @returns {string[]} one line for the size of the lockfile and one for each changed package. Then one for the new
 *   versions with an install script, and one for the development packages that now reach the runtime, if any
 */
export function describeChanges({ base, current, reasons }) {
  const [before, after] = [base, current].map(({ packages }) => versionsOf(packages));
  const [known, now] = [base, current].map(({ packages }) => idsOf(packages));
  const changes = [...new Set([...before.keys(), ...after.keys()])].sort().flatMap((name) => {
    const [from, to] = [before, after].map((versions) => versions.get(name) ?? ['none']).map((versions) => versions.join(', '));
    const why = new Set((after.get(name) ?? []).flatMap((version) => reasons.get(`${name}@${version}`) ?? []));
    return from === to ? [] : [`${name}: ${from} -> ${to}${why.size === 0 ? '' : ` (${[...why].join('; ')})`}`];
  });
  const scripted = [...idsOf(current.packages.filter(({ content }) => content.hasInstallScript))].filter((id) => !known.has(id)).sort();
  const promoted = [...runtimeOf(current).difference(runtimeOf(base))].filter((id) => known.has(id)).sort();
  return [
    `entries: ${base.packages.length} -> ${current.packages.length}, versions of packages: ${known.size} -> ${now.size}`,
    ...changes,
    ...(scripted.length === 0 ? [] : [`new versions with an install script: ${scripted.join(', ')}`]),
    ...(promoted.length === 0 ? [] : [`development packages that now reach the runtime: ${promoted.join(', ')}`]),
  ];
}
