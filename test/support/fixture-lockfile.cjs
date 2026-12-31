'use strict';
// Builds the lockfiles that the tests of the lockfile check read (design D7 of ci-pipeline), in the form
// that npm writes, from only what a test cares about.

const { createHash } = require('node:crypto');

/**
 * @param {string} name of a package
 * @param {string} version
 * @returns {{ version: string, resolved: string, integrity: string }} what npm writes in every copy of it
 */
function publishedFields(name, version) {
  const file = `${name.split('/').at(-1)}-${version}.tgz`;
  return {
    version,
    resolved: `https://registry.npmjs.org/${name}/-/${file}`,
    integrity: `sha512-${createHash('sha512').update(file).digest('base64')}`,
  };
}

/**
 * @param {Record<string, unknown>} project what the project says about itself, such as its dependencies
 * @param {Record<string, Record<string, unknown> & { version: string }>} packages where npm keeps a copy, such
 *   as `send > ms` for the one inside send -> its version, and the fields to add or to replace
 * @returns {{ name: string, version: string, lockfileVersion: number, requires: boolean,
 *   packages: Record<string, Record<string, any>> }} the content of package-lock.json
 */
function makeLockfile(project, packages) {
  const shop = { name: 'shop', version: '1.0.0' };
  const entries = Object.entries(packages).map(([place, fields]) => {
    const names = place.split(' > ');
    return [`node_modules/${names.join('/node_modules/')}`, { ...publishedFields(names.at(-1), fields.version), ...fields }];
  });
  return { ...shop, lockfileVersion: 3, requires: true, packages: { '': { ...shop, ...project }, ...Object.fromEntries(entries) } };
}

module.exports = { makeLockfile };
