import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import {
  coverageLabel,
  describeFreshness,
  estimateReasonLabel,
  formatAge,
  formatDate,
  formatDistance,
  formatMoney,
  formatPackageSize,
  hoursSince,
  missingReasonLabel,
  plural,
  stockLabel,
} from '../utils/format.js';

describe('money, distance, and package sizes', () => {
  test('formatMoney', () => {
    assert.equal(formatMoney(31.42), '$31.42');
    assert.equal(formatMoney(31.4), '$31.40');
    assert.equal(formatMoney(0), '$0.00');
    assert.equal(formatMoney(5, 'CAD'), '5.00 CAD');
    assert.equal(formatMoney(undefined), '');
  });

  test('formatDistance', () => {
    assert.equal(formatDistance(0.29), '0.3 mi');
    assert.equal(formatDistance(3.67), '3.7 mi');
    assert.equal(formatDistance(21.49), '21 mi');
    assert.equal(formatDistance(0.04), 'under 0.1 mi');
    assert.equal(formatDistance(null), '');
  });

  test('formatPackageSize', () => {
    assert.equal(formatPackageSize(454, 'g'), '454 g');
    assert.equal(formatPackageSize(1, 'bulb'), '1 bulb');
    assert.equal(formatPackageSize(2.27, 'kg'), '2.27 kg');
    assert.equal(formatPackageSize(12, 'each'), '12 count');
    assert.equal(formatPackageSize(null, null), 'size not listed');
  });
});

describe('ages and dates', () => {
  test('formatAge', () => {
    assert.equal(formatAge(0.2), 'less than an hour ago');
    assert.equal(formatAge(1), '1 hour ago');
    assert.equal(formatAge(2), '2 hours ago');
    assert.equal(formatAge(30), '30 hours ago');
    assert.equal(formatAge(96), '4 days ago');
    assert.equal(formatAge(null), 'at an unknown time');
  });

  test('hoursSince', () => {
    const now = new Date('2026-06-15T12:00:00Z');
    assert.equal(hoursSince('2026-06-15T10:00:00Z', now), 2);
    assert.equal(hoursSince('2026-06-15T13:00:00Z', now), 0); // never negative
    assert.equal(hoursSince('nonsense', now), null);
    assert.equal(hoursSince(null, now), null);
  });

  test('formatDate', () => {
    assert.equal(formatDate('2026-12-15T12:00:00.000Z'), 'Dec 15, 2026');
    assert.equal(formatDate('nonsense'), '');
  });

  test('describeFreshness warns about stale and undated prices', () => {
    assert.deepEqual(describeFreshness('fresh', 2), { label: 'Prices checked 2 hours ago', tone: 'success' });
    assert.deepEqual(describeFreshness('aging', 30), { label: 'Prices checked 30 hours ago', tone: 'neutral' });
    assert.deepEqual(describeFreshness('stale', 96), {
      label: 'Prices checked 4 days ago - may be out of date',
      tone: 'warning',
    });
    assert.deepEqual(describeFreshness('unknown', null), { label: 'Price age unknown', tone: 'warning' });
  });
});

describe('labels', () => {
  test('plural', () => {
    assert.equal(plural(1, 'store'), '1 store');
    assert.equal(plural(2, 'store'), '2 stores');
    assert.equal(plural(0, 'store'), '0 stores');
    assert.equal(plural(2, 'match', 'matches'), '2 matches');
  });

  test('missingReasonLabel', () => {
    assert.equal(missingReasonLabel('not_carried'), 'Not carried here');
    assert.equal(missingReasonLabel('out_of_stock'), 'Out of stock');
    assert.equal(missingReasonLabel('insufficient_stock'), 'Not enough in stock');
    assert.equal(missingReasonLabel('something_new'), 'Unavailable');
  });

  test('estimateReasonLabel explains every estimate and nothing else', () => {
    for (const basis of ['quantity_unspecified', 'units_not_convertible', 'package_size_unknown']) {
      assert.match(estimateReasonLabel(basis), /one package is assumed/);
    }
    assert.equal(estimateReasonLabel('calculated'), null);
  });

  test('stockLabel', () => {
    assert.equal(stockLabel(12), '12 in stock');
    assert.equal(stockLabel(null), 'In stock');
    assert.equal(stockLabel(12, 'in_stock'), '12 in stock');
    assert.equal(stockLabel(null, null), 'In stock');
  });

  test('stockLabel does not claim stock nobody confirmed', () => {
    assert.equal(stockLabel(null, 'unknown'), 'Stock not confirmed');
    assert.equal(stockLabel(4, 'unknown'), 'Stock not confirmed');
    assert.equal(stockLabel(null, 'low_stock'), 'Low stock');
    assert.equal(stockLabel(2, 'low_stock'), '2 in stock (low)');
  });

  test('coverageLabel', () => {
    assert.equal(coverageLabel({ covered: 8, required: 8 }), 'Has everything');
    assert.equal(coverageLabel({ covered: 6, required: 8 }), 'Missing 2 of 8');
  });
});
