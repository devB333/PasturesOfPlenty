import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import {
  dedupeRecords,
  normalizeGtin,
  normalizeRecord,
  parsePackageSize,
  recordKey,
} from '../../ingestion/normalize.js';

/** A complete, valid raw record; tests override the field under test. */
function rawRecord(overrides = {}) {
  return {
    source: 'test-source',
    externalId: 'abc-1',
    gtin: '041497083312',
    name: 'Parmesan Cheese',
    brand: 'Weis',
    description: null,
    category: 'Cheese',
    packageQuantity: 170,
    packageUnit: 'g',
    retailer: null,
    storeId: null,
    storeLocation: null,
    price: null,
    currency: null,
    availability: 'unknown',
    stockQuantity: null,
    observedAt: '2026-12-01T10:00:00Z',
    ...overrides,
  };
}

describe('normalizeGtin', () => {
  // Real barcodes observed during the provider investigation.
  test('gives the same result for a UPC written with different zero padding', () => {
    assert.equal(normalizeGtin('041497083312'), '0041497083312'); // 12-digit UPC-A
    assert.equal(normalizeGtin('0041497083312'), '0041497083312'); // 13-digit
    assert.equal(normalizeGtin('00041497083312'), '0041497083312'); // 14-digit
  });

  test('keeps 8-digit and 13-digit codes at their own length', () => {
    assert.equal(normalizeGtin('00500074'), '00500074');
    assert.equal(normalizeGtin('5051379024765'), '5051379024765');
  });

  test('keeps a 14-digit code whose first digit is not zero', () => {
    assert.equal(normalizeGtin('10041497083319'), '10041497083319');
  });

  test('ignores spaces and hyphens', () => {
    assert.equal(normalizeGtin('0-41497-08331 2'), '0041497083312');
  });

  test('accepts numbers as well as strings', () => {
    assert.equal(normalizeGtin(3017620422003), '3017620422003');
  });

  test('rejects a wrong check digit', () => {
    assert.equal(normalizeGtin('041497083313'), null);
    assert.equal(normalizeGtin('000000000001'), null);
  });

  test('rejects non-numeric, empty, all-zero, and overlong input', () => {
    assert.equal(normalizeGtin('abc'), null);
    assert.equal(normalizeGtin('04149708331X'), null);
    assert.equal(normalizeGtin(''), null);
    assert.equal(normalizeGtin('0000'), null);
    assert.equal(normalizeGtin('123456789012345'), null);
    assert.equal(normalizeGtin(null), null);
    assert.equal(normalizeGtin(undefined), null);
  });
});

describe('parsePackageSize', () => {
  // Real package-size strings from USDA FoodData Central.
  test('prefers the metric part of a multi-unit label', () => {
    assert.deepEqual(parsePackageSize('16 fl oz/1 PT/473 mL'), { quantity: 473, unit: 'ml' });
    assert.deepEqual(parsePackageSize('10 oz/284 g'), { quantity: 284, unit: 'g' });
    assert.deepEqual(parsePackageSize('0.5 GAL/1.89 L'), { quantity: 1.89, unit: 'l' });
    assert.deepEqual(parsePackageSize('5 lbs/2.27 kg'), { quantity: 2.27, unit: 'kg' });
    assert.deepEqual(parsePackageSize('101 fl oz/3.15 Quart/3 L'), { quantity: 3, unit: 'l' });
    assert.deepEqual(parsePackageSize('1 lb (454 g)'), { quantity: 454, unit: 'g' });
  });

  test('uses the only unit when there is no metric part', () => {
    assert.deepEqual(parsePackageSize('33.8 fl oz'), { quantity: 33.8, unit: 'fl oz' });
    assert.deepEqual(parsePackageSize('8 oz'), { quantity: 8, unit: 'oz' });
    assert.deepEqual(parsePackageSize('500g'), { quantity: 500, unit: 'g' });
  });

  test('multiplies out multipacks', () => {
    assert.deepEqual(parsePackageSize('6 x 330 ml'), { quantity: 1980, unit: 'ml' });
    assert.deepEqual(parsePackageSize('4×125 g'), { quantity: 500, unit: 'g' });
  });

  test('understands fractions, decimal commas, and thousands separators', () => {
    assert.deepEqual(parsePackageSize('1/2 gal'), { quantity: 0.5, unit: 'gal' });
    assert.deepEqual(parsePackageSize('0,500 kg'), { quantity: 0.5, unit: 'kg' });
    assert.deepEqual(parsePackageSize('1,5 l'), { quantity: 1.5, unit: 'l' });
    assert.deepEqual(parsePackageSize('1,000 g'), { quantity: 1000, unit: 'g' });
  });

  test('ignores trailing words after the unit', () => {
    assert.deepEqual(parsePackageSize('400 g e'), { quantity: 400, unit: 'g' });
    assert.deepEqual(parsePackageSize('12 oz bag'), { quantity: 12, unit: 'oz' });
  });

  test('a container is not a size', () => {
    // "1 can" and "2 sticks" say what the package is, not how much it holds.
    assert.deepEqual(parsePackageSize('1 can (15 oz)'), { quantity: 15, unit: 'oz' });
    assert.deepEqual(parsePackageSize('4 sticks/454 g'), { quantity: 454, unit: 'g' });
    assert.equal(parsePackageSize('1 jar'), null);
  });

  test('returns null when no size can be read', () => {
    assert.equal(parsePackageSize('15 MLT'), null); // unknown unit
    assert.equal(parsePackageSize('family size'), null);
    assert.equal(parsePackageSize(''), null);
    assert.equal(parsePackageSize(null), null);
    assert.equal(parsePackageSize(undefined), null);
  });
});

