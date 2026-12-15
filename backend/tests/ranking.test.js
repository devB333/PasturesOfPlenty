import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { BALANCED_WEIGHTS, DEFAULT_RANKING_MODE, RANKING_MODES, rankBaskets } from '../src/services/ranking.js';

/**
 * A candidate basket. `prices` maps ingredient id -> line total for what the
 * candidate covers; `required` is how many ingredients the recipe needs.
 */
function candidate(key, { prices, required = 4, distanceKm, freshness = 'fresh' }) {
  const items = Object.entries(prices).map(([id, lineTotal]) => ({ ingredient: { id }, lineTotal }));
  const counts = { fresh: 0, aging: 0, stale: 0, unknown: 0 };
  counts[freshness] = items.length;

  return {
    key,
    complete: items.length === required,
    coverage: { covered: items.length, required },
    total: Number(items.reduce((sum, item) => sum + item.lineTotal, 0).toFixed(2)),
    distanceKm,
    freshness: { status: items.length === 0 ? 'unknown' : freshness, counts },
    items,
  };
}

const all = (a, b, c, d) => ({ a, b, c, d });
const order = (candidates, options) => rankBaskets(candidates, options).map((basket) => basket.key);

// Three complete baskets and two partial ones, each best at something.
const near = candidate('near', { prices: all(5, 5, 5, 5), distanceKm: 1 }); // 20.00, 1 km
const cheap = candidate('cheap', { prices: all(3, 3, 3, 3), distanceKm: 9 }); // 12.00, 9 km
const middle = candidate('middle', { prices: all(3.5, 3.5, 3.5, 3.5), distanceKm: 3 }); // 14.00, 3 km
const partialNear = candidate('partial-near', { prices: { a: 3 }, distanceKm: 0.5 }); // 1 of 4
const partialMost = candidate('partial-most', { prices: { a: 4, b: 4, c: 4 }, distanceKm: 6 }); // 3 of 4
const baskets = [partialNear, middle, cheap, partialMost, near];

describe('rankBaskets: modes', () => {
  test('the modes offered, and the default', () => {
    assert.deepEqual(RANKING_MODES, ['balanced', 'cheapest', 'closest', 'coverage']);
    assert.equal(DEFAULT_RANKING_MODE, 'balanced');
  });

  test('cheapest: complete baskets by total, then partial ones by coverage', () => {
    assert.deepEqual(order(baskets, { mode: 'cheapest' }), ['cheap', 'middle', 'near', 'partial-most', 'partial-near']);
  });

  test('closest: complete baskets by distance, then partial ones by distance', () => {
    assert.deepEqual(order(baskets, { mode: 'closest' }), ['near', 'middle', 'cheap', 'partial-near', 'partial-most']);
  });

  test('coverage: most ingredients first, cost breaking ties', () => {
    assert.deepEqual(order(baskets, { mode: 'coverage' }), ['cheap', 'middle', 'near', 'partial-most', 'partial-near']);
  });

  test('balanced: weighs cost against distance', () => {
    // "middle" is neither cheapest nor closest but is good at both:
    //   near    0.4 + 0.3 x 0.60 + 0.2 x 0.9 + 0.1 = 0.86
    //   middle  0.4 + 0.3 x 0.86 + 0.2 x 0.7 + 0.1 = 0.90
    //   cheap   0.4 + 0.3 x 1.00 + 0.2 x 0.1 + 0.1 = 0.82
    assert.deepEqual(order(baskets, { mode: 'balanced', radiusKm: 10 }), [
      'middle',
      'near',
      'cheap',
      'partial-most',
      'partial-near',
    ]);
  });

  test('balanced is the default mode', () => {
    assert.deepEqual(order(baskets, { radiusKm: 10 }), order(baskets, { mode: 'balanced', radiusKm: 10 }));
  });

  test('an unknown mode is an error', () => {
    assert.throws(() => rankBaskets(baskets, { mode: 'fanciest' }), /Unknown ranking mode "fanciest"/);
    assert.throws(() => rankBaskets(baskets, { mode: 'toString' }), RangeError);
  });
});

