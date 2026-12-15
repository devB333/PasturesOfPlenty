import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { createGeoSearchService } from '../src/services/geoSearch.service.js';
import { createTestRepositories } from './helpers/services.js';
import { haversineKm } from '../src/utils/geo.js';
import { MOCK_CENTER } from '../mocks/stores.js';

const service = createGeoSearchService({ repositories: createTestRepositories() });
const near = (radiusKm, origin = MOCK_CENTER) => service.findStoresNear({ ...origin, radiusKm });
const ids = (stores) => stores.map((store) => store.id);

describe('geo search: radius filter', () => {
  test('returns only the stores inside the radius', async () => {
    assert.deepEqual(ids(await near(1)), ['store-001']);
    assert.deepEqual(ids(await near(7)), ['store-001', 'store-003', 'store-002']);
    assert.deepEqual(ids(await near(16)), ['store-001', 'store-003', 'store-002', 'store-004']);
    assert.deepEqual(ids(await near(50)).length, 5);
  });

  test('returns an empty list when nothing is in range', async () => {
    assert.deepEqual(await near(0.1), []);
    assert.deepEqual(await near(50, { latitude: 0, longitude: 0 }), []);
  });

  test('the search moves with the origin', async () => {
    // Standing at the far suburb store, only it is within 5 km.
    assert.deepEqual(ids(await near(5, { latitude: 40.25, longitude: -83.15 })), ['store-005']);
  });

  test('a store exactly on the radius is included; one just beyond it is not', async () => {
    const store = { id: 'edge', name: 'Edge', latitude: 1, longitude: 0 };
    const origin = { latitude: 0, longitude: 0 };
    const edge = createGeoSearchService({ repositories: createTestRepositories({ stores: [store] }) });
    const exact = haversineKm(origin, store);

    assert.deepEqual(ids(await edge.findStoresNear({ ...origin, radiusKm: exact })), ['edge']);
    assert.deepEqual(await edge.findStoresNear({ ...origin, radiusKm: exact - 0.001 }), []);
  });
});

describe('geo search: results', () => {
  test('are sorted nearest first', async () => {
    const distances = (await near(50)).map((store) => store.distanceKm);

    assert.deepEqual(distances, [...distances].sort((a, b) => a - b));
  });

  test('carry the distance in kilometres and miles, to two decimals, alongside the store', async () => {
    const [store] = await near(1);

    assert.equal(store.name, 'Mock Mart Downtown');
    assert.equal(store.address, '100 Example Ave, Mockville');
    assert.equal(store.distanceKm, 0.46);
    assert.equal(store.distanceMiles, 0.29);
  });

  test('stores at the same distance are ordered by id', async () => {
    const twins = createGeoSearchService({
      repositories: createTestRepositories({
        stores: [
          { id: 'b', name: 'B', latitude: 1, longitude: 1 },
          { id: 'a', name: 'A', latitude: 1, longitude: 1 },
        ],
      }),
    });

    assert.deepEqual(ids(await twins.findStoresNear({ latitude: 1, longitude: 1, radiusKm: 1 })), ['a', 'b']);
  });

  test('a store without usable coordinates is left out, not placed at distance zero', async () => {
    const broken = createGeoSearchService({
      repositories: createTestRepositories({
        stores: [
          { id: 'ok', name: 'OK', latitude: 0.01, longitude: 0 },
          { id: 'no-coords', name: 'Nowhere' },
          { id: 'null-coords', name: 'Null', latitude: null, longitude: null },
          { id: 'out-of-range', name: 'Bad', latitude: 120, longitude: 0 },
        ],
      }),
    });

    assert.deepEqual(ids(await broken.findStoresNear({ latitude: 0, longitude: 0, radiusKm: 20000 })), ['ok']);
  });
});
