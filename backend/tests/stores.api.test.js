import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { startTestServer } from './helpers/testServer.js';

describe('store endpoints', () => {
  let server;
  const get = async (path) => {
    const res = await fetch(`${server.baseUrl}${path}`);
    return { status: res.status, body: await res.json() };
  };
  const issuePaths = (response) => response.body.error.details.issues.map((issue) => issue.path);

  before(async () => {
    server = await startTestServer();
  });
  after(async () => {
    await server.close();
  });

  describe('GET /api/stores', () => {
    test('lists every store', async () => {
      const { status, body } = await get('/api/stores');

      assert.equal(status, 200);
      assert.equal(body.success, true);
      assert.equal(body.data.length, 5);
      for (const field of ['id', 'name', 'retailer', 'address', 'latitude', 'longitude']) {
        assert.ok(field in body.data[0], field);
      }
    });
  });

  describe('GET /api/stores/nearby', () => {
    const here = 'latitude=39.9612&longitude=-82.9988';

    test('returns stores within the radius, nearest first, with distances', async () => {
      const { status, body } = await get(`/api/stores/nearby?${here}&radiusKm=7`);

      assert.equal(status, 200);
      assert.deepEqual(body.data.map((store) => [store.id, store.distanceKm, store.distanceMiles]), [
        ['store-001', 0.46, 0.29],
        ['store-003', 5.9, 3.67],
        ['store-002', 6.09, 3.78],
      ]);
    });

    test('accepts the radius in miles', async () => {
      const { body } = await get(`/api/stores/nearby?${here}&radiusMiles=4`);
      assert.deepEqual(body.data.map((store) => store.id), ['store-001', 'store-003', 'store-002']);
    });

    test('defaults to 10 miles, which leaves out the far store', async () => {
      const { body } = await get(`/api/stores/nearby?${here}`);
      assert.deepEqual(body.data.map((store) => store.id), ['store-001', 'store-003', 'store-002', 'store-004']);
    });

    test('nothing in range is an empty list, not an error', async () => {
      const { status, body } = await get('/api/stores/nearby?latitude=0&longitude=0&radiusKm=5');

      assert.equal(status, 200);
      assert.deepEqual(body.data, []);
    });

    test('"nearby" is not mistaken for a store id', async () => {
      const { status } = await get(`/api/stores/nearby?${here}`);
      assert.equal(status, 200);
    });

    test('requires a latitude and a longitude', async () => {
      const response = await get('/api/stores/nearby');

      assert.equal(response.status, 400);
      assert.equal(response.body.error.code, 'VALIDATION_ERROR');
      assert.deepEqual(issuePaths(response), ['query.latitude', 'query.longitude']);
    });

    test('rejects coordinates that are not numbers in range', async () => {
      assert.deepEqual(issuePaths(await get('/api/stores/nearby?latitude=abc&longitude=-83')), ['query.latitude']);
      assert.deepEqual(issuePaths(await get('/api/stores/nearby?latitude=90.5&longitude=-83')), ['query.latitude']);
      assert.deepEqual(issuePaths(await get('/api/stores/nearby?latitude=40&longitude=181')), ['query.longitude']);
      assert.deepEqual(issuePaths(await get('/api/stores/nearby?latitude=40&longitude=-83&latitude=41')), ['query.latitude']);
    });

    test('rejects a radius that is zero, negative, too large, or given twice', async () => {
      assert.deepEqual(issuePaths(await get(`/api/stores/nearby?${here}&radiusKm=0`)), ['query.radiusKm']);
      assert.deepEqual(issuePaths(await get(`/api/stores/nearby?${here}&radiusKm=-5`)), ['query.radiusKm']);
      assert.deepEqual(issuePaths(await get(`/api/stores/nearby?${here}&radiusMiles=101`)), ['query.radiusMiles']);
      assert.deepEqual(issuePaths(await get(`/api/stores/nearby?${here}&radiusKm=5&radiusMiles=3`)), ['query.radiusKm']);
    });

    test('accepts the largest allowed radius', async () => {
      const { status, body } = await get(`/api/stores/nearby?${here}&radiusMiles=100`);

      assert.equal(status, 200);
      assert.equal(body.data.length, 5);
    });
  });

  describe('GET /api/stores/:id/inventory', () => {
    test('returns the store and what it lists, each with its product', async () => {
      const { status, body } = await get('/api/stores/store-004/inventory');

      assert.equal(status, 200);
      assert.equal(body.data.store.name, 'Placeholder Pantry South');
      assert.equal(body.data.items.length, 9);

      const flour = body.data.items.find((item) => item.productId === 'prod-010');
      assert.equal(flour.product.name, 'All-Purpose Flour');
      assert.equal(flour.product.ingredientId, 'ing-005');
      assert.equal(flour.price, 1.89);
      assert.equal(flour.currency, 'USD');
      assert.equal(flour.available, true);
      assert.equal(flour.stockQuantity, null);
      assert.equal('storeId' in flour, false);
    });

    test('items are sorted by product name', async () => {
      const { body } = await get('/api/stores/store-001/inventory');
      const names = body.data.items.map((item) => item.product.name);

      assert.deepEqual(names, [...names].sort((a, b) => a.localeCompare(b)));
    });

    test('every item is labeled with the age of its observation and as mock data', async () => {
      const fresh = await get('/api/stores/store-001/inventory');
      assert.ok(fresh.body.data.items.every((item) => item.freshness === 'fresh' && item.ageHours === 2));

      const stale = await get('/api/stores/store-003/inventory');
      assert.ok(stale.body.data.items.every((item) => item.freshness === 'stale' && item.ageHours === 96));
      assert.ok(stale.body.data.items.every((item) => item.source === 'mock'));
    });

    test('out-of-stock records are included, marked unavailable', async () => {
      const { body } = await get('/api/stores/store-002/inventory');
      const bulb = body.data.items.find((item) => item.productId === 'prod-007');

      assert.equal(bulb.available, false);
      assert.equal(bulb.stockQuantity, 0);
    });

    test('an unknown store is a 404 in the error envelope', async () => {
      const { status, body } = await get('/api/stores/no-such-store/inventory');

      assert.equal(status, 404);
      assert.equal(body.success, false);
      assert.equal(body.error.code, 'NOT_FOUND');
    });
  });
});
