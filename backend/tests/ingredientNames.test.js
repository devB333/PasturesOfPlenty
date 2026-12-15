import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { normalizeIngredientName, singularize } from '../src/utils/ingredientNames.js';

describe('singularize', () => {
  test('regular plurals', () => {
    assert.equal(singularize('eggs'), 'egg');
    assert.equal(singularize('cloves'), 'clove');
    assert.equal(singularize('olives'), 'olive');
    assert.equal(singularize('breasts'), 'breast');
  });

  test('plurals in -ies, -oes, and -es', () => {
    assert.equal(singularize('berries'), 'berry');
    assert.equal(singularize('tomatoes'), 'tomato');
    assert.equal(singularize('potatoes'), 'potato');
    assert.equal(singularize('peaches'), 'peach');
    assert.equal(singularize('radishes'), 'radish');
    assert.equal(singularize('boxes'), 'box');
  });

  test('irregular plurals', () => {
    assert.equal(singularize('leaves'), 'leaf');
    assert.equal(singularize('halves'), 'half');
  });

  test('words that only look plural are unchanged', () => {
    for (const word of ['asparagus', 'hummus', 'couscous', 'molasses', 'swiss', 'grass', 'gas']) {
      assert.equal(singularize(word), word);
    }
  });

  test('singular words are unchanged', () => {
    assert.equal(singularize('garlic'), 'garlic');
    assert.equal(singularize('rice'), 'rice');
  });

  test('words that are also object property names are unchanged', () => {
    assert.equal(singularize('constructor'), 'constructor');
  });
});

describe('normalizeIngredientName', () => {
  test('case and surrounding whitespace', () => {
    assert.equal(normalizeIngredientName('  Whole MILK '), 'whole milk');
  });

  test('plurals', () => {
    assert.equal(normalizeIngredientName('Chicken breasts'), 'chicken breast');
    assert.equal(normalizeIngredientName('tomatoes'), 'tomato');
    assert.equal(normalizeIngredientName('bay leaves'), 'bay leaf');
  });

  test('hyphens and punctuation are word breaks', () => {
    assert.equal(normalizeIngredientName('All-Purpose Flour'), 'all purpose flour');
    assert.equal(normalizeIngredientName('all purpose flour'), 'all purpose flour');
    assert.equal(normalizeIngredientName('flour, all-purpose.'), 'flour all purpose');
  });

  test('accents are removed', () => {
    assert.equal(normalizeIngredientName('Jalapeños'), 'jalapeno');
    assert.equal(normalizeIngredientName('crème fraîche'), 'creme fraiche');
  });

  test('a percent sign is kept, so "2% milk" stays distinct from "2 milk"', () => {
    assert.equal(normalizeIngredientName('2% Milk'), '2% milk');
  });

  test('singular and plural spellings of a phrase agree', () => {
    assert.equal(normalizeIngredientName('garlic cloves'), normalizeIngredientName('Garlic Clove'));
    assert.equal(normalizeIngredientName('olives'), normalizeIngredientName('olive'));
  });

  test('unusable input becomes an empty string', () => {
    assert.equal(normalizeIngredientName(''), '');
    assert.equal(normalizeIngredientName('!!!'), '');
    assert.equal(normalizeIngredientName(null), '');
    assert.equal(normalizeIngredientName(42), '');
  });
});
