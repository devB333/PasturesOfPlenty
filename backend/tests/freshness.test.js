import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { classifyFreshness, DEFAULT_FRESHNESS, FRESHNESS_LEVELS, worstFreshness } from '../src/utils/freshness.js';

const now = new Date('2026-06-15T12:00:00.000Z');
const hoursAgo = (hours) => new Date(now.getTime() - hours * 3600 * 1000).toISOString();
const label = (hours, options = {}) => classifyFreshness(hoursAgo(hours), { now, ...options }).freshness;

describe('classifyFreshness', () => {
  test('defaults are 24 and 72 hours', () => {
    assert.deepEqual(DEFAULT_FRESHNESS, { freshHours: 24, staleHours: 72 });
  });

  test('labels by age', () => {
    assert.equal(label(0), 'fresh');
    assert.equal(label(2), 'fresh');
    assert.equal(label(30), 'aging');
    assert.equal(label(96), 'stale');
    assert.equal(label(24 * 365), 'stale');
  });

  test('the thresholds themselves belong to the fresher label', () => {
    assert.equal(label(24), 'fresh');
    assert.equal(label(24.01), 'aging');
    assert.equal(label(72), 'aging');
    assert.equal(label(72.01), 'stale');
  });

  test('custom thresholds', () => {
    const strict = { freshHours: 1, staleHours: 6 };

    assert.equal(label(0.5, strict), 'fresh');
    assert.equal(label(2, strict), 'aging');
    assert.equal(label(7, strict), 'stale');
  });

  test('reports the age in hours, to one decimal place', () => {
    assert.deepEqual(classifyFreshness(hoursAgo(2), { now }), { freshness: 'fresh', ageHours: 2 });
    assert.deepEqual(classifyFreshness(hoursAgo(96.26), { now }), { freshness: 'stale', ageHours: 96.3 });
  });

  test('a missing or unreadable timestamp is unknown, never fresh', () => {
    for (const value of [null, undefined, '', 'yesterday', 1750000000000, {}]) {
      assert.deepEqual(classifyFreshness(value, { now }), { freshness: 'unknown', ageHours: null });
    }
  });

  test('a timestamp slightly ahead of the clock is fresh; one well ahead is unknown', () => {
    assert.deepEqual(classifyFreshness(hoursAgo(-2 / 60), { now }), { freshness: 'fresh', ageHours: 0 });
    assert.deepEqual(classifyFreshness(hoursAgo(-3), { now }), { freshness: 'unknown', ageHours: null });
  });

  test('uses the current time when none is given', () => {
    assert.equal(classifyFreshness(new Date().toISOString()).freshness, 'fresh');
  });
});

describe('worstFreshness', () => {
  test('orders the labels from most to least trustworthy', () => {
    assert.deepEqual(FRESHNESS_LEVELS, ['fresh', 'aging', 'unknown', 'stale']);
  });

  test('returns the least trustworthy label present', () => {
    assert.equal(worstFreshness(['fresh', 'fresh']), 'fresh');
    assert.equal(worstFreshness(['fresh', 'aging', 'fresh']), 'aging');
    assert.equal(worstFreshness(['aging', 'unknown']), 'unknown');
    assert.equal(worstFreshness(['unknown', 'stale', 'fresh']), 'stale');
  });

  test('an empty list is unknown', () => {
    assert.equal(worstFreshness([]), 'unknown');
  });
});
