import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../../src/app.js';
import { loadConfig } from '../../src/config.js';
import { createDb } from '../../src/repositories/mysql/db.js';
import { createMysqlRepositories } from '../../src/repositories/mysql/index.js';
import { createRepositories } from '../../src/repositories/index.js';
import { seedMockData } from '../../scripts/seedMockData.js';
import { MOCK_CENTER } from '../../mocks/stores.js';
import { resetSchema, testSettings } from './helpers.js';

// The same recipe is run through the API twice: once over the mock data, once
// over a database seeded with that same data. Whatever the stores cost and
// carry must come out the same.

const ALFREDO = `Chicken Alfredo

Ingredients:
- 1 lb fettuccine
- 2 boneless skinless chicken breasts
- 2 cups heavy cream
- 2-3 cloves garlic, minced
- 1 1/2 cups grated Parmesan
- 2 tbsp butter
- 1 stick butter
- 1 cup milk
- Salt and freshly ground black pepper, to taste
- 2 eggs (optional)`;

async function startServer(repositories) {
  const config = loadConfig({ NODE_ENV: 'test', PORT: '0' });
  const server = createApp({ config, repositories }).listen(0, '127.0.0.1');
  await new Promise((resolve, reject) => {
    server.once('listening', resolve);
    server.once('error', reject);
  });

  const call = async (method, path, body) => {
    const res = await fetch(`http://127.0.0.1:${server.address().port}${path}`, {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    return { status: res.status, body: await res.json() };
  };
  return { call, close: () => new Promise((resolve) => server.close(resolve)) };
}

/** What a shopper would see for each store, without ids or anything else that differs by data source. */
const baskets = (match) =>
  match.results.map((result) => ({
    rank: result.rank,
    retailer: result.store.retailer,
    distanceMiles: result.distanceMiles,
    complete: result.complete,
    coverage: result.coverage,
    total: result.total,
    optionalTotal: result.optionalTotal,
    totalIsEstimate: result.totalIsEstimate,
    freshness: result.freshness.status,
    items: result.items.map((item) => [item.ingredient.name, item.product.name, item.product.brand, item.packages, item.basis, item.lineTotal, item.freshness]),
    optionalItems: result.optionalItems.map((item) => [item.ingredient.name, item.product.name, item.packages, item.lineTotal]),
    missing: result.missing.map((item) => [item.ingredient.name, item.reason]),
  }));

describe('the API over MySQL', { skip: testSettings.skip }, () => {
  let db;
  let repositories;
  let mysql;
  let mock;
  const recipeIds = {};

  before(async () => {
    db = createDb(testSettings.database);
    await resetSchema(db);
    await seedMockData(db);

    repositories = createMysqlRepositories(testSettings.database);
    mysql = await startServer(repositories);
    mock = await startServer(createRepositories());

    for (const [name, server] of Object.entries({ mysql, mock })) {
      const created = await server.call('POST', '/api/recipes', { text: ALFREDO });
      assert.equal(created.status, 201);
      recipeIds[name] = created.body.data.id;
    }
  });

  after(async () => {
    await mysql?.close();
    await mock?.close();
    await repositories?.close();
    await db?.close();
  });

  test('health reports the mysql data source and no demo location', async () => {
    const { body } = await mysql.call('GET', '/api/health');
    assert.equal(body.data.dataSource, 'mysql');
    assert.equal(body.data.demoLocation, null);
  });

  test('a recipe is read with the same matches as over mock data', async () => {
    const fromMysql = (await mysql.call('GET', `/api/recipes/${recipeIds.mysql}`)).body.data;
    const fromMock = (await mock.call('GET', `/api/recipes/${recipeIds.mock}`)).body.data;

    const view = (recipe) =>
      recipe.ingredients.map((line) => [
        line.ingredient?.name ?? null,
        line.matchStatus,
        line.optional,
        line.unit,
        line.products.map((product) => [product.name, product.purchase.packages]),
        line.suggestions.map((suggestion) => suggestion.name),
      ]);

    assert.equal(fromMysql.title, 'Chicken Alfredo');
    assert.deepEqual(fromMysql.summary, fromMock.summary);
    assert.deepEqual(view(fromMysql), view(fromMock));
    // "milk" has no row to live in, but is still reported, with its suggestions.
    const milk = fromMysql.ingredients.find((line) => line.name === 'milk');
    assert.equal(milk.matchStatus, 'unmatched');
    assert.equal(milk.raw, '- 1 cup milk');
  });

  for (const sort of ['balanced', 'cheapest', 'closest', 'coverage']) {
    for (const includeOptional of [false, true]) {
      test(`matching gives the same baskets (${sort}${includeOptional ? ', optional required' : ''})`, async () => {
        const options = { ...MOCK_CENTER, sort, includeOptional };
        const fromMysql = await mysql.call('POST', `/api/recipes/${recipeIds.mysql}/match`, options);
        const fromMock = await mock.call('POST', `/api/recipes/${recipeIds.mock}/match`, options);

        assert.equal(fromMysql.status, 200);
        assert.deepEqual(fromMysql.body.data.summary, fromMock.body.data.summary);
        assert.deepEqual(baskets(fromMysql.body.data), baskets(fromMock.body.data));
        assert.deepEqual(
          fromMysql.body.data.recipe.unmatched.map((line) => line.name),
          fromMock.body.data.recipe.unmatched.map((line) => line.name),
        );
      });
    }
  }

  test('nearby stores and a store\'s inventory come from the database', async () => {
    const here = `latitude=${MOCK_CENTER.latitude}&longitude=${MOCK_CENTER.longitude}`;
    const nearby = await mysql.call('GET', `/api/stores/nearby?${here}`);
    const fromMock = await mock.call('GET', `/api/stores/nearby?${here}`);

    assert.equal(nearby.status, 200);
    assert.equal(nearby.body.data.length, 4);
    assert.deepEqual(
      nearby.body.data.map((item) => item.distanceKm),
      fromMock.body.data.map((item) => item.distanceKm),
    );

    const [store] = (await mysql.call('GET', '/api/stores')).body.data;
    const [mockStore] = (await mock.call('GET', '/api/stores')).body.data;
    const inventory = await mysql.call('GET', `/api/stores/${store.id}/inventory`);
    const mockInventory = await mock.call('GET', `/api/stores/${mockStore.id}/inventory`);

    assert.equal(inventory.status, 200);
    assert.equal(JSON.stringify(inventory.body.data).length > 100, true);
    assert.equal((await mysql.call('GET', '/api/stores/not-an-id/inventory')).status, 404);
    assert.equal(mockInventory.status, 200);
  });

  test('the catalog endpoints answer from the database', async () => {
    const ingredients = await mysql.call('GET', '/api/ingredients?q=milk');
    assert.deepEqual(ingredients.body.data.map((ingredient) => ingredient.name).sort(), ['reduced-fat milk', 'whole milk']);

    const products = await mysql.call('GET', `/api/products?ingredientId=${ingredients.body.data[0].id}`);
    assert.ok(products.body.data.length > 0);
    assert.equal((await mysql.call('GET', '/api/products/not-an-id')).status, 404);
  });

  test('editing a recipe: choosing a suggestion stores the line', async () => {
    const before = (await mysql.call('GET', `/api/recipes/${recipeIds.mysql}`)).body.data;
    const milk = before.ingredients.find((line) => line.name === 'milk');
    const wholeMilk = milk.suggestions.find((suggestion) => suggestion.name === 'whole milk');

    // What the app sends: every line, the chosen ingredient named by id.
    const lines = before.ingredients.map((line) => ({
      raw: line.raw,
      quantity: line.quantity,
      quantityMax: line.quantityMax,
      unit: line.unit,
      name: line.name,
      preparation: line.preparation,
      optional: line.optional,
      ingredientId: line === milk ? wholeMilk.id : line.matchMethod === 'selected' ? line.ingredient.id : null,
    }));
    const saved = await mysql.call('PUT', `/api/recipes/${recipeIds.mysql}`, { ingredients: lines });

    assert.equal(saved.status, 200);
    assert.equal(saved.body.data.summary.unmatchedCount, 0);
    assert.equal(saved.body.data.summary.ingredientCount, before.summary.ingredientCount);
    assert.deepEqual(
      saved.body.data.ingredients.map((line) => line.ingredient.name),
      before.ingredients.map((line) => (line === milk ? 'whole milk' : line.ingredient.name)),
    );

    const [{ count }] = await db.query('SELECT COUNT(*) AS count FROM RecipeIngredients WHERE recipe_id = ?', [recipeIds.mysql]);
    assert.equal(count, before.summary.ingredientCount);
  });

  test('a recipe outlives the server: a new server reads it from the tables', async () => {
    const restartedRepositories = createMysqlRepositories(testSettings.database);
    const restarted = await startServer(restartedRepositories);

    const list = await restarted.call('GET', '/api/recipes');
    const recipe = await restarted.call('GET', `/api/recipes/${recipeIds.mysql}`);
    const match = await restarted.call('POST', `/api/recipes/${recipeIds.mysql}/match`, MOCK_CENTER);
    await restarted.close();
    await restartedRepositories.close();

    assert.ok(list.body.data.some((item) => item.id === recipeIds.mysql && item.title === 'Chicken Alfredo'));
    assert.equal(recipe.status, 200);
    assert.equal(recipe.body.data.summary.unmatchedCount, 0);
    assert.equal(match.status, 200);
    assert.equal(match.body.data.summary.storesInRange, 4);
  });

  test('unknown recipe ids are a 404, whatever they look like', async () => {
    for (const id of ['999999', 'abc', '12abc', 'c0ffee00-0000-4000-8000-000000000000']) {
      assert.equal((await mysql.call('GET', `/api/recipes/${id}`)).status, 404, `id "${id}"`);
    }
  });

  test('a database that stops answering is reported as 503, not as a crash', async () => {
    const unreachable = createMysqlRepositories({ ...testSettings.database, port: 1 });
    const server = await startServer(unreachable);
    const response = await server.call('GET', '/api/recipes');
    await server.close();
    await unreachable.close();

    assert.equal(response.status, 503);
    assert.equal(response.body.error.code, 'DATABASE_UNAVAILABLE');
  });
});
