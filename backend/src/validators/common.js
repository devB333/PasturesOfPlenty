// Small checks shared by the validators. Each one reads a single field,
// records any problem in `issues`, and returns the cleaned value.

export const isPlainObject = (value) => typeof value === 'object' && value !== null && !Array.isArray(value);

const missing = (value) => value === undefined || value === null;

/**
 * An optional string: trimmed, and null when absent or blank.
 * @returns {string | null}
 */
export function optionalString(source, field, { max }, issues, path = field) {
  const value = source[field];
  if (missing(value)) return null;
  if (typeof value !== 'string') {
    issues.push({ path, message: 'Must be a string.' });
    return null;
  }
  const trimmed = value.trim();
  if (trimmed.length > max) {
    issues.push({ path, message: `Must be at most ${max} characters.` });
    return null;
  }
  return trimmed || null;
}

/**
 * An optional number greater than zero; null when absent.
 * @returns {number | null}
 */
export function optionalPositiveNumber(source, field, issues, path = field) {
  const value = source[field];
  if (missing(value)) return null;
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) {
    issues.push({ path, message: 'Must be a number greater than 0.' });
    return null;
  }
  return value;
}

/**
 * A string that must be present and not blank.
 * @returns {string | null} null when invalid (an issue has been recorded)
 */
export function requiredString(source, field, { max }, issues, path = field) {
  const before = issues.length;
  const value = optionalString(source, field, { max }, issues, path);
  if (value === null && issues.length === before) issues.push({ path, message: 'Is required.' });
  return value;
}

/**
 * A number within [min, max].
 *
 * @param {{ min: number, max: number, required?: boolean, fromString?: boolean, exclusiveMin?: boolean }} rule
 *   `fromString` accepts the text form, for query strings ("39.96").
 *   `exclusiveMin` requires the value to be greater than `min`, not equal.
 * @returns {number | null} null when absent or invalid
 */
export function numberInRange(source, field, rule, issues, path = field) {
  const { min, max, required = false, fromString = false, exclusiveMin = false } = rule;
  let value = source[field];

  if (missing(value) || value === '') {
    if (required) issues.push({ path, message: 'Is required.' });
    return null;
  }
  if (fromString && typeof value === 'string' && value.trim() !== '') value = Number(value);

  const tooLow = exclusiveMin ? value <= min : value < min;
  if (typeof value !== 'number' || !Number.isFinite(value) || tooLow || value > max) {
    const lower = exclusiveMin ? `greater than ${min}` : `at least ${min}`;
    issues.push({ path, message: `Must be a number ${lower} and at most ${max}.` });
    return null;
  }
  return value;
}
