// Compares each entry of a lockfile with what npm's registry publishes under its name and version (design D7 of
// ci-pipeline). It says where they differ, and never quotes either of them: a pull request can write the lockfile.

import { isDeepStrictEqual } from 'node:util';
import { COMPARED_FIELDS, publishedForm } from './published-form.mjs';

/** @typedef {import('./lockfile.mjs').Entry} Entry */
/** @typedef {import('./published-form.mjs').Answer} Answer */

/**
 * @param {Entry[]} entries of packages
 * @param {Map<string, Answer>} answers a package and its version, such as ms@2.1.3 -> what the registry publishes
 * @returns {string[]} each field of an entry that is not the published one; an entry without an answer has none
 */
export function registryDifferences(entries, answers) {
  const published = new Map([...answers].map(([id, answer]) => [id, publishedForm(answer)]));
  return entries.filter(({ id }) => published.has(id)).flatMap(({ path, id, content }) => (
    COMPARED_FIELDS.filter((field) => !isDeepStrictEqual(content[field], published.get(id)[field]))
      .map((field) => `${path}: ${field} of ${id} is not what npm's registry publishes`)));
}
