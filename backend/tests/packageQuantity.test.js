import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import {
  calculatePackages,
  calculatePackagesForAll,
  convertForIngredient,
  LABEL_ROUNDING_TOLERANCE,
} from '../src/utils/packageQuantity.js';

const assertClose = (actual, expected, tolerance = 1e-6) =>
  assert.ok(Math.abs(actual - expected) <= tolerance, `expected ${actual} to be within ${tolerance} of ${expected}`);

const pack = (packageQuantity, packageUnit) => ({ packageQuantity, packageUnit });

describe('convertForIngredient', () => {
  const garlic = { gramsPerMl: 0.6, gramsPerUnit: { clove: 5, bulb: 50 } };
  const flour = { gramsPerMl: 0.5 };

  test('units of the same dimension need no ingredient data', () => {
    assertClose(convertForIngredient(1, 'lb', 'g'), 453.59237);
    assertClose(convertForIngredient(2, 'cup', 'tbsp'), 32);
  });

  test('volume to mass and back, through density', () => {
    assertClose(convertForIngredient(1000, 'ml', 'g', flour), 500);
    assertClose(convertForIngredient(500, 'g', 'l', flour), 1);
  });

  test('pieces to mass and back, through piece weight', () => {
    assertClose(convertForIngredient(3, 'clove', 'g', garlic), 15);
    assertClose(convertForIngredient(100, 'g', 'bulb', garlic), 2);
  });

  test('between two portion units, through their weights', () => {
    assertClose(convertForIngredient(5, 'clove', 'bulb', garlic), 0.5);
  });

  test('volume to pieces, through both', () => {
    // 50 ml of minced garlic weighs 30 g, which is 6 cloves.
    assertClose(convertForIngredient(50, 'ml', 'clove', garlic), 6);
  });

  test('returns null when the ingredient data needed is missing', () => {
    assert.equal(convertForIngredient(1, 'cup', 'g'), null);
    assert.equal(convertForIngredient(1, 'cup', 'g', {}), null);
    assert.equal(convertForIngredient(3, 'clove', 'g', flour), null);
    assert.equal(convertForIngredient(1, 'each', 'g', garlic), null);
    assert.equal(convertForIngredient(1, 'cup', 'g', { gramsPerMl: 0 }), null);
  });

  test('returns null for unknown units and non-numbers', () => {
    assert.equal(convertForIngredient(1, 'smidgen', 'g', flour), null);
    assert.equal(convertForIngredient(1, 'g', 'smidgen', flour), null);
    assert.equal(convertForIngredient(Number.NaN, 'g', 'kg', flour), null);
  });
});

