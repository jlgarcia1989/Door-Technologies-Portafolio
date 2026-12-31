// The files that npm obeys before any check of this repository can run (design D8 of ci-pipeline). An .npmrc can
// name the shell of `npm run`, so that `npm run audit:gate` runs nothing and exits with 0, or a proxy that answers
// for the registry. With an npm-shrinkwrap.json, npm does not read package-lock.json, which the gates judge. In a
// node_modules folder, npm looks for the programs of its scripts, and `npm install` keeps the packages that it finds.

const OBEYED_BY_NPM = /^(?:.*\/)?(?:\.npmrc|npm-shrinkwrap\.json)$/i;
/** The folder, or a link in its place, up to the first one of the path. */
const INSTALLED = /^(?:[^/]+\/)*?node_modules(?=\/|$)/i;

/**
 * @param {string[]} files of the repository
 * @returns {string[]} one line for each file, and each folder, that npm would obey
 */
export function npmFileFailures(files) {
  const obeyed = files.flatMap((file) => (INSTALLED.exec(file) ?? OBEYED_BY_NPM.exec(file) ?? []).slice(0, 1));
  return [...new Set(obeyed)].map((file) => `${file} changes what npm does before any check can run, so this project keeps none`);
}