describe('normalizeRecord', () => {
  test('accepts a valid record and canonicalizes its fields', () => {
    const result = normalizeRecord(
      rawRecord({ name: '  Parmesan   Cheese ', packageUnit: 'Grams', externalId: 12345, observedAt: '2026-12-01T05:00:00-05:00' }),
    );

    assert.equal(result.ok, true);
    assert.deepEqual(result.issues, []);
    assert.equal(result.record.name, 'Parmesan Cheese');
    assert.equal(result.record.gtin, '0041497083312');
    assert.equal(result.record.packageUnit, 'g');
    assert.equal(result.record.externalId, '12345');
    assert.equal(result.record.observedAt, '2026-12-01T10:00:00.000Z');
    assert.equal(result.record.simulated, false);
  });

  test('rejects records missing a source, identifier, name, or valid timestamp', () => {
    assert.deepEqual(normalizeRecord(rawRecord({ source: '' })), { ok: false, reason: 'missing_source' });
    assert.deepEqual(normalizeRecord(rawRecord({ externalId: null })), { ok: false, reason: 'missing_external_id' });
    assert.deepEqual(normalizeRecord(rawRecord({ name: '   ' })), { ok: false, reason: 'missing_name' });
    assert.deepEqual(normalizeRecord(rawRecord({ observedAt: 'yesterday' })), { ok: false, reason: 'invalid_observed_at' });
    assert.deepEqual(normalizeRecord(rawRecord({ observedAt: undefined })), { ok: false, reason: 'invalid_observed_at' });
    assert.deepEqual(normalizeRecord(null), { ok: false, reason: 'not_an_object' });
  });

  test('blanks an invalid barcode but keeps the record', () => {
    const result = normalizeRecord(rawRecord({ gtin: '041497083313' }));

    assert.equal(result.ok, true);
    assert.equal(result.record.gtin, null);
    assert.deepEqual(result.issues, ['invalid_gtin']);
  });

  test('a missing barcode is not an issue', () => {
    const result = normalizeRecord(rawRecord({ gtin: null }));

    assert.equal(result.record.gtin, null);
    assert.deepEqual(result.issues, []);
  });

  test('package quantity and unit are kept only as a pair', () => {
    const unknownUnit = normalizeRecord(rawRecord({ packageQuantity: 1, packageUnit: 'smidgen' }));
    assert.equal(unknownUnit.record.packageQuantity, null);
    assert.equal(unknownUnit.record.packageUnit, null);
    assert.deepEqual(unknownUnit.issues, ['invalid_package_size']);

    // A structured package unit may be a produce unit: one bulb of garlic.
    const produce = normalizeRecord(rawRecord({ packageQuantity: 1, packageUnit: 'Bulb' }));
    assert.equal(produce.record.packageUnit, 'bulb');
    assert.deepEqual(produce.issues, []);

    const noQuantity = normalizeRecord(rawRecord({ packageQuantity: null, packageUnit: 'g' }));
    assert.equal(noQuantity.record.packageUnit, null);

    const neither = normalizeRecord(rawRecord({ packageQuantity: null, packageUnit: null }));
    assert.deepEqual(neither.issues, []);
  });

  test('a price is kept only with a valid currency', () => {
    const valid = normalizeRecord(rawRecord({ price: '3.49', currency: 'usd' }));
    assert.equal(valid.record.price, 3.49);
    assert.equal(valid.record.currency, 'USD');

    const noCurrency = normalizeRecord(rawRecord({ price: 3.49, currency: null }));
    assert.equal(noCurrency.record.price, null);
    assert.deepEqual(noCurrency.issues, ['invalid_price']);

    const negative = normalizeRecord(rawRecord({ price: -1, currency: 'USD' }));
    assert.equal(negative.record.price, null);
    assert.equal(negative.record.currency, null);
  });

  test('availability defaults to unknown and is never guessed', () => {
    assert.equal(normalizeRecord(rawRecord({ availability: undefined })).record.availability, 'unknown');

    // A price being present does not imply the item is in stock.
    const priced = normalizeRecord(rawRecord({ price: 2, currency: 'USD', availability: undefined }));
    assert.equal(priced.record.availability, 'unknown');

    const invalid = normalizeRecord(rawRecord({ availability: 'plenty' }));
    assert.equal(invalid.record.availability, 'unknown');
    assert.deepEqual(invalid.issues, ['invalid_availability']);
  });

  test('stock quantity must be a non-negative whole number', () => {
    assert.equal(normalizeRecord(rawRecord({ stockQuantity: 0 })).record.stockQuantity, 0);
    assert.equal(normalizeRecord(rawRecord({ stockQuantity: 12 })).record.stockQuantity, 12);
    assert.equal(normalizeRecord(rawRecord({ stockQuantity: null })).record.stockQuantity, null);

    for (const bad of [-1, 2.5, 'lots']) {
      const result = normalizeRecord(rawRecord({ stockQuantity: bad }));
      assert.equal(result.record.stockQuantity, null);
      assert.deepEqual(result.issues, ['invalid_stock_quantity']);
    }
  });

  test('store location needs coordinates in range', () => {
    const valid = normalizeRecord(rawRecord({ storeLocation: { latitude: 39.96, longitude: -83, address: ' 1 Main St ' } }));
    assert.deepEqual(valid.record.storeLocation, { latitude: 39.96, longitude: -83, address: '1 Main St' });

    const outOfRange = normalizeRecord(rawRecord({ storeLocation: { latitude: 91, longitude: 0 } }));
    assert.equal(outOfRange.record.storeLocation, null);
    assert.deepEqual(outOfRange.issues, ['invalid_store_location']);
  });

  test('simulated is true only when explicitly set', () => {
    assert.equal(normalizeRecord(rawRecord({ simulated: true })).record.simulated, true);
    assert.equal(normalizeRecord(rawRecord({ simulated: 'yes' })).record.simulated, false);
  });
});

