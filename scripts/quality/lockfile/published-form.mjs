// Gives what npm's registry publishes about a version the form in which npm writes it in a lockfile (design D7 of
// ci-pipeline). The rules are those of npm 11.21.3: normalize.js of @npmcli/package-json, and shrinkwrap.js of
// @npmcli/arborist. An answer in a form that these rules do not know stays as it is, so the comparison fails.

import { isPlainObject } from '../trace/registry-file.mjs';

/** What decides what npm installs and runs, and the license, which a reviewer reads in the lockfile. */
export const COMPARED_FIELDS = [
  'integrity', 'dependencies', 'optionalDependencies', 'peerDependencies', 'peerDependenciesMeta', 'bundleDependencies',
  'bin', 'hasInstallScript', 'engines', 'os', 'cpu', 'libc', 'license',
];
const INSTALL_SCRIPTS = ['preinstall', 'install', 'postinstall'];

/** @typedef {Record<string, any>} Answer what the registry publishes about a version */

/**
 * @param {unknown} value of a field
 * @returns {boolean} whether npm writes the field
 */
function isWritten(value) {
  return Boolean(value) && (typeof value !== 'object' || Object.keys(value).length > 0);
}

/**
 * @param {Answer} answer
 * @returns {unknown} its commands, each with the path of its file
 */
function formOfBin({ name, bin }) {
  const commands = typeof bin === 'string' ? { [name.split('/').at(-1)]: bin } : bin;
  if (!isPlainObject(commands)) {
    return commands;
  }
  return Object.fromEntries(Object.entries(commands).map(([command, file]) => [command, String(file).replace(/^\.\//, '')]));
}

/**
 * @param {Answer} answer
 * @returns {unknown} its dependencies, without those that it also calls optional
 */
function formOfDependencies({ dependencies, optionalDependencies }) {
  if (!isPlainObject(dependencies) || !isPlainObject(optionalDependencies)) {
    return dependencies;
  }
  return Object.fromEntries(Object.entries(dependencies).filter(([name]) => !Object.hasOwn(optionalDependencies, name)));
}

/**
 * @param {Answer} answer
 * @returns {Record<string, unknown>} the compared fields that npm would write in the entry of the version
 */
export function publishedForm(answer) {
  const { dist, scripts, license, bundledDependencies, bundleDependencies = bundledDependencies } = answer;
  const form = {
    ...answer,
    integrity: dist?.integrity,
    dependencies: formOfDependencies(answer),
    bundleDependencies,
    bin: formOfBin(answer),
    hasInstallScript: INSTALL_SCRIPTS.some((script) => Boolean(scripts?.[script])),
    license: license?.type ?? license,
  };
  return Object.fromEntries(COMPARED_FIELDS.map((field) => [field, form[field]]).filter(([, value]) => isWritten(value)));
}