describe('rankBaskets: complete before partial', () => {
  test('a complete basket outranks a partial one that is cheaper and closer, in every mode but coverage ties', () => {
    const complete = candidate('complete', { prices: all(9, 9, 9, 9), distanceKm: 15 });
    const partial = candidate('partial', { prices: { a: 1, b: 1, c: 1 }, distanceKm: 0.1 });

    for (const mode of RANKING_MODES) {
      assert.deepEqual(order([partial, complete], { mode, radiusKm: 16 }), ['complete', 'partial'], mode);
    }
  });

  test('a partial basket is not "cheapest" for having less in it', () => {
    const one = candidate('one-item', { prices: { a: 1 }, distanceKm: 1 });
    const three = candidate('three-items', { prices: { a: 5, b: 5, c: 5 }, distanceKm: 1 });

    assert.deepEqual(order([one, three], { mode: 'cheapest' }), ['three-items', 'one-item']);
  });

  test('with no complete basket, partial ones are still returned and ranked', () => {
    const ranked = rankBaskets([partialNear, partialMost], { mode: 'cheapest' });

    assert.deepEqual(ranked.map((basket) => basket.key), ['partial-most', 'partial-near']);
    assert.ok(ranked.every((basket) => basket.complete === false));
  });
});

describe('rankBaskets: output', () => {
  test('adds a 1-based rank and keeps every field of the candidate', () => {
    const ranked = rankBaskets(baskets, { mode: 'cheapest' });

    assert.deepEqual(ranked.map((basket) => basket.rank), [1, 2, 3, 4, 5]);
    assert.equal(ranked[0].total, 12);
    assert.deepEqual(ranked[0].coverage, { covered: 4, required: 4 });
  });

  test('does not modify its input', () => {
    const input = [near, cheap];
    const before = structuredClone(input);

    rankBaskets(input, { mode: 'cheapest' });

    assert.deepEqual(input, before);
    assert.equal(input[0].key, 'near');
  });

  test('an empty list ranks to an empty list', () => {
    for (const mode of RANKING_MODES) assert.deepEqual(rankBaskets([], { mode }), []);
  });

  test('only balanced mode adds a score', () => {
    assert.equal('score' in rankBaskets(baskets, { mode: 'cheapest' })[0], false);
    assert.equal(typeof rankBaskets(baskets, { mode: 'balanced', radiusKm: 10 })[0].score, 'number');
  });
});

describe('rankBaskets: ties', () => {
  test('equal baskets are ordered by fresher data, then by key, the same way every time', () => {
    const b = candidate('b', { prices: all(1, 1, 1, 1), distanceKm: 2 });
    const a = candidate('a', { prices: all(1, 1, 1, 1), distanceKm: 2 });
    const stale = candidate('0-stale', { prices: all(1, 1, 1, 1), distanceKm: 2, freshness: 'stale' });

    for (const mode of ['cheapest', 'closest', 'coverage']) {
      assert.deepEqual(order([b, stale, a], { mode }), ['a', 'b', '0-stale'], mode);
      assert.deepEqual(order([stale, a, b], { mode }), ['a', 'b', '0-stale'], mode);
    }
  });

  test('cheapest breaks equal totals by distance', () => {
    const far = candidate('far', { prices: all(2, 2, 2, 2), distanceKm: 8 });
    const close = candidate('close', { prices: all(2, 2, 2, 2), distanceKm: 3 });

    assert.deepEqual(order([far, close], { mode: 'cheapest' }), ['close', 'far']);
  });
});

