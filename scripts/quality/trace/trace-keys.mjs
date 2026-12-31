// The keys of the trace: `<capability>/<requirement>[/<scenario>]`. Each part is the slug of a title,
// as the standard's registry rules (section 4) write it.

const DIACRITICS = /\p{M}+/gu;
const OTHER_CHARACTERS = /[^a-z0-9]+/g;
const OUTER_HYPHENS = /^-|-$/g;
const SLUG = '[a-z0-9]+(?:-[a-z0-9]+)*';
const TRACE_KEY = new RegExp(`^${SLUG}(?:/${SLUG}){1,2}$`);

/**
 * @param {string} title the title of a requirement or a scenario, or the folder of a capability
 * @returns {string} its part of a key; empty when the title holds no letter or digit
 */
export function slugify(title) {
  return title
    .normalize('NFD')
    .replace(DIACRITICS, '')
    .toLowerCase()
    .replace(OTHER_CHARACTERS, '-')
    .replace(OUTER_HYPHENS, '');
}

/**
 * @param {unknown} value
 * @returns {value is string} whether the value is written as the key of a requirement or a scenario
 */
export function isTraceKey(value) {
  return typeof value === 'string' && TRACE_KEY.test(value);
}
