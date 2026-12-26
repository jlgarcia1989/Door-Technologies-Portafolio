'use strict';
// Builds what npm's registry would answer for the versions of a fixture lockfile (design D7 of ci-pipeline), so
// that no test asks it.

/**
 * @param {{ packages: Record<string, Record<string, any>> }} lockfile that makeLockfile built
 * @returns {Record<string, Record<string, any>>} the address of each version -> its answer, which holds what the
 *   last copy of the version says
 */
function publishedAnswers({ packages }) {
  const copies = Object.entries(packages).filter(([folder]) => folder !== '');
  return Object.fromEntries(copies.map(([folder, { integrity, resolved, hasInstallScript, ...fields }]) => {
    const name = folder.replace(/^(?:.*\/)?node_modules\//, '');
    const scripts = hasInstallScript ? { install: 'node install.js' } : {};
    return [
      `https://registry.npmjs.org/${name.replace('/', '%2F')}/${fields.version}`,
      { name, ...fields, scripts, dist: { integrity, tarball: resolved } },
    ];
  }));
}

module.exports = { publishedAnswers };
