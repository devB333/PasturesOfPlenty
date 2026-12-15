import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { convertQuantity, normalizeUnit, toBaseUnit, unitDimension } from '../src/utils/units.js';

/** Floating-point comparison to a tolerance. */
function assertClose(actual, expected, tolerance = 1e-6) {
  assert.ok(Math.abs(actual - expected) <= tolerance, `expected ${actual} to be within ${tolerance} of ${expected}`);
}

describe('normalizeUnit', () => {
  test('maps spellings, plurals, and abbreviations to one canonical unit', () => {
    assert.equal(normalizeUnit('g'), 'g');
    assert.equal(normalizeUnit('grams'), 'g');
    assert.equal(normalizeUnit('Kilograms'), 'kg');
    assert.equal(normalizeUnit('lbs'), 'lb');
    assert.equal(normalizeUnit('Ounces'), 'oz');
    assert.equal(normalizeUnit('mL'), 'ml');
    assert.equal(normalizeUnit('litre'), 'l');
    assert.equal(normalizeUnit('Quart'), 'qt');
    assert.equal(normalizeUnit('GALLON'), 'gal');
    assert.equal(normalizeUnit('ct'), 'each');
  });

  test('ignores case, periods, and extra whitespace', () => {
    assert.equal(normalizeUnit('FL. OZ.'), 'fl oz');
    assert.equal(normalizeUnit('  fl   oz '), 'fl oz');
    assert.equal(normalizeUnit('Lb.'), 'lb');
  });

  test('keeps weight ounces and fluid ounces distinct', () => {
    assert.equal(normalizeUnit('oz'), 'oz');
    assert.equal(normalizeUnit('fl oz'), 'fl oz');
    assert.notEqual(unitDimension('oz'), unitDimension('fl oz'));
  });

  test('recipe measures', () => {
    assert.equal(normalizeUnit('teaspoon'), 'tsp');
    assert.equal(normalizeUnit('Tsp.'), 'tsp');
    assert.equal(normalizeUnit('tablespoons'), 'tbsp');
    assert.equal(normalizeUnit('Tbs'), 'tbsp');
    assert.equal(normalizeUnit('Cups'), 'cup');
    assert.equal(normalizeUnit('pinch'), 'pinch');
    assert.equal(normalizeUnit('dashes'), 'dash');
  });

  test('produce and container units', () => {
    assert.equal(normalizeUnit('cloves'), 'clove');
    assert.equal(normalizeUnit('Bulb'), 'bulb');
    assert.equal(normalizeUnit('head'), 'bulb');
    assert.equal(normalizeUnit('sticks'), 'stick');
    assert.equal(normalizeUnit('sprigs'), 'sprig');
    assert.equal(normalizeUnit('cans'), 'can');
    assert.equal(normalizeUnit('pkg'), 'package');
  });

  test('returns null for unknown units and non-strings', () => {
    assert.equal(normalizeUnit('smidgen'), null);
    assert.equal(normalizeUnit(''), null);
    assert.equal(normalizeUnit(null), null);
    assert.equal(normalizeUnit(5), null);
  });
});

describe('unitDimension', () => {
  test('classifies units', () => {
    assert.equal(unitDimension('kg'), 'mass');
    assert.equal(unitDimension('gal'), 'volume');
    assert.equal(unitDimension('each'), 'count');
    assert.equal(unitDimension('cup'), 'volume');
    assert.equal(unitDimension('tsp'), 'volume');
    assert.equal(unitDimension('clove'), 'portion');
    assert.equal(unitDimension('stick'), 'portion');
    assert.equal(unitDimension('nope'), null);
  });
});

describe('convertQuantity', () => {
  test('converts within mass', () => {
    assertClose(convertQuantity(1, 'kg', 'g'), 1000);
    assertClose(convertQuantity(1, 'lb', 'g'), 453.59237);
    assertClose(convertQuantity(16, 'oz', 'lb'), 1);
    assertClose(convertQuantity(500, 'mg', 'g'), 0.5);
  });

  test('converts within volume (US customary)', () => {
    assertClose(convertQuantity(1, 'l', 'ml'), 1000);
    assertClose(convertQuantity(1, 'gal', 'qt'), 4);
    assertClose(convertQuantity(1, 'qt', 'pt'), 2);
    assertClose(convertQuantity(16, 'fl oz', 'pt'), 1);
    assertClose(convertQuantity(1, 'gal', 'l'), 3.785411784);
  });

  test('converts recipe measures', () => {
    assertClose(convertQuantity(3, 'tsp', 'tbsp'), 1);
    assertClose(convertQuantity(16, 'tbsp', 'cup'), 1);
    assertClose(convertQuantity(1, 'cup', 'fl oz'), 8);
    assertClose(convertQuantity(4, 'cup', 'qt'), 1);
    assertClose(convertQuantity(1, 'cup', 'ml'), 236.5882365);
    assertClose(convertQuantity(8, 'dash', 'tsp'), 1, 1e-9);
    assertClose(convertQuantity(16, 'pinch', 'tsp'), 1, 1e-9);
  });

  test('a portion unit converts only to itself', () => {
    assert.equal(convertQuantity(3, 'clove', 'clove'), 3);
    // Cloves per bulb depends on the ingredient; see packageQuantity.js.
    assert.equal(convertQuantity(10, 'clove', 'bulb'), null);
    assert.equal(convertQuantity(1, 'clove', 'g'), null);
    assert.equal(convertQuantity(1, 'stick', 'each'), null);
  });

  test('refuses to convert between dimensions', () => {
    assert.equal(convertQuantity(100, 'g', 'ml'), null);
    assert.equal(convertQuantity(1, 'each', 'g'), null);
  });

  test('returns null for unknown units or a non-numeric quantity', () => {
    assert.equal(convertQuantity(1, 'g', 'nope'), null);
    assert.equal(convertQuantity(Number.NaN, 'g', 'kg'), null);
  });
});

describe('toBaseUnit', () => {
  test('expresses quantities in g, ml, or each', () => {
    assert.deepEqual(toBaseUnit(2, 'kg'), { quantity: 2000, unit: 'g' });
    assert.deepEqual(toBaseUnit(1.5, 'l'), { quantity: 1500, unit: 'ml' });
    assert.deepEqual(toBaseUnit(12, 'each'), { quantity: 12, unit: 'each' });
  });

  test('recipe measures are expressed in ml', () => {
    assertClose(toBaseUnit(2, 'tbsp').quantity, 29.5735295625);
    assert.equal(toBaseUnit(2, 'tbsp').unit, 'ml');
  });

  test('a portion unit is its own base', () => {
    assert.deepEqual(toBaseUnit(3, 'clove'), { quantity: 3, unit: 'clove' });
  });

  test('returns null for an unknown unit', () => {
    assert.equal(toBaseUnit(1, 'nope'), null);
  });
});
