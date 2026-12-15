// How old an inventory observation is, as a label. Pure functions, no I/O.
//
//   fresh    observed within `freshHours`           (default 24 h)
//   aging    older than that, within `staleHours`   (default 72 h)
//   stale    older than `staleHours`
//   unknown  no timestamp, an unreadable one, or one in the future
//
// A price or a stock level is only as good as its age. The label travels with
// every price the API returns so the app can warn about old data instead of
// presenting it as current.

// Listed from most to least trustworthy. `stale` is last: its age is known to
// be a problem, whereas `unknown` only might be.
export const FRESHNESS_LEVELS = ['fresh', 'aging', 'unknown', 'stale'];

export const DEFAULT_FRESHNESS = Object.freeze({ freshHours: 24, staleHours: 72 });

// Clocks on different machines disagree slightly. A timestamp this far ahead
// of "now" is still treated as current; anything further ahead is a bad
// timestamp, not fresh data.
const CLOCK_SKEW_HOURS = 5 / 60;

const MS_PER_HOUR = 60 * 60 * 1000;

/**
 * @param {unknown} observedAt ISO 8601 timestamp of the observation.
 * @param {{ now?: Date, freshHours?: number, staleHours?: number }} [options]
 * @returns {{ freshness: 'fresh' | 'aging' | 'stale' | 'unknown', ageHours: number | null }}
 *   `ageHours` is rounded to one decimal place; null when the age is unknown.
 */
export function classifyFreshness(observedAt, options = {}) {
  const { now = new Date(), freshHours = DEFAULT_FRESHNESS.freshHours, staleHours = DEFAULT_FRESHNESS.staleHours } = options;

  const observed = typeof observedAt === 'string' ? Date.parse(observedAt) : Number.NaN;
  if (Number.isNaN(observed)) return { freshness: 'unknown', ageHours: null };

  const age = (now.getTime() - observed) / MS_PER_HOUR;
  if (age < -CLOCK_SKEW_HOURS) return { freshness: 'unknown', ageHours: null };

  const ageHours = Math.max(0, Math.round(age * 10) / 10);
  if (age <= freshHours) return { freshness: 'fresh', ageHours };
  if (age <= staleHours) return { freshness: 'aging', ageHours };
  return { freshness: 'stale', ageHours };
}

/**
 * The least trustworthy label in a list; `unknown` for an empty list.
 * @param {string[]} labels
 */
export function worstFreshness(labels) {
  if (labels.length === 0) return 'unknown';
  return labels.reduce((worst, label) =>
    FRESHNESS_LEVELS.indexOf(label) > FRESHNESS_LEVELS.indexOf(worst) ? label : worst,
  );
}
