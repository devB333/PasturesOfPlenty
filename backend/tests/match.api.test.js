import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { startTestServer } from './helpers/testServer.js';
import { MOCK_CENTER } from '../mocks/stores.js';

// Eight required ingredients (butter appears twice), one the catalog cannot
// identify ("milk"), and one optional (eggs).
const ALFREDO = `Chicken Alfredo

Ingredients:
- 1 lb fettuccine
- 2 boneless skinless chicken breasts
- 2 cups heavy cream
- 3 cloves garlic, minced
- 1 1/2 cups grated Parmesan
- 2 tbsp butter
- 1 stick butter
- 1 cup milk
- Salt and freshly ground black pepper, to taste
- 2 eggs (optional)`;

describe('POST /api/recipes/:id/match', () => {
  let server;
  let recipeId;

  const post = async (path, body) => {
    const res = await fetch(`${server.baseUrl}${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    return { status: res.status, body: await res.json() };
  };
  const match = (options = {}, id = recipeId) => post(`/api/recipes/${id}/match`, { ...MOCK_CENTER, ...options });
  const results = async (options) => (await match(options)).body.data.results;
  const storeIds = async (options) => (await results(options)).map((basket) => basket.store.id);
  const issuePaths = (response) => response.body.error.details.issues.map((issue) => issue.path);

  before(async () => {
    server = await startTestServer();
    recipeId = (await post('/api/recipes', { text: ALFREDO })).body.data.id;
  });
  after(async () => {
    await server.close();
  });

  describe('the response', () => {
    let data;
    before(async () => {
      const response = await match();
      assert.equal(response.status, 200);
      assert.equal(response.body.success, true);
      data = response.body.data;
    });

    test('describes the recipe, counting each ingredient once', () => {
      assert.equal(data.recipe.id, recipeId);
      assert.equal(data.recipe.title, 'Chicken Alfredo');
      assert.equal(data.recipe.ingredientCount, 11); // lines, after "salt and pepper" was split
      assert.equal(data.recipe.requiredCount, 8); // butter's two lines are one ingredient
      assert.equal(data.recipe.optionalCount, 1);
    });

    test('lists what the catalog could not identify, outside every basket', () => {
      assert.deepEqual(data.recipe.unmatched, [
        {
          raw: '- 1 cup milk',
          name: 'milk',
          optional: false,
          matchStatus: 'unmatched',
          suggestions: [
            { id: 'ing-011', name: 'reduced-fat milk' },
            { id: 'ing-006', name: 'whole milk' },
          ],
        },
      ]);
      for (const basket of data.results) {
        const named = [...basket.items, ...basket.missing].map((entry) => entry.ingredient.name);
        assert.ok(!named.includes('milk'));
      }
    });

    test('echoes the search with its defaults', () => {
      assert.deepEqual(data.search, {
        latitude: MOCK_CENTER.latitude,
        longitude: MOCK_CENTER.longitude,
        radiusKm: 16.09,
        radiusMiles: 10,
        sort: 'balanced',
        includeOptional: false,
      });
    });

    test('summarizes the stores considered', () => {
      assert.deepEqual(data.summary, { storesInRange: 4, storesWithMatches: 4, completeBaskets: 2 });
    });

    test('each result carries its store, distance, coverage, and cost', () => {
      const first = data.results[0];

      assert.equal(first.rank, 1);
      assert.equal(first.store.id, 'store-001');
      assert.equal(first.store.name, 'Mock Mart Downtown');
      assert.equal(first.distanceKm, 0.46);
      assert.equal(first.distanceMiles, 0.29);
      assert.deepEqual(first.coverage, { covered: 8, required: 8, percent: 100 });
      assert.equal(first.complete, true);
      assert.equal(first.total, 31.42);
      assert.equal(first.currency, 'USD');
      assert.equal('key' in first, false);
    });
  });

  describe('baskets', () => {
    let byStore;
    const item = (storeId, ingredient) => byStore[storeId].items.find((entry) => entry.ingredient.name === ingredient);

    before(async () => {
      byStore = Object.fromEntries((await results()).map((basket) => [basket.store.id, basket]));
    });

    test('totals are the sum of the cheapest way to cover each ingredient', () => {
      // store-001: fettuccine 2.29, chicken 6.49, cream 5.49, garlic 0.89,
      // parmesan 4.99, butter 5.29, salt 1.49, pepper 4.49.
      assert.equal(byStore['store-001'].total, 31.42);
      assert.equal(byStore['store-003'].total, 28.82);
      assert.equal(byStore['store-002'].total, 25.63);
      assert.equal(byStore['store-004'].total, 11.56);
    });

    test('picks one large carton over two small ones when that is cheaper', () => {
      // 2 cups of cream: two 237 ml cartons at 3.29, or one 473 ml at 5.49.
      const cream = item('store-001', 'heavy cream');

      assert.equal(cream.product.id, 'prod-006');
      assert.equal(cream.packages, 1);
      assert.equal(cream.lineTotal, 5.49);
    });

    test('an ingredient used on two lines is bought once, in the combined amount', () => {
      const butter = item('store-001', 'butter');

      assert.deepEqual(butter.lines.map((line) => line.raw), ['- 2 tbsp butter', '- 1 stick butter']);
      assert.equal(butter.packages, 1);
      assert.deepEqual(butter.required, { quantity: 141.4, unit: 'g' });
      assert.equal(butter.lineTotal, 5.29);
    });

    test('an out-of-stock product is passed over for another linked to the same ingredient', () => {
      // store-002 lists garlic bulbs as out of stock but has jarred garlic.
      const garlic = item('store-002', 'garlic');

      assert.equal(garlic.product.name, 'Minced Garlic in Water');
      assert.equal(garlic.lineTotal, 3.49);
      assert.equal(item('store-001', 'garlic').product.name, 'Garlic Bulb');
    });

    test('garlic powder is never bought for garlic, even where it is the only garlic product in stock', async () => {
      for (const basket of Object.values(byStore)) {
        assert.ok(basket.items.every((entry) => entry.product.name !== 'Garlic Powder'), basket.store.id);
      }
    });

    test('a partial basket lists what is missing and why', () => {
      assert.equal(byStore['store-002'].complete, false);
      assert.deepEqual(byStore['store-002'].coverage, { covered: 7, required: 8, percent: 88 });
      assert.deepEqual(
        byStore['store-002'].missing.map((entry) => [entry.ingredient.name, entry.reason]),
        [['heavy cream', 'not_carried']],
      );
      assert.deepEqual(byStore['store-004'].coverage, { covered: 4, required: 8, percent: 50 });
      assert.deepEqual(
        byStore['store-004'].missing.map((entry) => entry.ingredient.name),
        ['chicken breast', 'heavy cream', 'parmesan', 'butter'],
      );
    });

    test('"to taste" ingredients are one package each and mark the total as an estimate', () => {
      const salt = item('store-001', 'salt');

      assert.equal(salt.packages, 1);
      assert.equal(salt.estimated, true);
      assert.equal(salt.basis, 'quantity_unspecified');
      assert.equal(byStore['store-001'].totalIsEstimate, true);
    });

    test('optional ingredients are listed apart and not charged to the total', () => {
      const basket = byStore['store-001'];

      assert.deepEqual(basket.optionalItems.map((entry) => entry.ingredient.name), ['egg']);
      assert.equal(basket.optionalTotal, 3.99);
      assert.ok(basket.items.every((entry) => entry.ingredient.name !== 'egg'));
      // store-003 has no eggs: it is still complete.
      assert.deepEqual(byStore['store-003'].optionalItems, []);
      assert.equal(byStore['store-003'].complete, true);
    });

    test('every price is labeled with its age and its mock origin', () => {
      assert.equal(byStore['store-001'].freshness.status, 'fresh');
      assert.deepEqual(byStore['store-001'].freshness.counts, { fresh: 8, aging: 0, stale: 0, unknown: 0 });
      assert.equal(byStore['store-003'].freshness.status, 'stale');
      assert.deepEqual(byStore['store-003'].freshness.counts, { fresh: 0, aging: 0, stale: 8, unknown: 0 });

      for (const basket of Object.values(byStore)) {
        for (const entry of basket.items) {
          assert.equal(entry.source, 'mock');
          assert.equal(entry.freshness, basket.store.id === 'store-003' ? 'stale' : 'fresh');
        }
      }
    });
  });

  describe('ranking modes', () => {
    test('balanced (the default): the close, fresh store beats the cheaper, stale one', async () => {
      assert.deepEqual(await storeIds(), ['store-001', 'store-003', 'store-002', 'store-004']);
      assert.deepEqual(await storeIds({ sort: 'balanced' }), await storeIds());

      const [first, second] = await results({ sort: 'balanced' });
      assert.ok(first.score > second.score);
      assert.deepEqual(Object.keys(first.scoreParts), ['coverage', 'cost', 'distance', 'freshness']);
      assert.equal(second.scoreParts.freshness, 0.2);
    });

    test('cheapest: the cheapest complete basket first, stale or not', async () => {
      assert.deepEqual(await storeIds({ sort: 'cheapest' }), ['store-003', 'store-001', 'store-002', 'store-004']);
    });

    test('closest: complete baskets by distance', async () => {
      assert.deepEqual(await storeIds({ sort: 'closest' }), ['store-001', 'store-003', 'store-002', 'store-004']);
    });

    test('coverage: most ingredients, cost breaking ties', async () => {
      assert.deepEqual(await storeIds({ sort: 'coverage' }), ['store-003', 'store-001', 'store-002', 'store-004']);
    });

    test('complete baskets come before partial ones in every mode', async () => {
      for (const sort of ['balanced', 'cheapest', 'closest', 'coverage']) {
        const flags = (await results({ sort })).map((basket) => basket.complete);
        assert.deepEqual(flags, [true, true, false, false], sort);
      }
    });

    test('ranks are numbered from 1', async () => {
      assert.deepEqual((await results({ sort: 'cheapest' })).map((basket) => basket.rank), [1, 2, 3, 4]);
    });
  });

  describe('search options', () => {
    test('a wider radius brings in the far, cheapest store', async () => {
      const response = await match({ radiusMiles: 30, sort: 'cheapest' });

      assert.deepEqual(response.body.data.results.map((basket) => basket.store.id), [
        'store-005',
        'store-003',
        'store-001',
        'store-002',
        'store-004',
      ]);
      assert.equal(response.body.data.results[0].total, 24.72);
      assert.equal(response.body.data.summary.storesInRange, 5);
      assert.equal(response.body.data.search.radiusMiles, 30);
    });

    test('a small radius leaves only the nearest store', async () => {
      assert.deepEqual(await storeIds({ radiusKm: 1 }), ['store-001']);
    });

    test('when no store in range has everything, partial baskets are returned', async () => {
      // From the south store, within 5 km there is only that pantry store.
      const response = await match({ latitude: 39.89, longitude: -82.995, radiusKm: 5 });
      const { summary, results: found } = response.body.data;

      assert.equal(response.status, 200);
      assert.deepEqual(summary, { storesInRange: 1, storesWithMatches: 1, completeBaskets: 0 });
      assert.deepEqual(found.map((basket) => [basket.store.id, basket.complete]), [['store-004', false]]);
    });

    test('no stores in range is an empty result, not an error', async () => {
      const response = await match({ latitude: 0, longitude: 0 });

      assert.equal(response.status, 200);
      assert.deepEqual(response.body.data.results, []);
      assert.deepEqual(response.body.data.summary, { storesInRange: 0, storesWithMatches: 0, completeBaskets: 0 });
    });

    test('includeOptional makes optional ingredients required', async () => {
      const response = await match({ includeOptional: true, sort: 'cheapest' });
      const { recipe, results: found } = response.body.data;
      const byStore = Object.fromEntries(found.map((basket) => [basket.store.id, basket]));

      assert.equal(recipe.requiredCount, 9);
      assert.equal(recipe.optionalCount, 0);
      // store-003 has no eggs, so it is no longer complete.
      assert.equal(byStore['store-003'].complete, false);
      assert.deepEqual(byStore['store-003'].missing.map((entry) => entry.ingredient.name), ['egg']);
      assert.equal(byStore['store-001'].total, 35.41);
      assert.deepEqual(byStore['store-001'].optionalItems, []);
      assert.equal(found[0].store.id, 'store-001');
    });

    test('limit caps the number of results but not the summary', async () => {
      const response = await match({ limit: 2 });

      assert.equal(response.body.data.results.length, 2);
      assert.equal(response.body.data.summary.storesWithMatches, 4);
    });
  });

  describe('errors', () => {
    test('an unknown recipe is a 404', async () => {
      const response = await match({}, 'no-such-recipe');

      assert.equal(response.status, 404);
      assert.equal(response.body.error.code, 'NOT_FOUND');
    });

    test('a recipe with nothing the catalog recognizes is a 422', async () => {
      const created = await post('/api/recipes', { text: '2 cups unobtainium\n1 mystery fruit' });
      const response = await match({}, created.body.data.id);

      assert.equal(response.status, 422);
      assert.equal(response.body.error.code, 'NO_MATCHABLE_INGREDIENTS');
      assert.deepEqual(response.body.error.details.unmatched.map((line) => line.name), ['unobtainium', 'mystery fruit']);
    });

    test('a recipe whose only recognized ingredient is optional is a 422, unless optional items are included', async () => {
      const created = await post('/api/recipes', { text: '2 eggs (optional)' });

      assert.equal((await match({}, created.body.data.id)).status, 422);
      assert.equal((await match({ includeOptional: true }, created.body.data.id)).status, 200);
    });

    test('latitude and longitude are required', async () => {
      const response = await post(`/api/recipes/${recipeId}/match`, {});

      assert.equal(response.status, 400);
      assert.equal(response.body.error.code, 'VALIDATION_ERROR');
      assert.deepEqual(issuePaths(response), ['body.latitude', 'body.longitude']);
    });

    test('reports every invalid field at once', async () => {
      const response = await post(`/api/recipes/${recipeId}/match`, {
        latitude: '39.96',
        longitude: 500,
        radiusKm: 0,
        sort: 'fanciest',
        includeOptional: 'yes',
        limit: 2.5,
      });

      assert.deepEqual(issuePaths(response), [
        'body.latitude',
        'body.longitude',
        'body.radiusKm',
        'body.sort',
        'body.includeOptional',
        'body.limit',
      ]);
    });

    test('rejects both radius units together, an oversized radius, and an out-of-range limit', async () => {
      assert.deepEqual(issuePaths(await match({ radiusKm: 5, radiusMiles: 3 })), ['body.radiusKm']);
      assert.deepEqual(issuePaths(await match({ radiusMiles: 100.5 })), ['body.radiusMiles']);
      assert.deepEqual(issuePaths(await match({ limit: 0 })), ['body.limit']);
      assert.deepEqual(issuePaths(await match({ limit: 51 })), ['body.limit']);
    });

    test('a body that is not a JSON object is rejected', async () => {
      const response = await post(`/api/recipes/${recipeId}/match`, [1, 2]);
      assert.equal(response.status, 400);
    });
  });
});
