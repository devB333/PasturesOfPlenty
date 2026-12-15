import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { createRepositories } from '../src/repositories/index.js';
import { createProductMatchingService } from '../src/services/productMatching.service.js';
import { createIngredientResolver } from '../src/services/ingredientResolver.js';

const repositories = createRepositories();
const matching = createProductMatchingService({ repositories });
const resolver = createIngredientResolver(await repositories.ingredients.findAll());

/** Resolves a recipe name and returns its candidate products for the given need. */
async function productsFor(name, quantity = null, unit = null) {
  const { ingredient } = resolver.resolve(name);
  assert.ok(ingredient, `"${name}" did not resolve`);
  return matching.findProductsFor(ingredient, { quantity, unit });
}

const names = (products) => products.map((product) => product.name);
const packagesById = (products) => Object.fromEntries(products.map((product) => [product.id, product.purchase.packages]));

describe('product matching: the link decides', () => {
  test('returns every product linked to the ingredient, across brands and sizes', async () => {
    const products = await productsFor('whole milk');

    assert.deepEqual(products.map((product) => product.id), ['prod-012', 'prod-013']);
    assert.ok(products.every((product) => product.ingredientId === 'ing-006'));
  });

  test('garlic does not offer garlic powder', async () => {
    assert.deepEqual(names(await productsFor('garlic')), ['Garlic Bulb', 'Minced Garlic in Water']);
  });

  test('garlic powder offers only garlic powder', async () => {
    assert.deepEqual(names(await productsFor('garlic powder')), ['Garlic Powder']);
  });

  test('whole milk does not offer 2% milk, and the reverse', async () => {
    assert.ok(!names(await productsFor('whole milk')).includes('2% Reduced Fat Milk'));
    assert.deepEqual(names(await productsFor('2% milk')), ['2% Reduced Fat Milk']);
  });

  test('an ingredient with no linked products yields an empty list', async () => {
    assert.deepEqual(await matching.findProductsFor({ id: 'ing-without-products' }, { quantity: 1, unit: 'cup' }), []);
  });

  test('products keep their own fields and gain `purchase`', async () => {
    const [product] = await productsFor('fettuccine', 500, 'g');

    assert.equal(product.id, 'prod-003');
    assert.equal(product.brand, 'Pasta Placeholder');
    assert.deepEqual(product.purchase, {
      packages: 2,
      estimated: false,
      basis: 'calculated',
      required: { quantity: 500, unit: 'g' },
    });
  });
});

describe('product matching: package counts per product', () => {
  test('different package sizes need different counts', async () => {
    // 750 g of chicken: two 450 g packs, or one 1 kg family pack.
    assert.deepEqual(packagesById(await productsFor('chicken breast', 750, 'g')), { 'prod-001': 2, 'prod-002': 1 });
  });

  test('a recipe in cups against packages in ml and litres', async () => {
    // 6 cups is about 1.42 l.
    assert.deepEqual(packagesById(await productsFor('whole milk', 6, 'cup')), { 'prod-012': 2, 'prod-013': 1 });
  });

  test('a recipe in cups against packages by weight uses the ingredient density', async () => {
    // 5 cups of flour is about 700 g.
    assert.deepEqual(packagesById(await productsFor('flour', 5, 'cup')), { 'prod-010': 2, 'prod-011': 1 });
  });

  test('cloves against a bulb and against a jar by weight', async () => {
    // 12 cloves is about 60 g: two bulbs (10 cloves each), or one 128 g jar.
    assert.deepEqual(packagesById(await productsFor('garlic', 12, 'clove')), { 'prod-007': 2, 'prod-008': 1 });
  });

  test('whole items against a package by weight', async () => {
    // Four chicken breasts at about 225 g each is 900 g.
    assert.deepEqual(packagesById(await productsFor('chicken breast', 4)), { 'prod-001': 2, 'prod-002': 1 });
  });

  test('whole items against a package by count', async () => {
    assert.deepEqual(packagesById(await productsFor('eggs', 14)), { 'prod-020': 2 });
  });

  test('sticks of butter against a package by weight', async () => {
    // Five sticks is 565 g; the package is 454 g.
    assert.deepEqual(packagesById(await productsFor('butter', 5, 'stick')), { 'prod-016': 2 });
  });

  test('an unspecified quantity is an estimate of one package, not a rejection', async () => {
    const [salt] = await productsFor('salt');

    assert.deepEqual(salt.purchase, { packages: 1, estimated: true, basis: 'quantity_unspecified', required: null });
  });

  test('a product is kept, flagged, when its package cannot be compared with the recipe', async () => {
    // Fettuccine has no density, so cups of it cannot be turned into grams.
    const products = await productsFor('fettuccine', 2, 'cup');

    assert.equal(products.length, 2);
    for (const product of products) {
      assert.deepEqual(product.purchase, { packages: 1, estimated: true, basis: 'units_not_convertible', required: null });
    }
  });
});
