import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { formatAmount, formatQuantity, parseAmountInput, unitLabel, UNIT_OPTIONS } from '../utils/quantity.js';

describe('parseAmountInput', () => {
  const amount = (text) => parseAmountInput(text);

  test('whole numbers, decimals, fractions, and mixed numbers', () => {
    assert.deepEqual(amount('2'), { quantity: 2, quantityMax: null });
    assert.deepEqual(amount('1.5'), { quantity: 1.5, quantityMax: null });
    assert.deepEqual(amount('.5'), { quantity: 0.5, quantityMax: null });
    assert.deepEqual(amount('3/4'), { quantity: 0.75, quantityMax: null });
    assert.deepEqual(amount('1 1/2'), { quantity: 1.5, quantityMax: null });
    assert.deepEqual(amount('  2  '), { quantity: 2, quantityMax: null });
  });

  test('unicode fractions', () => {
    assert.deepEqual(amount('½'), { quantity: 0.5, quantityMax: null });
    assert.deepEqual(amount('1½'), { quantity: 1.5, quantityMax: null });
  });

  test('ranges', () => {
    assert.deepEqual(amount('2-3'), { quantity: 2, quantityMax: 3 });
    assert.deepEqual(amount('2 - 3'), { quantity: 2, quantityMax: 3 });
    assert.deepEqual(amount('2 to 3'), { quantity: 2, quantityMax: 3 });
    assert.deepEqual(amount('1/2-3/4'), { quantity: 0.5, quantityMax: 0.75 });
    assert.deepEqual(amount('2–3'), { quantity: 2, quantityMax: 3 }); // en dash
  });

  test('an empty box means no amount', () => {
    assert.deepEqual(amount(''), { quantity: null, quantityMax: null });
    assert.deepEqual(amount('   '), { quantity: null, quantityMax: null });
    assert.deepEqual(amount(null), { quantity: null, quantityMax: null });
    assert.deepEqual(amount(undefined), { quantity: null, quantityMax: null });
  });

  test('rejects text that is not an amount', () => {
    for (const text of ['two', '2 cups', '1/0', '0', '-2', '1/2/3', '1-2-3', 'abc', '1..5']) {
      assert.equal(typeof amount(text).error, 'string', text);
    }
  });

  test('rejects a range that does not go up', () => {
    assert.match(amount('3-2').error, /second number/);
    assert.match(amount('2-2').error, /second number/);
  });
});

describe('formatQuantity', () => {
  test('whole numbers', () => {
    assert.equal(formatQuantity(2), '2');
    assert.equal(formatQuantity(12), '12');
  });

  test('common fractions', () => {
    assert.equal(formatQuantity(0.5), '1/2');
    assert.equal(formatQuantity(0.25), '1/4');
    assert.equal(formatQuantity(0.75), '3/4');
    assert.equal(formatQuantity(1 / 3), '1/3');
    assert.equal(formatQuantity(2 / 3), '2/3');
    assert.equal(formatQuantity(0.125), '1/8');
  });

  test('mixed numbers', () => {
    assert.equal(formatQuantity(1.5), '1 1/2');
    assert.equal(formatQuantity(2.75), '2 3/4');
    assert.equal(formatQuantity(1 + 1 / 3), '1 1/3');
  });

  test('values a hair off a whole number are whole', () => {
    assert.equal(formatQuantity(1.9999), '2');
    assert.equal(formatQuantity(3.0001), '3');
  });

  test('other values keep up to two decimals', () => {
    assert.equal(formatQuantity(14.5), '14 1/2');
    assert.equal(formatQuantity(0.3), '0.3');
    assert.equal(formatQuantity(141.4), '141.4');
    assert.equal(formatQuantity(2.456), '2.46');
  });

  test('what is typed comes back the same after parsing', () => {
    for (const text of ['2', '1/2', '1 1/2', '3/4', '2 2/3']) {
      assert.equal(formatQuantity(parseAmountInput(text).quantity), text);
    }
  });

  test('a non-number is empty text', () => {
    assert.equal(formatQuantity(null), '');
    assert.equal(formatQuantity(Number.NaN), '');
  });
});

describe('unitLabel and formatAmount', () => {
  test('word units take a plural; abbreviations do not', () => {
    assert.equal(unitLabel('cup', 1), 'cup');
    assert.equal(unitLabel('cup', 2), 'cups');
    assert.equal(unitLabel('cup', 0.5), 'cup');
    assert.equal(unitLabel('pinch', 2), 'pinches');
    assert.equal(unitLabel('tbsp', 2), 'tbsp');
    assert.equal(unitLabel('g', 500), 'g');
  });

  test('a count has no unit label', () => {
    assert.equal(unitLabel(null, 2), '');
    assert.equal(unitLabel('each', 2), '');
  });

  test('amounts as text', () => {
    assert.equal(formatAmount({ quantity: 1.5, unit: 'cup' }), '1 1/2 cups');
    assert.equal(formatAmount({ quantity: 1, unit: 'cup' }), '1 cup');
    assert.equal(formatAmount({ quantity: 2, quantityMax: 3, unit: 'clove' }), '2-3 cloves');
    assert.equal(formatAmount({ quantity: 2, unit: null }), '2');
    assert.equal(formatAmount({ quantity: 500, unit: 'g' }), '500 g');
  });

  test('no quantity is empty text', () => {
    assert.equal(formatAmount({ quantity: null, unit: null }), '');
    assert.equal(formatAmount({ quantity: null, quantityMax: null, unit: null }), '');
  });

  test('the editor offers a plain count first, then common units', () => {
    assert.equal(UNIT_OPTIONS[0], null);
    for (const unit of ['tsp', 'tbsp', 'cup', 'g', 'lb', 'clove']) assert.ok(UNIT_OPTIONS.includes(unit), unit);
  });
});
