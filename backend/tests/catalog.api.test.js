import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { startTestServer } from './helpers/testServer.js';

describe('catalog endpoints', () => {
  let server;
  const get = async (path) => {
    const res = await fetch(`${server.baseUrl}${path}`);
    return { status: res.status, body: await res.json() };
  };

  before(async () => {
    server = await startTestServer();
  });
  after(async () => {
    await server.close();
  });

  describe('GET /api/products', () => {
    test('lists every product in the success envelope', async () => {
      const { status, body } = await get('/api/products');

      assert.equal(status, 200);
      assert.equal(body.success, true);
      assert.equal(body.data.length, 20);
      for (const field of ['id', 'ingredientId', 'name', 'brand', 'packageQuantity', 'packageUnit']) {
        assert.ok(field in body.data[0], field);
      }
    });

    test('?ingredientId= returns the products linked to that ingredient', async () => {
      const { body } = await get('/api/products?ingredientId=ing-004');

      assert.deepEqual(body.data.map((product) => product.name), ['Garlic Bulb', 'Minced Garlic in Water']);
    });

    test('?q= matches whole-word beginnings, not fragments inside a word', async () => {
      // "oil" must not find "bOILed" or similar; "egg" must find "Large Eggs".
      const eggs = await get('/api/products?q=egg');
      assert.deepEqual(eggs.body.data.map((product) => product.id), ['prod-020']);

      const prefix = await get('/api/products?q=fett');
      assert.ok(prefix.body.data.length > 0);
      assert.ok(prefix.body.data.every((product) => /fettuccine/i.test(product.name)));
    });

    test('?q= searches names and brands, ignoring case', async () => {
      const byName = await get('/api/products?q=MILK');
      assert.deepEqual(byName.body.data.map((product) => product.id), ['prod-012', 'prod-013', 'prod-014']);

      const byBrand = await get('/api/products?q=demo%20italia');
      assert.ok(byBrand.body.data.length > 0);
      assert.ok(byBrand.body.data.every((product) => product.brand === 'Demo Italia'));
    });

    test('?category= filters by category, and filters combine', async () => {
      const dairy = await get('/api/products?category=dairy');
      assert.ok(dairy.body.data.length > 0);
      assert.ok(dairy.body.data.every((product) => product.category === 'dairy'));

      const combined = await get('/api/products?category=dairy&q=butter');
      assert.deepEqual(combined.body.data.map((product) => product.id), ['prod-016']);
    });

    test('filters that match nothing return an empty list, not an error', async () => {
      for (const path of ['/api/products?q=zzzz', '/api/products?ingredientId=nope', '/api/products?category=nope']) {
        const { status, body } = await get(path);
        assert.equal(status, 200, path);
        assert.deepEqual(body.data, [], path);
      }
    });

    test('unknown query parameters are ignored', async () => {
      const { status, body } = await get('/api/products?sort=price');
      assert.equal(status, 200);
      assert.equal(body.data.length, 20);
    });

    test('a repeated or oversized filter is a validation error', async () => {
      const repeated = await get('/api/products?q=a&q=b');
      assert.equal(repeated.status, 400);
      assert.equal(repeated.body.error.code, 'VALIDATION_ERROR');
      assert.deepEqual(repeated.body.error.details.issues, [{ path: 'query.q', message: 'Must be a string.' }]);

      const long = await get(`/api/products?q=${'a'.repeat(101)}`);
      assert.equal(long.status, 400);
      assert.equal(long.body.error.details.issues[0].path, 'query.q');
    });
  });

  describe('GET /api/products/:id', () => {
    test('returns one product', async () => {
      const { status, body } = await get('/api/products/prod-009');

      assert.equal(status, 200);
      assert.equal(body.data.name, 'Garlic Powder');
      assert.equal(body.data.ingredientId, 'ing-010');
    });

    test('an unknown id is a 404 in the error envelope', async () => {
      const { status, body } = await get('/api/products/no-such-product');

      assert.equal(status, 404);
      assert.equal(body.success, false);
      assert.equal(body.error.code, 'NOT_FOUND');
    });
  });

  describe('GET /api/ingredients', () => {
    test('lists every ingredient with its aliases', async () => {
      const { status, body } = await get('/api/ingredients');

      assert.equal(status, 200);
      assert.equal(body.data.length, 14);
      assert.ok(Array.isArray(body.data[0].aliases));
    });

    test('?q= searches names and aliases in normalized form', async () => {
      // Not "parmigiano reggiano", which merely contains the letters "egg".
      const plural = await get('/api/ingredients?q=Eggs');
      assert.deepEqual(plural.body.data.map((ingredient) => ingredient.name), ['egg']);

      const alias = await get('/api/ingredients?q=parmigiano');
      assert.deepEqual(alias.body.data.map((ingredient) => ingredient.name), ['parmesan']);

      const several = await get('/api/ingredients?q=milk');
      assert.deepEqual(several.body.data.map((ingredient) => ingredient.name), ['whole milk', 'reduced-fat milk']);
    });

    test('?category= filters by category', async () => {
      const { body } = await get('/api/ingredients?category=spices');
      assert.deepEqual(body.data.map((ingredient) => ingredient.name), ['garlic powder', 'salt', 'black pepper']);
    });
  });
});
