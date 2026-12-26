// The rules for each entry of a lockfile that need no other lockfile (design D7 of ci-pipeline): it comes from
// npm's registry, it has only the fields of a plain package, it asks for others by a range of versions, nothing
// that it needs is missing, somebody needs it, and its flags are those that npm derives from what leads to it. npm trusts a lockfile. With a wrong flag,
// `npm audit --omit=dev` and `npm ci --omit=dev` leave a runtime package out. With the field `name`, `npm audit`
// asks for the advisories of that name, and not for those of the package that it installs.

import { reach } from './dependency-graph.mjs';
import { LISTS } from './lockfile.mjs';

/** @typedef {import('./dependency-graph.mjs').Dependency} Dependency */
/** @typedef {import('./dependency-graph.mjs').Graph} Graph */
/** @typedef {import('./lockfile.mjs').Entry} Entry */

const REGISTRY = 'https://registry.npmjs.org';
/**
 * What npm reads as an alias, a repository, a folder, an address or the file of a package (npm-package-arg). No range
 * of versions looks like one.
 */
const OTHER_SOURCE = /[:/]|^\.|\.(?:tgz|tar|tar\.gz)$/i;
const SHA_512 = /^sha512-[A-Za-z0-9+/]{86}==$/;
/** What npm writes for a plain package of its registry, next to its flags and to the notice that it is deprecated. */
const FIELDS = [
  'version', 'resolved', 'integrity', 'license', 'engines', 'os', 'cpu', 'libc', 'bin', 'funding', 'hasInstallScript',
  'dependencies', 'optionalDependencies', 'peerDependencies', 'peerDependenciesMeta',
];

/**
 * The flags of npm, in the order in which it writes them. An entry has a flag when only the dependencies of
 * that kind lead to it.
 * @type {[flag: string, isOfItsKind: (dependency: Dependency) => boolean][]}
 */
const FLAGS = [
  ['peer', ({ isPeer }) => isPeer],
  ['dev', ({ isDev }) => isDev],
  ['optional', ({ isOptional }) => isOptional],
  ['devOptional', ({ isDev, isOptional }) => isDev || isOptional],
];

/**
 * @param {Entry} entry of a package
 * @returns {string[]} why it is not what npm's registry has under its name and version
 */
function sourceFailures({ path, name, id, content }) {
  const { version, resolved, integrity } = content;
  const address = `${REGISTRY}/${name}/-/${name.split('/').at(-1)}-${version}.tgz`;
  const failures = [];
  if (resolved === undefined) {
    failures.push(`${path}: ${id} names no source, and it should be ${address}`);
  } else if (resolved !== address) {
    failures.push(`${path}: ${id} does not come from ${address}`);
  }
  if (typeof integrity !== 'string' || !SHA_512.test(integrity)) {
    failures.push(`${path}: ${id} has no SHA-512 integrity`);
  }
  return failures;
}

/**
 * @param {Entry} entry of a package
 * @returns {string[]} each field that a plain package of the registry does not have
 */
function fieldFailures({ path, id, content }) {
  return Object.keys(content).filter((field) => !FIELDS.includes(field))
    .map((field) => `${path}: ${id} has the field ${field}, which this check does not accept`);
}

/**
 * @param {Entry} entry of a package, or the one of the project
 * @returns {string[]} each package that it asks for in another way than by a range of versions
 */
function rangeFailures({ id, content }) {
  return LISTS.flatMap((list) => Object.entries(content[list] ?? {})).filter(([, range]) => OTHER_SOURCE.test(range))
    .map(([name]) => `${id} asks for ${name} with something else than a range of versions`);
}

/**
 * @param {Graph} graph
 * @returns {(entry: Entry) => string[]} gives the flags that npm derives for an entry
 */
function deriveFlags(graph) {
  const others = FLAGS.map(([flag, isOfItsKind]) => ({ flag, reached: reach(graph, (dependency) => !isOfItsKind(dependency)) }));
  return (entry) => {
    const flags = others.filter(({ reached }) => !reached.has(entry)).map(({ flag }) => flag);
    // npm writes the flag for either of the two kinds only when it writes neither of theirs.
    return flags.includes('dev') || flags.includes('optional') ? flags.filter((flag) => flag !== 'devOptional') : flags;
  };
}

/**
 * @param {Graph} graph
 * @returns {string[]} each entry that breaks a rule, and why
 */
export function entryFailures(graph) {
  const { project, packages, dependencies } = graph;
  const flagsOf = deriveFlags(graph);
  // npm installs no package that only an optional peer dependency leads to.
  const needed = reach(graph, ({ isPeer, isOptional }) => !(isPeer && isOptional));
  /** @param {Entry} entry */
  const missing = (entry) => dependencies.get(entry)
    .filter(({ target, isOptional }) => target === null && !isOptional)
    .map(({ name }) => `${entry.id} needs ${name}, and the lockfile has no copy for it`);
  /** @param {Entry} entry */
  const placeFailures = (entry) => {
    if (!needed.has(entry)) {
      return [`${entry.path}: nobody needs ${entry.id}`];
    }
    const [flags, derived] = [entry.flags, flagsOf(entry)].map((list) => list.join(', '));
    return flags === derived ? [] : [`${entry.path}: the flags of ${entry.id} are [${flags}], and should be [${derived}]`];
  };
  return [
    ...missing(project),
    ...rangeFailures(project),
    ...packages.flatMap((entry) => [
      ...missing(entry), ...rangeFailures(entry), ...sourceFailures(entry), ...fieldFailures(entry), ...placeFailures(entry),
    ]),
  ];
}
