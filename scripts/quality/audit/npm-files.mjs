// The files that npm obeys before any check of this repository can run (design D8 of ci-pipeline). An .npmrc can
// name the shell of `npm run`, so that `npm run audit:gate` runs nothing and exits with 0, or a proxy that answers
// for the registry. With an npm-shrinkwrap.json, npm does not read package-lock.json, which the gates judge.

const OBEYED_BY_NPM = /(?:^|\/)(?:\.npmrc|npm-shrinkwrap\.json)$/i;

/**
 * @param {string[]} files of the repository
 * @returns {string[]} one line for each file that npm would obey
 */
export function npmFileFailures(files) {
  return files.filter((file) => OBEYED_BY_NPM.test(file))
    .map((file) => `${file} changes what npm does before any check can run, so this project keeps none`);
}
