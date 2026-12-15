import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { createIngredientResolver } from '../src/services/ingredientResolver.js';
import { mockIngredients } from '../mocks/ingredients.js';

const resolver = createIngredientResolver(mockIngredients);

/** The id a name resolves to, or the status when it does not resolve. */
function resolvesTo(name) {
  const result = resolver.resolve(name);
  return result.ingredient?.id ?? result.status;
}

describe('ingredient resolver: whole-name matches', () => {
  test('the ingredient name itself', () => {
    const result = resolver.resolve('garlic');

    assert.equal(result.status, 'matched');
    assert.equal(result.method, 'exact');
    assert.equal(result.ingredient.id, 'ing-004');
    assert.deepEqual(result.suggestions, []);
  });

  test('an alias', () => {
    assert.equal(resolvesTo('flour'), 'ing-005');
    assert.equal(resolvesTo('heavy whipping cream'), 'ing-003');
    assert.equal(resolvesTo('evoo'), 'ing-009');
  });

  test('regardless of case, plurals, hyphens, and accents', () => {
    assert.equal(resolvesTo('Chicken Breasts'), 'ing-001');
    assert.equal(resolvesTo('ALL PURPOSE FLOUR'), 'ing-005');
    assert.equal(resolvesTo('all-purpose flour'), 'ing-005');
    assert.equal(resolvesTo('garlic cloves'), 'ing-004');
    assert.equal(resolvesTo('Eggs'), 'ing-014');
    assert.equal(resolvesTo('  parmesan  '), 'ing-007');
  });
});

describe('ingredient resolver: keyword-only matches are rejected', () => {
  test('garlic powder is not garlic', () => {
    assert.equal(resolvesTo('garlic powder'), 'ing-010');
    assert.notEqual(resolvesTo('garlic powder'), resolvesTo('garlic'));
  });

  test('2% milk is not whole milk', () => {
    assert.equal(resolvesTo('whole milk'), 'ing-006');
    assert.equal(resolvesTo('2% milk'), 'ing-011');
  });

  test('a name that only shares a word with an ingredient does not resolve', () => {
    assert.equal(resolvesTo('milk'), 'unmatched');
    assert.equal(resolvesTo('garlic salt'), 'unmatched');
    assert.equal(resolvesTo('chicken'), 'unmatched');
    assert.equal(resolvesTo('almond milk'), 'unmatched');
    assert.equal(resolvesTo('peanut butter'), 'unmatched');
    assert.equal(resolvesTo('olive'), 'unmatched');
  });

  test('look-alikes are offered as suggestions, closest first, and never chosen', () => {
    const milk = resolver.resolve('milk');
    assert.equal(milk.ingredient, null);
    assert.deepEqual(milk.suggestions.map((item) => item.name), ['reduced-fat milk', 'whole milk']);

    const peanutButter = resolver.resolve('peanut butter');
    assert.equal(peanutButter.ingredient, null);
    assert.deepEqual(peanutButter.suggestions, [{ id: 'ing-008', name: 'butter' }]);
  });

  test('at most three suggestions', () => {
    const many = createIngredientResolver(
      ['red', 'green', 'yellow', 'orange', 'purple'].map((color, index) => ({ id: `p${index}`, name: `${color} pepper` })),
    );
    assert.equal(many.resolve('pepper').suggestions.length, 3);
  });

  test('a name with nothing in common has no suggestions', () => {
    assert.deepEqual(resolver.resolve('saffron'), { status: 'unmatched', ingredient: null, method: null, suggestions: [] });
  });
});

describe('ingredient resolver: descriptive words', () => {
  test('size and preparation words in front of a known name are removed', () => {
    for (const name of ['large eggs', 'chopped garlic', 'grated parmesan', 'fresh garlic', 'melted butter', 'large fresh eggs']) {
      const result = resolver.resolve(name);
      assert.equal(result.status, 'matched', name);
    }
    assert.equal(resolver.resolve('large eggs').method, 'descriptor_removed');
    assert.equal(resolver.resolve('large eggs').ingredient.id, 'ing-014');
  });

  test('the catalog is asked first, so a listed name keeps its descriptor', () => {
    const catalog = createIngredientResolver([
      { id: 'fresh', name: 'tomato' },
      { id: 'canned', name: 'crushed tomatoes' },
    ]);

    assert.equal(catalog.resolve('crushed tomatoes').ingredient.id, 'canned');
    assert.equal(catalog.resolve('crushed tomatoes').method, 'exact');
    assert.equal(catalog.resolve('chopped tomatoes').ingredient.id, 'fresh');
  });

  test('words that change what the ingredient is are never removed', () => {
    const catalog = createIngredientResolver([
      { id: 'beef', name: 'beef' },
      { id: 'oregano', name: 'oregano' },
      { id: 'milk', name: 'whole milk' },
    ]);

    assert.equal(catalog.resolve('ground beef').status, 'unmatched');
    assert.equal(catalog.resolve('dried oregano').status, 'unmatched');
    assert.equal(catalog.resolve('skim milk').status, 'unmatched');
  });

  test('a descriptor alone is not stripped to nothing', () => {
    assert.equal(resolver.resolve('chopped').status, 'unmatched');
    assert.equal(resolver.resolve('').status, 'unmatched');
  });
});

describe('ingredient resolver: an ambiguous catalog', () => {
  const catalog = createIngredientResolver([
    { id: 'bell', name: 'bell pepper', aliases: ['pepper'] },
    { id: 'black', name: 'black pepper', aliases: ['pepper'] },
  ]);

  test('a name claimed by two ingredients resolves to neither', () => {
    const result = catalog.resolve('pepper');

    assert.equal(result.status, 'ambiguous');
    assert.equal(result.ingredient, null);
    assert.deepEqual(result.suggestions.map((item) => item.id), ['bell', 'black']);
  });

  test('their unambiguous names still resolve', () => {
    assert.equal(catalog.resolve('black pepper').ingredient.id, 'black');
  });

  test('an ingredient repeating its own name as an alias is not ambiguous', () => {
    const repeated = createIngredientResolver([{ id: 'egg', name: 'egg', aliases: ['eggs', 'Egg'] }]);
    assert.equal(repeated.resolve('eggs').status, 'matched');
  });

  test('ingredients without aliases are accepted', () => {
    const bare = createIngredientResolver([{ id: 'rice', name: 'rice' }]);
    assert.equal(bare.resolve('rice').ingredient.id, 'rice');
  });
});
