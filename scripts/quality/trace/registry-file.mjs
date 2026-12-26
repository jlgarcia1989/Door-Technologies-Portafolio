// What every registry of the gates shares: it is a JSON object with version 1, and its readers check the
// same kinds of values. The other gates import this module too, because the standard's layout has no
// folder for code that two checks share (design D4 of ci-pipeline).

const DAY = /^\d{4}-\d{2}-\d{2}$/;

/**
 * @param {unknown} value
 * @returns {value is Record<string, unknown>}
 */
export function isPlainObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

/**
 * @param {unknown} value
 * @returns {value is string}
 */
export function isFilledString(value) {
  return typeof value === 'string' && value.trim() !== '';
}

/**
 * @param {unknown} value
 * @returns {boolean} whether the value is a day of the calendar, written YYYY-MM-DD
 */
export function isDay(value) {
  if (typeof value !== 'string' || !DAY.test(value)) {
    return false;
  }
  const time = Date.parse(`${value}T00:00:00Z`);
  // A day past the end of its month, such as 2026-02-30, may roll over to the next month.
  return !Number.isNaN(time) && new Date(time).toISOString().startsWith(value);
}

/**
 * @param {Date} moment
 * @returns {string} its day in UTC, written YYYY-MM-DD, as the registries write theirs
 */
export function dayOf(moment) {
  return moment.toISOString().slice(0, 10);
}

/**
 * @param {unknown} approval
 * @returns {string[]} what it lacks: who gave it, on which day, and where that is recorded
 */
export function approvalProblems(approval) {
  if (!isPlainObject(approval)) {
    return ['approval must be an object'];
  }
  const problems = ['by', 'reference']
    .filter((field) => !isFilledString(approval[field]))
    .map((field) => `approval.${field} must be a non-empty string`);
  return isDay(approval.on) ? problems : [...problems, 'approval.on must be a date written YYYY-MM-DD'];
}

/**
 * @param {string} name the file name
 * @param {string | null} text null when the file does not exist
 * @returns {{ value: unknown, problems: string[] }} no value when there is a problem
 */
export function openJson(name, text) {
  if (text === null) {
    return { value: undefined, problems: [`${name} is missing`] };
  }
  try {
    return { value: JSON.parse(text), problems: [] };
  } catch {
    return { value: undefined, problems: [`${name} is not valid JSON`] };
  }
}

/**
 * @param {string} name the registry's file name
 * @param {string | null} text null when the file does not exist
 * @returns {{ value: Record<string, unknown>, problems: string[] }} an empty value when there is a
 *   problem
 */
export function openRegistry(name, text) {
  const { value, problems } = openJson(name, text);
  if (problems.length > 0) {
    return { value: {}, problems };
  }
  return isPlainObject(value) && value.version === 1 ? { value, problems } : { value: {}, problems: [`${name}: version must be 1`] };
}
