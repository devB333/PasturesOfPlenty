import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_SEARCH,
  formatCoordinates,
  fromRouteParams,
  parseCoordinates,
  RADIUS_OPTIONS_MILES,
  SORT_OPTIONS,
  toRouteParams,
} from '../utils/search.js';

describe('parseCoordinates', () => {
  test('reads numbers typed as text', () => {
    assert.deepEqual(parseCoordinates('39.9612', '-82.9988'), { latitude: 39.9612, longitude: -82.9988 });
    assert.deepEqual(parseCoordinates(' 0 ', '0'), { latitude: 0, longitude: 0 });
    assert.deepEqual(parseCoordinates('-90', '180'), { latitude: -90, longitude: 180 });
  });

  test('rejects an empty, non-numeric, or out-of-range latitude', () => {
    for (const text of ['', '   ', 'north', '90.1', '-91', undefined]) {
      assert.match(parseCoordinates(text, '0').error, /Latitude/, String(text));
    }
  });

  test('rejects an empty, non-numeric, or out-of-range longitude', () => {
    for (const text of ['', 'west', '180.5', '-181', null]) {
      assert.match(parseCoordinates('0', text).error, /Longitude/, String(text));
    }
  });
});

describe('route parameters', () => {
  const search = {
    latitude: 39.9612,
    longitude: -82.9988,
    radiusMiles: 25,
    sort: 'cheapest',
    includeOptional: true,
    locationLabel: 'Demo area',
  };

  test('a search survives the trip through route parameters', () => {
    const params = toRouteParams(search);

    assert.ok(Object.values(params).every((value) => typeof value === 'string'));
    assert.deepEqual(fromRouteParams(params), search);
  });

  test('missing settings fall back to the defaults', () => {
    assert.deepEqual(fromRouteParams({ lat: '1', lng: '2' }), {
      latitude: 1,
      longitude: 2,
      radiusMiles: DEFAULT_SEARCH.radiusMiles,
      sort: DEFAULT_SEARCH.sort,
      includeOptional: false,
      locationLabel: null,
    });
  });

  test('invalid settings fall back to the defaults', () => {
    const read = fromRouteParams({ lat: '1', lng: '2', radius: '5000', sort: 'fanciest', optional: 'yes' });

    assert.equal(read.radiusMiles, 10);
    assert.equal(read.sort, 'balanced');
    assert.equal(read.includeOptional, false);
  });

  test('without a valid location there is no search', () => {
    assert.equal(fromRouteParams({}), null);
    assert.equal(fromRouteParams({ lat: 'x', lng: '2' }), null);
    assert.equal(fromRouteParams({ lat: '91', lng: '2' }), null);
    assert.equal(fromRouteParams(undefined), null);
  });
});

describe('choices offered', () => {
  test('the default radius and sort are among the options', () => {
    assert.ok(RADIUS_OPTIONS_MILES.includes(DEFAULT_SEARCH.radiusMiles));
    assert.ok(SORT_OPTIONS.some((option) => option.value === DEFAULT_SEARCH.sort));
  });

  test('the sort options are the four the backend accepts, each explained', () => {
    assert.deepEqual(SORT_OPTIONS.map((option) => option.value), ['balanced', 'cheapest', 'closest', 'coverage']);
    assert.ok(SORT_OPTIONS.every((option) => option.label && option.description));
  });

  test('formatCoordinates', () => {
    assert.equal(formatCoordinates({ latitude: 39.9612, longitude: -82.9988 }), '39.9612, -82.9988');
    assert.equal(formatCoordinates({ latitude: 40, longitude: -83.123456 }), '40.0000, -83.1235');
  });
});