describe('rankBaskets: the balanced score', () => {
  const scored = (candidates, radiusKm = 10) =>
    Object.fromEntries(rankBaskets(candidates, { mode: 'balanced', radiusKm }).map((basket) => [basket.key, basket]));

  test('the weights sum to 1', () => {
    const sum = Object.values(BALANCED_WEIGHTS).reduce((total, weight) => total + weight, 0);
    assert.ok(Math.abs(sum - 1) < 1e-9);
  });

  test('a basket that is complete, cheapest, at the origin, and fresh scores 100', () => {
    const ideal = candidate('ideal', { prices: all(1, 1, 1, 1), distanceKm: 0 });

    assert.equal(scored([ideal]).ideal.score, 100);
    assert.deepEqual(scored([ideal]).ideal.scoreParts, { coverage: 1, cost: 1, distance: 1, freshness: 1 });
  });

  test('each part is reported between 0 and 1', () => {
    const result = scored(baskets);

    assert.deepEqual(result.near.scoreParts, { coverage: 1, cost: 0.6, distance: 0.9, freshness: 1 });
    assert.deepEqual(result.cheap.scoreParts, { coverage: 1, cost: 1, distance: 0.1, freshness: 1 });
    // 0.4 + 0.3 x 0.6 + 0.2 x 0.9 + 0.1 = 0.86
    assert.equal(result.near.score, 86);
  });

  test('cost compares like with like: a partial basket is judged on the items it has', () => {
    // "pantry" has only the cheap ingredient but charges double the best price for it.
    const full = candidate('full', { prices: { a: 1, b: 20, c: 20, d: 20 }, distanceKm: 5 });
    const pantry = candidate('pantry', { prices: { a: 2 }, distanceKm: 5 });
    const result = scored([full, pantry]);

    assert.equal(result.pantry.scoreParts.cost, 0.5);
    assert.equal(result.full.scoreParts.cost, 1);
  });

  test('distance falls from 1 at the origin to 0 at the edge of the search radius', () => {
    const at = (distanceKm) => scored([candidate('x', { prices: all(1, 1, 1, 1), distanceKm })], 10).x.scoreParts.distance;

    assert.equal(at(0), 1);
    assert.equal(at(5), 0.5);
    assert.equal(at(10), 0);
    assert.equal(at(12), 0); // never negative
  });

  test('without a radius, distance is scaled by the farthest candidate', () => {
    const result = Object.fromEntries(
      rankBaskets([candidate('a', { prices: all(1, 1, 1, 1), distanceKm: 2 }), candidate('b', { prices: all(1, 1, 1, 1), distanceKm: 8 })], {
        mode: 'balanced',
      }).map((basket) => [basket.key, basket]),
    );

    assert.equal(result.a.scoreParts.distance, 0.75);
    assert.equal(result.b.scoreParts.distance, 0);
  });

  test('stale prices lower the score', () => {
    const fresh = candidate('fresh', { prices: all(2, 2, 2, 2), distanceKm: 3 });
    const aging = candidate('aging', { prices: all(2, 2, 2, 2), distanceKm: 3, freshness: 'aging' });
    const unknown = candidate('unknown', { prices: all(2, 2, 2, 2), distanceKm: 3, freshness: 'unknown' });
    const stale = candidate('stale', { prices: all(2, 2, 2, 2), distanceKm: 3, freshness: 'stale' });

    assert.deepEqual(order([stale, unknown, aging, fresh], { mode: 'balanced', radiusKm: 10 }), [
      'fresh',
      'aging',
      'unknown',
      'stale',
    ]);
    assert.equal(scored([stale]).stale.scoreParts.freshness, 0.2);
  });

  test('a slightly cheaper store with stale prices can lose to a fresh one', () => {
    const fresh = candidate('fresh', { prices: all(5, 5, 5, 5), distanceKm: 3 });
    const stale = candidate('stale', { prices: all(4.8, 4.8, 4.8, 4.8), distanceKm: 3, freshness: 'stale' });

    assert.deepEqual(order([stale, fresh], { mode: 'balanced', radiusKm: 10 }), ['fresh', 'stale']);
    // Asked for the cheapest, the stale store still comes first: the label, not the order, carries the warning.
    assert.deepEqual(order([stale, fresh], { mode: 'cheapest' }), ['stale', 'fresh']);
  });

  test('a basket covering nothing scores only for being close', () => {
    const empty = candidate('empty', { prices: {}, distanceKm: 0 });
    const result = scored([empty]).empty;

    assert.deepEqual(result.scoreParts, { coverage: 0, cost: 0, distance: 1, freshness: 0 });
    assert.equal(result.score, 20);
  });
});
