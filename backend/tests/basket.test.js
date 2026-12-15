import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { buildBasket } from '../src/services/basket.js';

const now = new Date('2026-06-15T12:00:00.000Z');
const hoursAgo = (hours) => new Date(now.getTime() - hours * 3600 * 1000).toISOString();
const freshness = { now, freshHours: 24, staleHours: 72 };

/** A product as product matching returns it: with the packages needed. */
function product(id, packages = 1, purchase = {}) {
  return {
    id,
    name: `Product ${id}`,
    brand: 'Test Brand',
    packageQuantity: 500,
    packageUnit: 'g',
    purchase: { packages, estimated: false, basis: 'calculated', required: { quantity: 400, unit: 'g' }, ...purchase },
  };
}

/** One ingredient the recipe needs, with the products that satisfy it. */
function need(id, products, { optional = false } = {}) {
  return {
    ingredient: { id, name: id, category: 'test', conversions: {} },
    lines: [{ raw: `1 ${id}`, name: id, quantity: 1, quantityMax: null, unit: null, preparation: null }],
    optional,
    products,
  };
}

/** One inventory record. */
function stock(productId, price, overrides = {}) {
  return {
    storeId: 'store',
    productId,
    price,
    currency: 'USD',
    available: true,
    stockQuantity: null,
    observedAt: hoursAgo(2),
    source: 'mock',
    ...overrides,
  };
}

const build = (needs, inventory) => buildBasket({ needs, inventory, freshness });

describe('buildBasket: choosing a product', () => {
  test('buys the product the store has, in the packages needed', () => {
    const basket = build([need('flour', [product('p1', 2)])], [stock('p1', 1.99)]);

    assert.equal(basket.items.length, 1);
    const [item] = basket.items;
    assert.deepEqual(item.ingredient, { id: 'flour', name: 'flour', category: 'test' });
    assert.equal(item.product.id, 'p1');
    assert.equal('purchase' in item.product, false);
    assert.equal(item.packages, 2);
    assert.equal(item.unitPrice, 1.99);
    assert.equal(item.lineTotal, 3.98);
    assert.equal(item.currency, 'USD');
    assert.equal(item.estimated, false);
    assert.deepEqual(item.required, { quantity: 400, unit: 'g' });
    assert.equal(item.source, 'mock');
    assert.deepEqual(item.lines.map((line) => line.raw), ['1 flour']);
  });

  test('picks the cheapest way to cover the line, not the cheapest package', () => {
    // Two small packs at 3.00 each cost more than one large pack at 5.00.
    const basket = build([need('cream', [product('small', 2), product('large', 1)])], [stock('small', 3), stock('large', 5)]);

    assert.equal(basket.items[0].product.id, 'large');
    assert.equal(basket.items[0].lineTotal, 5);
  });

  test('prefers a calculated package count over an estimated one, even if dearer', () => {
    const guess = product('guess', 1, { estimated: true, basis: 'units_not_convertible', required: null });
    const basket = build([need('rice', [guess, product('sure', 1)])], [stock('guess', 1), stock('sure', 4)]);

    assert.equal(basket.items[0].product.id, 'sure');
  });

  test('ties go to fewer packages, then to the product id', () => {
    const fewer = build([need('x', [product('two', 2), product('one', 1)])], [stock('two', 2), stock('one', 4)]);
    assert.equal(fewer.items[0].product.id, 'one');

    const same = build([need('x', [product('b'), product('a')])], [stock('b', 2), stock('a', 2)]);
    assert.equal(same.items[0].product.id, 'a');
  });

  test('ignores inventory for products the recipe does not need', () => {
    const basket = build([need('flour', [product('p1')])], [stock('p1', 2), stock('unrelated', 0.01)]);

    assert.equal(basket.items.length, 1);
    assert.equal(basket.total, 2);
  });

  test('uses the newest observation when a store has several for one product', () => {
    const basket = build(
      [need('flour', [product('p1')])],
      [stock('p1', 9.99, { observedAt: hoursAgo(50) }), stock('p1', 2.49, { observedAt: hoursAgo(1) })],
    );

    assert.equal(basket.items[0].unitPrice, 2.49);
  });
});