describe('calculatePackages', () => {
  test('rounds up to whole packages', () => {
    const result = calculatePackages({ quantity: 750, unit: 'g' }, pack(500, 'g'));

    assert.deepEqual(result, { packages: 2, estimated: false, basis: 'calculated', required: { quantity: 750, unit: 'g' } });
  });

  test('an exact fit is one package, not two', () => {
    assert.equal(calculatePackages({ quantity: 500, unit: 'g' }, pack(500, 'g')).packages, 1);
    assert.equal(calculatePackages({ quantity: 1000, unit: 'g' }, pack(500, 'g')).packages, 2);
    // 2 x 225 g, where floating point could land a hair over 450.
    assert.equal(calculatePackages({ quantity: 2, unit: null }, pack(450, 'g'), { gramsPerUnit: { each: 225 } }).packages, 1);
  });

  test('a small need still takes one package', () => {
    assert.equal(calculatePackages({ quantity: 5, unit: 'g' }, pack(500, 'g')).packages, 1);
  });

  test('converts between units of the same dimension', () => {
    assert.equal(calculatePackages({ quantity: 2, unit: 'lb' }, pack(500, 'g')).packages, 2); // 907 g
    assert.equal(calculatePackages({ quantity: 6, unit: 'cup' }, pack(946, 'ml')).packages, 2); // 1420 ml
    assert.equal(calculatePackages({ quantity: 1.5, unit: 'kg' }, pack(2.27, 'kg')).packages, 1);
  });

  test('reports the requirement in the package unit', () => {
    const result = calculatePackages({ quantity: 1, unit: 'lb' }, pack(1, 'kg'));
    assert.deepEqual(result.required, { quantity: 0.4536, unit: 'kg' });
  });

  test('the way a label is printed does not cost an extra package', () => {
    // A quart carton holds 4 cups (946.35 ml) and is labeled 946 ml.
    assert.equal(calculatePackages({ quantity: 4, unit: 'cup' }, pack(946, 'ml')).packages, 1);
    // A gallon is 3.785 l and is labeled 3.78 l.
    assert.equal(calculatePackages({ quantity: 1, unit: 'gal' }, pack(3.78, 'l')).packages, 1);
    // A pound is 453.6 g; the label says 454 g, or sometimes 453 g.
    assert.equal(calculatePackages({ quantity: 1, unit: 'lb' }, pack(454, 'g')).packages, 1);
    assert.equal(calculatePackages({ quantity: 1, unit: 'lb' }, pack(453, 'g')).packages, 1);
  });

  test('the shopper is never left short: any real shortfall costs another package', () => {
    // A 450 g pack is 3.6 g short of a pound.
    assert.equal(calculatePackages({ quantity: 1, unit: 'lb' }, pack(450, 'g')).packages, 2);
    assert.equal(calculatePackages({ quantity: 505, unit: 'g' }, pack(500, 'g')).packages, 2);
    assert.equal(calculatePackages({ quantity: 1010, unit: 'g' }, pack(500, 'g')).packages, 3);

    const justOver = 500 * (1 + LABEL_ROUNDING_TOLERANCE) + 0.01;
    assert.equal(calculatePackages({ quantity: justOver, unit: 'g' }, pack(500, 'g')).packages, 2);
  });

  test('what is bought always covers what is needed, across many amounts', () => {
    for (let needed = 1; needed <= 3000; needed += 7) {
      const { packages } = calculatePackages({ quantity: needed, unit: 'g' }, pack(454, 'g'));
      const bought = packages * 454;
      assert.ok(bought >= needed * (1 - LABEL_ROUNDING_TOLERANCE), `${needed} g needed, ${bought} g bought`);
      // ...and never a whole package more than necessary.
      assert.ok(bought - 454 < needed, `${needed} g needed, ${bought} g bought`);
    }
  });

  test('volume against a package sold by weight, using density', () => {
    // 2 cups of flour at 0.53 g/ml is about 251 g.
    const result = calculatePackages({ quantity: 2, unit: 'cup' }, pack(500, 'g'), { gramsPerMl: 0.53 });
    assert.equal(result.packages, 1);
    assert.equal(result.estimated, false);
    assert.equal(calculatePackages({ quantity: 5, unit: 'cup' }, pack(500, 'g'), { gramsPerMl: 0.53 }).packages, 2);
  });

  test('pieces against packages, using piece weights', () => {
    const garlic = { gramsPerUnit: { clove: 5, bulb: 50 } };
    assert.equal(calculatePackages({ quantity: 3, unit: 'clove' }, pack(1, 'bulb'), garlic).packages, 1);
    assert.equal(calculatePackages({ quantity: 14, unit: 'clove' }, pack(1, 'bulb'), garlic).packages, 2);
    assert.equal(calculatePackages({ quantity: 3, unit: 'clove' }, pack(128, 'g'), garlic).packages, 1);
  });

  test('a null unit is a count of whole items', () => {
    assert.equal(calculatePackages({ quantity: 2, unit: null }, pack(12, 'each')).packages, 1);
    assert.equal(calculatePackages({ quantity: 13, unit: null }, pack(12, 'each')).packages, 2);
  });

  describe('estimates', () => {
    const estimate = (basis) => ({ packages: 1, estimated: true, basis, required: null });

    test('an unspecified quantity assumes one package', () => {
      assert.deepEqual(calculatePackages({ quantity: null, unit: null }, pack(500, 'g')), estimate('quantity_unspecified'));
      assert.deepEqual(calculatePackages({ quantity: 0, unit: 'g' }, pack(500, 'g')), estimate('quantity_unspecified'));
    });

    test('an unknown package size assumes one package', () => {
      const needed = { quantity: 2, unit: 'cup' };
      assert.deepEqual(calculatePackages(needed, pack(null, null)), estimate('package_size_unknown'));
      assert.deepEqual(calculatePackages(needed, pack(0, 'g')), estimate('package_size_unknown'));
      assert.deepEqual(calculatePackages(needed, pack(1, 'smidgen')), estimate('package_size_unknown'));
      assert.deepEqual(calculatePackages(needed, {}), estimate('package_size_unknown'));
    });

    test('units that cannot be related assume one package', () => {
      // No density: cups cannot become grams.
      assert.deepEqual(calculatePackages({ quantity: 2, unit: 'cup' }, pack(500, 'g')), estimate('units_not_convertible'));
      // No piece weight: "2 onions" cannot become grams.
      assert.deepEqual(calculatePackages({ quantity: 2, unit: null }, pack(500, 'g'), {}), estimate('units_not_convertible'));
    });
  });
});

