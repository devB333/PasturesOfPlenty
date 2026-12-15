import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { haversineKm, isValidCoordinates, kmToMiles, milesToKm } from '../src/utils/geo.js';
import { MOCK_CENTER, mockStores } from '../mocks/stores.js';

const assertWithin = (actual, expected, tolerance) =>
  assert.ok(Math.abs(actual - expected) <= tolerance, `expected ${actual} to be within ${tolerance} of ${expected}`);

const point = (latitude, longitude) => ({ latitude, longitude });

describe('haversineKm', () => {
  test('known distances between cities', () => {
    const newYork = point(40.7128, -74.006);
    const losAngeles = point(34.0522, -118.2437);
    const london = point(51.5074, -0.1278);
    const paris = point(48.8566, 2.3522);

    assertWithin(haversineKm(newYork, losAngeles), 3936, 5);
    assertWithin(haversineKm(london, paris), 343.5, 1);
  });

  test('one degree of latitude is about 111.2 km everywhere', () => {
    assertWithin(haversineKm(point(0, 0), point(1, 0)), 111.195, 0.01);
    assertWithin(haversineKm(point(60, 25), point(61, 25)), 111.195, 0.01);
  });

  test('one degree of longitude shrinks away from the equator', () => {
    assertWithin(haversineKm(point(0, 0), point(0, 1)), 111.195, 0.01);
    assertWithin(haversineKm(point(60, 0), point(60, 1)), 55.6, 0.1);
  });

  test('is zero for the same point and symmetric otherwise', () => {
    const a = point(39.96, -83);
    const b = point(40.02, -83.01);

    assert.equal(haversineKm(a, a), 0);
    assert.equal(haversineKm(a, b), haversineKm(b, a));
  });

  test('handles short distances, the date line, and opposite sides of the globe', () => {
    assertWithin(haversineKm(point(39.9612, -82.9988), point(39.9613, -82.9988)), 0.0111, 0.0005);
    assertWithin(haversineKm(point(0, 179.5), point(0, -179.5)), 111.195, 0.01);
    assertWithin(haversineKm(point(0, 0), point(0, 180)), 20015.1, 0.5);
    assertWithin(haversineKm(point(90, 0), point(-90, 0)), 20015.1, 0.5);
  });

  test('matches the distances noted in the mock store data', () => {
    const km = Object.fromEntries(mockStores.map((store) => [store.id, haversineKm(MOCK_CENTER, store)]));

    assertWithin(km['store-001'], 0.5, 0.1);
    assertWithin(km['store-002'], 6, 0.2);
    assertWithin(km['store-003'], 6, 0.2);
    assertWithin(km['store-004'], 8, 0.2);
    assertWithin(km['store-005'], 34, 1);
  });

  test('returns null for missing or out-of-range coordinates', () => {
    const valid = point(10, 10);

    assert.equal(haversineKm(valid, point(91, 0)), null);
    assert.equal(haversineKm(valid, point(0, 181)), null);
    assert.equal(haversineKm(valid, point(Number.NaN, 0)), null);
    assert.equal(haversineKm(valid, { latitude: '10', longitude: 10 }), null);
    assert.equal(haversineKm(valid, {}), null);
    assert.equal(haversineKm(null, valid), null);
  });
});

describe('isValidCoordinates', () => {
  test('accepts the full range, including its edges', () => {
    assert.equal(isValidCoordinates(point(0, 0)), true);
    assert.equal(isValidCoordinates(point(90, 180)), true);
    assert.equal(isValidCoordinates(point(-90, -180)), true);
  });

  test('rejects everything else', () => {
    assert.equal(isValidCoordinates(point(90.01, 0)), false);
    assert.equal(isValidCoordinates(point(0, -180.01)), false);
    assert.equal(isValidCoordinates(point(Number.POSITIVE_INFINITY, 0)), false);
    assert.equal(isValidCoordinates(undefined), false);
  });
});

describe('unit conversion', () => {
  test('miles and kilometres', () => {
    assertWithin(milesToKm(10), 16.09344, 1e-9);
    assertWithin(kmToMiles(16.09344), 10, 1e-9);
    assertWithin(kmToMiles(milesToKm(3.7)), 3.7, 1e-9);
  });
});
