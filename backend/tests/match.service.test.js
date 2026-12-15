import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { createTestRepositories, createTestServices } from './helpers/services.js';

// A small world built for these tests: two ingredients, three products, and
// stores placed along a line north of the origin (0.01 degrees is ~1.1 km).
const now = new Date('2026-06-15T12:00:00.000Z');
const hoursAgo = (hours) => new Date(now.getTime() - hours * 3600 * 1000).toISOString();
const ORIGIN = { latitude: 0, longitude: 0 };

const ingredients = [
  { id: 'rice', name: 'rice', aliases: [], category: 'grains', conversions: {} },
  { id: 'beans', name: 'beans', aliases: ['black beans'], category: 'canned', conversions: {} },
];
const products = [
  { id: 'rice-1kg', ingredientId: 'rice', name: 'Rice 1 kg', brand: 'Test', packageQuantity: 1, packageUnit: 'kg' },
  { id: 'rice-500g', ingredientId: 'rice', name: 'Rice 500 g', brand: 'Test', packageQuantity: 500, packageUnit: 'g' },
  { id: 'beans-can', ingredientId: 'beans', name: 'Beans', brand: 'Test', packageQuantity: 425, packageUnit: 'g' },
];
const store = (id, kmNorth) => ({ id, name: id, retailer: 'Test', address: '', latitude: kmNorth * 0.009, longitude: 0 });
const record = (storeId, productId, price, overrides = {}) => ({
  storeId,
  productId,
  price,
  currency: 'USD',
  available: true,
  stockQuantity: null,
  observedAt: hoursAgo(1),
  source: 'mock',
  ...overrides,
});

/** Builds the services over the given stores and inventory, with a recipe for 800 g rice and 400 g beans. */
async function setup({ stores, inventory, freshness }) {
  const repositories = createTestRepositories({ ingredients, products, stores, inventory });
  const services = createTestServices(repositories, { now: () => now, freshness });
  const recipe = await services.recipeService.createRecipe({
    title: 'Rice and beans',
    text: '800 g rice\n400 g black beans',
    ingredients: null,
  });
  const match = (options = {}) =>
    services.matchService.matchRecipe(recipe.id, {
      ...ORIGIN,
      radiusKm: 20,
      sort: 'cheapest',
      includeOptional: false,
      limit: 20,
      ...options,
    });
  return { match, repositories, services };
}

describe('match service: missing inventory', () => {
  test('a store with no inventory at all is counted as in range but is not a result', async () => {
    const { match } = await setup({
      stores: [store('stocked', 1), store('empty', 2)],
      inventory: [record('stocked', 'rice-1kg', 3), record('stocked', 'beans-can', 1)],
    });
    const result = await match();

    assert.deepEqual(result.summary, { storesInRange: 2, storesWithMatches: 1, completeBaskets: 1 });
    assert.deepEqual(result.results.map((basket) => basket.store.id), ['stocked']);
  });

  test('a store stocking only unrelated products is not a result', async () => {
    const { match } = await setup({
      stores: [store('other', 1)],
      inventory: [record('other', 'some-other-product', 1)],
    });
    const result = await match();

    assert.deepEqual(result.summary, { storesInRange: 1, storesWithMatches: 0, completeBaskets: 0 });
    assert.deepEqual(result.results, []);
  });

  test('when no store has everything, the best partial baskets are returned', async () => {
    const { match } = await setup({
      stores: [store('rice-only', 1), store('beans-only', 2)],
      inventory: [record('rice-only', 'rice-1kg', 3), record('beans-only', 'beans-can', 1)],
    });
    const result = await match({ sort: 'closest' });

    assert.equal(result.summary.completeBaskets, 0);
    assert.deepEqual(result.results.map((basket) => [basket.store.id, basket.coverage.percent]), [
      ['rice-only', 50],
      ['beans-only', 50],
    ]);
    assert.deepEqual(result.results[0].missing.map((entry) => [entry.ingredient.name, entry.reason]), [
      ['beans', 'not_carried'],
    ]);
  });

  test('too few in stock pushes the choice to another product, or marks the ingredient missing', async () => {
    // 800 g of rice: one 1 kg bag, or two 500 g bags.
    const { match } = await setup({
      stores: [store('one-small-bag', 1), store('enough-small-bags', 2)],
      inventory: [
        record('one-small-bag', 'rice-500g', 1, { stockQuantity: 1 }),
        record('one-small-bag', 'beans-can', 1),
        record('enough-small-bags', 'rice-500g', 1, { stockQuantity: 2 }),
        record('enough-small-bags', 'beans-can', 1),
      ],
    });
    const byStore = Object.fromEntries((await match()).results.map((basket) => [basket.store.id, basket]));

    assert.deepEqual(byStore['one-small-bag'].missing.map((entry) => entry.reason), ['insufficient_stock']);
    assert.equal(byStore['one-small-bag'].complete, false);
    assert.equal(byStore['enough-small-bags'].complete, true);
    assert.equal(byStore['enough-small-bags'].items.find((item) => item.ingredient.id === 'rice').packages, 2);
  });

  test('a complete basket still outranks a cheaper partial one', async () => {
    const { match } = await setup({
      stores: [store('cheap-partial', 1), store('dear-complete', 5)],
      inventory: [
        record('cheap-partial', 'rice-1kg', 0.5),
        record('dear-complete', 'rice-1kg', 9),
        record('dear-complete', 'beans-can', 9),
      ],
    });

    for (const sort of ['balanced', 'cheapest', 'closest', 'coverage']) {
      const order = (await match({ sort })).results.map((basket) => basket.store.id);
      assert.deepEqual(order, ['dear-complete', 'cheap-partial'], sort);
    }
  });
});