describe('calculatePackagesForAll: several lines for one ingredient', () => {
  const butter = { gramsPerMl: 0.96, gramsPerUnit: { stick: 113 } };

  test('amounts are added before rounding up', () => {
    // 300 g + 300 g is 600 g: two 500 g packages, not one for each line.
    const result = calculatePackagesForAll(
      [
        { quantity: 300, unit: 'g' },
        { quantity: 300, unit: 'g' },
      ],
      pack(500, 'g'),
    );

    assert.deepEqual(result, { packages: 2, estimated: false, basis: 'calculated', required: { quantity: 600, unit: 'g' } });
  });

  test('two small amounts share one package', () => {
    const needs = [
      { quantity: 100, unit: 'g' },
      { quantity: 150, unit: 'g' },
    ];
    assert.equal(calculatePackagesForAll(needs, pack(500, 'g')).packages, 1);
  });

  test('lines in different units are converted, then added', () => {
    // 2 tbsp (28 g) + 1 stick (113 g) + 4 oz (113 g) is about 255 g.
    const needs = [
      { quantity: 2, unit: 'tbsp' },
      { quantity: 1, unit: 'stick' },
      { quantity: 4, unit: 'oz' },
    ];
    const result = calculatePackagesForAll(needs, pack(227, 'g'), butter);

    assert.equal(result.packages, 2);
    assert.equal(result.estimated, false);
    assert.deepEqual(result.required, { quantity: 254.8, unit: 'g' });
  });

  test('an unspecified line makes the result an estimate but keeps the calculated amount', () => {
    // "butter for greasing" plus 600 g: at least the two packages 600 g needs.
    const needs = [
      { quantity: null, unit: null },
      { quantity: 600, unit: 'g' },
    ];
    const result = calculatePackagesForAll(needs, pack(500, 'g'));

    assert.deepEqual(result, {
      packages: 2,
      estimated: true,
      basis: 'quantity_unspecified',
      required: { quantity: 600, unit: 'g' },
    });
  });

  test('a line that cannot be converted makes the result an estimate', () => {
    const needs = [
      { quantity: 2, unit: 'cup' },
      { quantity: 100, unit: 'g' },
    ];
    const result = calculatePackagesForAll(needs, pack(500, 'g'), {});

    assert.equal(result.packages, 1);
    assert.equal(result.estimated, true);
    assert.equal(result.basis, 'units_not_convertible');
  });

  test('an unknown package size is an estimate whatever the lines say', () => {
    const result = calculatePackagesForAll([{ quantity: 600, unit: 'g' }], pack(null, null));
    assert.deepEqual(result, { packages: 1, estimated: true, basis: 'package_size_unknown', required: null });
  });

  test('a single line gives the same answer as calculatePackages', () => {
    const need = { quantity: 750, unit: 'g' };
    assert.deepEqual(calculatePackagesForAll([need], pack(500, 'g')), calculatePackages(need, pack(500, 'g')));
  });

  test('no lines at all is an estimate of one package', () => {
    assert.deepEqual(calculatePackagesForAll([], pack(500, 'g')), {
      packages: 1,
      estimated: true,
      basis: 'quantity_unspecified',
      required: null,
    });
  });
});