describe('buildBasket: missing inventory', () => {
  const missingReason = (inventory, packages = 1) => {
    const basket = build([need('flour', [product('p1', packages)])], inventory);
    assert.equal(basket.items.length, 0);
    return basket.missing[0].reason;
  };

  test('a product the store does not list is not carried', () => {
    assert.equal(missingReason([]), 'not_carried');
    assert.equal(missingReason([stock('something-else', 2)]), 'not_carried');
  });

  test('a listed product marked unavailable is out of stock', () => {
    assert.equal(missingReason([stock('p1', 2, { available: false, stockQuantity: 0 })]), 'out_of_stock');
  });

  test('unavailable means unavailable, even when no stock count is reported', () => {
    assert.equal(missingReason([stock('p1', 2, { available: false, stockQuantity: null })]), 'out_of_stock');
    assert.equal(missingReason([stock('p1', 2, { available: false, stockQuantity: 50 })]), 'out_of_stock');
  });

  test('a listed product with no usable price cannot be bought', () => {
    assert.equal(missingReason([stock('p1', null)]), 'out_of_stock');
    assert.equal(missingReason([stock('p1', 0)]), 'out_of_stock');
  });

  test('too few in stock for the packages needed is insufficient stock', () => {
    assert.equal(missingReason([stock('p1', 2, { stockQuantity: 2 })], 3), 'insufficient_stock');
  });

  test('exactly enough in stock is enough', () => {
    const basket = build([need('flour', [product('p1', 3)])], [stock('p1', 2, { stockQuantity: 3 })]);
    assert.equal(basket.items.length, 1);
    assert.equal(basket.items[0].stockQuantity, 3);
  });

  test('an unreported stock count is not treated as zero', () => {
    const basket = build([need('flour', [product('p1', 5)])], [stock('p1', 2, { stockQuantity: null })]);
    assert.equal(basket.items.length, 1);
    assert.equal(basket.items[0].stockQuantity, null);
  });

  test('falls back to another linked product when the first choice is unavailable', () => {
    // Garlic bulbs are out; the jar is on the shelf.
    const basket = build(
      [need('garlic', [product('bulb'), product('jar')])],
      [stock('bulb', 0.79, { available: false, stockQuantity: 0 }), stock('jar', 3.49)],
    );

    assert.equal(basket.items[0].product.id, 'jar');
    assert.deepEqual(basket.missing, []);
  });

  test('the missing entry names the ingredient and its recipe lines', () => {
    const basket = build([need('flour', [product('p1')])], []);

    assert.deepEqual(basket.missing, [
      {
        ingredient: { id: 'flour', name: 'flour', category: 'test' },
        lines: [{ raw: '1 flour', name: 'flour', quantity: 1, quantityMax: null, unit: null, preparation: null }],
        reason: 'not_carried',
      },
    ]);
  });

  test('an ingredient with no linked products at all is not carried', () => {
    const basket = build([need('saffron', [])], [stock('p1', 2)]);
    assert.equal(basket.missing[0].reason, 'not_carried');
  });
});

describe('buildBasket: coverage and totals', () => {
  const needs = [need('a', [product('pa', 2)]), need('b', [product('pb')]), need('c', [product('pc')])];

  test('a store with everything is complete', () => {
    const basket = build(needs, [stock('pa', 1.1), stock('pb', 2.2), stock('pc', 3.3)]);

    assert.deepEqual(basket.coverage, { covered: 3, required: 3, percent: 100 });
    assert.equal(basket.complete, true);
    assert.deepEqual(basket.missing, []);
    // 2 x 1.10 + 2.20 + 3.30, with no floating-point residue.
    assert.equal(basket.total, 7.7);
  });

  test('a store missing something is partial, and its total covers only what it has', () => {
    const basket = build(needs, [stock('pa', 1.1), stock('pc', 3.3)]);

    assert.deepEqual(basket.coverage, { covered: 2, required: 3, percent: 67 });
    assert.equal(basket.complete, false);
    assert.deepEqual(basket.missing.map((entry) => entry.ingredient.id), ['b']);
    assert.equal(basket.total, 5.5);
  });

  test('a store with nothing covers nothing', () => {
    const basket = build(needs, []);

    assert.deepEqual(basket.coverage, { covered: 0, required: 3, percent: 0 });
    assert.equal(basket.complete, false);
    assert.equal(basket.total, 0);
    assert.equal(basket.missing.length, 3);
  });

  test('totals do not accumulate floating-point error', () => {
    const many = Array.from({ length: 10 }, (_, index) => need(`i${index}`, [product(`p${index}`)]));
    const basket = build(many, many.map((_, index) => stock(`p${index}`, 0.1)));

    assert.equal(basket.total, 1);
  });

  test('the total is flagged when any package count is an estimate', () => {
    const guess = product('pb', 1, { estimated: true, basis: 'quantity_unspecified', required: null });
    const basket = build([need('a', [product('pa')]), need('b', [guess])], [stock('pa', 1), stock('pb', 1)]);

    assert.equal(basket.totalIsEstimate, true);
    assert.equal(basket.items.find((item) => item.ingredient.id === 'b').basis, 'quantity_unspecified');
    assert.equal(build([need('a', [product('pa')])], [stock('pa', 1)]).totalIsEstimate, false);
  });
});

