// What every registry of the gates shares: it is a JSON object with version 1, and its readers check the
// same kinds of values. The coverage gates import this module too, because the standard's layout has no
// folder for code that two checks share (design D4 of ci-pipeline).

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
 * @param {string} name the registry's file name
 * @param {string | null} text null when the file does not exist
 * @returns {{ value: Record<string, unknown>, problems: string[] }} an empty value when there is a
 *   problem
 */
export function openRegistry(name, text) {
  /** @param {string} problem */
  const unusable = (problem) => ({ value: {}, problems: [problem] });
  if (text === null) {
    return unusable(`${name} is missing`);
  }
  let value;
  try {
    value = JSON.parse(text);
  } catch {
    return unusable(`${name} is not valid JSON`);
  }
  return isPlainObject(value) && value.version === 1 ? { value, problems: [] } : unusable(`${name}: version must be 1`);
}
