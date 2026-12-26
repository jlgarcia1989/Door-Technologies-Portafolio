// What each entry of a lockfile needs, and which copy it gets (design D7 of ci-pipeline). It follows Node.js,
// which looks for a package in the node_modules folder of the one that needs it, and then in each folder
// above, and npm, which decides what kind of dependency each one is.

/** @typedef {import('./lockfile.mjs').Entry} Entry */

/**
 * @typedef {object} Dependency
 * @property {string} name of the package that an entry needs
 * @property {string} range of versions that it asks for
 * @property {boolean} isDev whether only the development of the project needs it
 * @property {boolean} isOptional whether the entry works without it
 * @property {boolean} isPeer whether the entry leaves it to whoever needs the entry
 * @property {Entry | null} target the copy that the entry gets, or null when there is none
 */

/**
 * @typedef {object} Graph
 * @property {Entry} project
 * @property {Entry[]} packages every other entry
 * @property {Map<Entry, Dependency[]>} dependencies what each entry needs, the project too
 */

/**
 * @param {Entry} entry
 * @returns {Omit<Dependency, 'target'>[]} what it needs
 */
function needsOf({ path, content }) {
  const { peerDependenciesMeta = {} } = content;
  // The order in which npm reads the lists: for a package in several of them, the last one counts.
  /** @type {[list: string, kindOf: (name: string) => Partial<Dependency>][]} */
  const lists = [
    ['peerDependencies', (name) => ({ isPeer: true, isOptional: Boolean(peerDependenciesMeta[name]?.optional) })],
    ['dependencies', () => ({})],
    ['optionalDependencies', () => ({ isOptional: true })],
  ];
  // npm installs the development dependencies of the project, and of no package.
  if (path === '') {
    lists.push(['devDependencies', () => ({ isDev: true })]);
  }
  const needs = lists.flatMap(([list, kindOf]) => Object.entries(content[list] ?? {}).map(([name, range]) => (
    [name, { name, range, isDev: false, isOptional: false, isPeer: false, ...kindOf(name) }])));
  return [...new Map(needs).values()];
}

/**
 * @param {Map<string, Entry>} copies by their folder
 * @param {string} folder of the entry that needs the package
 * @param {string} name of the package
 * @returns {Entry | null} the copy that the entry gets
 */
function findCopy(copies, folder, name) {
  const copy = copies.get(`${folder === '' ? '' : `${folder}/`}node_modules/${name}`);
  if (copy !== undefined || folder === '') {
    return copy ?? null;
  }
  return findCopy(copies, folder.slice(0, Math.max(folder.lastIndexOf('/node_modules/'), 0)), name);
}

/**
 * @param {Entry[]} entries of a lockfile, with the one of the project
 * @returns {Graph}
 */
export function openGraph(entries) {
  const copies = new Map(entries.map((entry) => [entry.path, entry]));
  const project = /** @type {Entry} */ (copies.get(''));
  const dependencies = new Map(entries.map((entry) => (
    [entry, needsOf(entry).map((need) => ({ ...need, target: findCopy(copies, entry.path, need.name) }))])));
  return { project, packages: entries.filter((entry) => entry !== project), dependencies };
}

/**
 * @param {Graph} graph
 * @param {(dependency: Dependency) => boolean} isFollowed
 * @returns {Set<Entry>} the project, and each copy that it leads to through the dependencies to follow
 */
export function reach({ project, dependencies }, isFollowed) {
  const reached = new Set([project]);
  // This loop also visits the entries that it adds.
  for (const entry of reached) {
    for (const dependency of dependencies.get(entry)) {
      if (dependency.target !== null && isFollowed(dependency)) {
        reached.add(dependency.target);
      }
    }
  }
  return reached;
}