describe('buildBasket: optional ingredients', () => {
  const needs = [need('pasta', [product('pp')]), need('parsley', [product('ph')], { optional: true })];

  test('an optional ingredient the store has is listed apart and left out of the total', () => {
    const basket = build(needs, [stock('pp', 2), stock('ph', 1.5)]);

    assert.deepEqual(basket.items.map((item) => item.ingredient.id), ['pasta']);
    assert.deepEqual(basket.optionalItems.map((item) => item.ingredient.id), ['parsley']);
    assert.equal(basket.optionalItems[0].optional, true);
    assert.equal(basket.total, 2);
    assert.equal(basket.optionalTotal, 1.5);
  });

  test('a missing optional ingredient does not make the basket partial', () => {
    const basket = build(needs, [stock('pp', 2)]);

    assert.equal(basket.complete, true);
    assert.deepEqual(basket.coverage, { covered: 1, required: 1, percent: 100 });
    assert.deepEqual(basket.missing, []);
    assert.deepEqual(basket.optionalItems, []);
  });

  test('having only the optional ingredient covers nothing', () => {
    const basket = build(needs, [stock('ph', 1.5)]);

    assert.equal(basket.complete, false);
    assert.equal(basket.coverage.covered, 0);
  });

  test('a recipe with only optional ingredients has no complete basket', () => {
    const basket = build([need('parsley', [product('ph')], { optional: true })], [stock('ph', 1.5)]);

    assert.equal(basket.complete, false);
    assert.deepEqual(basket.coverage, { covered: 0, required: 0, percent: 0 });
  });
});

describe('buildBasket: stale and undated inventory', () => {
  const needs = [need('a', [product('pa')]), need('b', [product('pb')]), need('c', [product('pc')])];

  test('each item carries the age of its observation', () => {
    const basket = build(needs, [
      stock('pa', 1, { observedAt: hoursAgo(2) }),
      stock('pb', 1, { observedAt: hoursAgo(40) }),
      stock('pc', 1, { observedAt: hoursAgo(96) }),
    ]);
    const byId = Object.fromEntries(basket.items.map((item) => [item.ingredient.id, item]));

    assert.deepEqual([byId.a.freshness, byId.a.ageHours], ['fresh', 2]);
    assert.deepEqual([byId.b.freshness, byId.b.ageHours], ['aging', 40]);
    assert.deepEqual([byId.c.freshness, byId.c.ageHours], ['stale', 96]);
  });

  test('stale observations still count toward coverage and cost', () => {
    const basket = build(needs, needs.map((entry) => stock(entry.products[0].id, 2, { observedAt: hoursAgo(96) })));

    assert.equal(basket.complete, true);
    assert.equal(basket.total, 6);
    assert.equal(basket.freshness.status, 'stale');
  });

  test('the basket is labeled by its least trustworthy item, with a count of each', () => {
    const basket = build(needs, [
      stock('pa', 1, { observedAt: hoursAgo(2) }),
      stock('pb', 1, { observedAt: hoursAgo(3) }),
      stock('pc', 1, { observedAt: hoursAgo(96) }),
    ]);

    assert.equal(basket.freshness.status, 'stale');
    assert.deepEqual(basket.freshness.counts, { fresh: 2, aging: 0, stale: 1, unknown: 0 });
    assert.equal(basket.freshness.oldestObservedAt, hoursAgo(96));
  });

  test('an observation with no timestamp is unknown, not fresh', () => {
    const basket = build([need('a', [product('pa')])], [stock('pa', 1, { observedAt: null })]);

    assert.equal(basket.items[0].freshness, 'unknown');
    assert.equal(basket.items[0].ageHours, null);
    assert.equal(basket.items[0].observedAt, null);
    assert.equal(basket.freshness.status, 'unknown');
    assert.equal(basket.freshness.oldestObservedAt, null);
  });

  test('freshness describes what is bought, not what is missing or optional', () => {
    const mixed = [need('a', [product('pa')]), need('garnish', [product('pg')], { optional: true })];
    const basket = build(mixed, [stock('pa', 1, { observedAt: hoursAgo(1) }), stock('pg', 1, { observedAt: hoursAgo(200) })]);

    assert.equal(basket.freshness.status, 'fresh');
    assert.deepEqual(basket.freshness.counts, { fresh: 1, aging: 0, stale: 0, unknown: 0 });
  });

  test('an empty basket has unknown freshness', () => {
    assert.equal(build(needs, []).freshness.status, 'unknown');
  });
});