describe('match service: stale inventory', () => {
  const stores = [store('fresh', 5), store('stale', 5.01), store('undated', 5.02)];
  const inventory = [
    record('fresh', 'rice-1kg', 3.1),
    record('fresh', 'beans-can', 1),
    record('stale', 'rice-1kg', 3, { observedAt: hoursAgo(200) }),
    record('stale', 'beans-can', 1, { observedAt: hoursAgo(200) }),
    record('undated', 'rice-1kg', 3.05, { observedAt: null }),
    record('undated', 'beans-can', 1, { observedAt: null }),
  ];

  test('stale and undated stores are still returned, each labeled', async () => {
    const { match } = await setup({ stores, inventory });
    const byStore = Object.fromEntries((await match()).results.map((basket) => [basket.store.id, basket]));

    assert.equal(byStore.fresh.freshness.status, 'fresh');
    assert.equal(byStore.stale.freshness.status, 'stale');
    assert.equal(byStore.undated.freshness.status, 'unknown');
    assert.ok(byStore.stale.complete && byStore.undated.complete);
    assert.equal(byStore.stale.items[0].ageHours, 200);
    assert.equal(byStore.undated.items[0].ageHours, null);
  });

  test('cheapest ranks purely on price; balanced puts fresher data first', async () => {
    const { match } = await setup({ stores, inventory });

    assert.deepEqual((await match({ sort: 'cheapest' })).results.map((basket) => basket.store.id), ['stale', 'undated', 'fresh']);
    assert.deepEqual((await match({ sort: 'balanced' })).results.map((basket) => basket.store.id), ['fresh', 'undated', 'stale']);
  });

  test('the thresholds come from configuration', async () => {
    const twoHours = [record('s', 'rice-1kg', 3, { observedAt: hoursAgo(2) }), record('s', 'beans-can', 1, { observedAt: hoursAgo(2) })];

    const relaxed = await setup({ stores: [store('s', 1)], inventory: twoHours });
    assert.equal((await relaxed.match()).results[0].freshness.status, 'fresh');

    const strict = await setup({ stores: [store('s', 1)], inventory: twoHours, freshness: { freshHours: 0.5, staleHours: 1 } });
    assert.equal((await strict.match()).results[0].freshness.status, 'stale');
  });

  test('the store inventory listing uses the same clock and thresholds', async () => {
    const { services } = await setup({ stores, inventory });
    const listing = await services.storeService.getInventory('stale');

    assert.ok(listing.items.every((item) => item.freshness === 'stale' && item.ageHours === 200));
  });
});

describe('match service: a changing catalog', () => {
  test('a product removed from the catalog after the recipe was saved is no longer offered', async () => {
    const stores = [store('s', 1)];
    const inventory = [record('s', 'rice-1kg', 3), record('s', 'beans-can', 1)];
    const before = await setup({ stores, inventory });
    assert.equal((await before.match()).results[0].complete, true);

    // The same recipe text against a catalog that has lost its only bean product.
    const repositories = createTestRepositories({
      ingredients,
      products: products.filter((product) => product.id !== 'beans-can'),
      stores,
      inventory,
    });
    const services = createTestServices(repositories, { now: () => now });
    const recipe = await services.recipeService.createRecipe({ title: null, text: '800 g rice\n400 g black beans', ingredients: null });
    const result = await services.matchService.matchRecipe(recipe.id, {
      ...ORIGIN, radiusKm: 20, sort: 'cheapest', includeOptional: false, limit: 20,
    });

    assert.equal(result.results[0].complete, false);
    assert.deepEqual(result.results[0].missing.map((entry) => [entry.ingredient.name, entry.reason]), [['beans', 'not_carried']]);
  });
});