describe('recordKey and dedupeRecords', () => {
  const normalized = (overrides) => normalizeRecord(rawRecord(overrides)).record;

  test('the same barcode with different padding is one product', () => {
    const a = normalized({ externalId: 'x', gtin: '041497083312' });
    const b = normalized({ externalId: 'y', gtin: '0041497083312' });

    assert.equal(recordKey(a), recordKey(b));
  });

  test('without a barcode, the external id identifies the product', () => {
    const a = normalized({ gtin: null, externalId: 'x' });
    const b = normalized({ gtin: null, externalId: 'y' });

    assert.notEqual(recordKey(a), recordKey(b));
  });

  test('the same product at different stores, or from different sources, stays separate', () => {
    const base = normalized({ storeId: 'store-1' });

    assert.notEqual(recordKey(base), recordKey(normalized({ storeId: 'store-2' })));
    assert.notEqual(recordKey(base), recordKey(normalized({ storeId: 'store-1', source: 'other-source' })));
  });

  test('keeps the newest observation of each duplicate', () => {
    const older = normalized({ observedAt: '2026-12-01T10:00:00Z', price: 3, currency: 'USD' });
    const newer = normalized({ observedAt: '2026-12-02T10:00:00Z', price: 4, currency: 'USD' });
    const other = normalized({ gtin: null, externalId: 'different' });

    // Order must not matter.
    for (const input of [[older, newer, other], [newer, older, other]]) {
      const { records, duplicates } = dedupeRecords(input);
      assert.equal(duplicates, 1);
      assert.equal(records.length, 2);
      assert.equal(records.find((record) => record.gtin !== null).price, 4);
    }
  });

  test('returns everything when there are no duplicates', () => {
    const input = [normalized({ storeId: 'a' }), normalized({ storeId: 'b' })];

    assert.deepEqual(dedupeRecords(input), { records: input, duplicates: 0 });
    assert.deepEqual(dedupeRecords([]), { records: [], duplicates: 0 });
  });
});
