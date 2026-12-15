// Orders candidate baskets. Pure functions, no I/O.
//
// A "candidate" is anything with these fields; ranking reads nothing else:
//
//   key        string   stable identifier, the final tie-breaker
//   complete   boolean  covers every required ingredient
//   coverage   { covered, required }
//   total      number   cost of the covered ingredients
//   distanceKm number   distance to travel
//   freshness  { status, counts: { fresh, aging, stale, unknown } }
//   items      [{ ingredient: { id }, lineTotal }]   (balanced mode only)
//
// Today every candidate is one store's basket. The function takes a plain
// list so that a future multi-store optimizer can hand in candidates that
// each combine several stores (with `total` and `distanceKm` covering the
// whole trip) and reuse the same ordering.
//
// Modes:
//
//   cheapest  lowest total
//   closest   shortest distance
//   coverage  most ingredients covered
//   balanced  a weighted score of coverage, cost, distance, and data freshness
//
// In every mode a complete basket ranks ahead of a partial one. A partial
// basket's total is not a bargain - it is low because things are missing - so
// among partial baskets "cheapest" compares coverage before cost.

import { FRESHNESS_LEVELS } from '../utils/freshness.js';

export const RANKING_MODES = ['balanced', 'cheapest', 'closest', 'coverage'];
export const DEFAULT_RANKING_MODE = 'balanced';

// How much each factor contributes to the balanced score. They sum to 1.
export const BALANCED_WEIGHTS = Object.freeze({ coverage: 0.4, cost: 0.3, distance: 0.2, freshness: 0.1 });

// How far to trust a price or stock level of each age, from 0 to 1.
const FRESHNESS_SCORES = { fresh: 1, aging: 0.7, unknown: 0.4, stale: 0.2 };

const fraction = (candidate) =>
  candidate.coverage.required > 0 ? candidate.coverage.covered / candidate.coverage.required : 0;

const byComplete = (a, b) => Number(b.complete) - Number(a.complete);
const byCoverage = (a, b) => fraction(b) - fraction(a);
const byTotal = (a, b) => a.total - b.total;
const byDistance = (a, b) => a.distanceKm - b.distanceKm;
const byFreshness = (a, b) =>
  FRESHNESS_LEVELS.indexOf(a.freshness.status) - FRESHNESS_LEVELS.indexOf(b.freshness.status);
const byKey = (a, b) => String(a.key).localeCompare(String(b.key));
const byScore = (a, b) => b.score - a.score;

const ORDER = {
  cheapest: [byComplete, byCoverage, byTotal, byDistance],
  closest: [byComplete, byDistance, byCoverage, byTotal],
  coverage: [byCoverage, byTotal, byDistance],
  balanced: [byComplete, byScore, byTotal, byDistance],
};

const round = (value, places) => Number(value.toFixed(places));

/**
 * The balanced score of each candidate, from 0 to 100, with its parts.
 *
 *   coverage   covered / required
 *   cost       how close the candidate's prices are to the best on offer:
 *              the cheapest price found anywhere among the candidates for
 *              each ingredient it covers, added up, divided by its total.
 *              Comparing like with like keeps a store from scoring well on
 *              cost merely because it lacks the expensive ingredients.
 *   distance   1 at the search origin, falling to 0 at the edge of the radius
 *   freshness  average trust in the age of the prices used
 */
function scoreCandidates(candidates, radiusKm) {
  const cheapest = new Map();
  for (const candidate of candidates) {
    for (const item of candidate.items) {
      const best = cheapest.get(item.ingredient.id);
      if (best === undefined || item.lineTotal < best) cheapest.set(item.ingredient.id, item.lineTotal);
    }
  }
  const reach = radiusKm > 0 ? radiusKm : Math.max(...candidates.map((candidate) => candidate.distanceKm), 1);

  return candidates.map((candidate) => {
    const bestPossible = candidate.items.reduce((sum, item) => sum + cheapest.get(item.ingredient.id), 0);
    const counted = Object.entries(candidate.freshness.counts);
    const priced = counted.reduce((sum, [, count]) => sum + count, 0);

    const parts = {
      coverage: fraction(candidate),
      // Nothing covered scores nothing; a basket that costs nothing scores full marks.
      cost: candidate.items.length === 0 ? 0 : candidate.total > 0 ? Math.min(1, bestPossible / candidate.total) : 1,
      distance: Math.min(1, Math.max(0, 1 - candidate.distanceKm / reach)),
      freshness:
        priced === 0 ? 0 : counted.reduce((sum, [label, count]) => sum + FRESHNESS_SCORES[label] * count, 0) / priced,
    };
    const score = Object.entries(BALANCED_WEIGHTS).reduce((sum, [part, weight]) => sum + weight * parts[part], 0);

    return {
      ...candidate,
      score: round(score * 100, 1),
      scoreParts: Object.fromEntries(Object.entries(parts).map(([part, value]) => [part, round(value, 3)])),
    };
  });
}

/**
 * Returns the candidates in ranked order, each with a 1-based `rank`.
 * The input is not modified.
 *
 * @param {object[]} candidates See the top of this file for the fields read.
 * @param {{ mode?: string, radiusKm?: number }} [options]
 *   `radiusKm` is the search radius, used to scale distance in balanced mode.
 * @returns {object[]} In balanced mode each result also carries `score`
 *   (0-100) and `scoreParts`.
 */
export function rankBaskets(candidates, { mode = DEFAULT_RANKING_MODE, radiusKm } = {}) {
  if (!Object.hasOwn(ORDER, mode)) throw new RangeError(`Unknown ranking mode "${mode}".`);

  const prepared = mode === 'balanced' ? scoreCandidates(candidates, radiusKm) : [...candidates];
  // Fresher data, then the key, settle anything still tied, so the order is
  // the same every time.
  const comparators = [...ORDER[mode], byFreshness, byKey];

  return prepared
    .sort((a, b) => {
      for (const compare of comparators) {
        const result = compare(a, b);
        if (result !== 0) return result;
      }
      return 0;
    })
    .map((candidate, index) => ({ rank: index + 1, ...candidate }));
}
