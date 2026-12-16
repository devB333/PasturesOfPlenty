import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { createRepositories } from '../src/repositories/index.js';
import { createMockRecipeRepository } from '../src/repositories/mock/recipeRepository.js';
import { createMockProductRepository } from '../src/repositories/mock/productRepository.js';
import { normalizeUnit, unitDimension } from '../src/utils/units.js';
import { normalizeIngredientName } from '../src/utils/ingredientNames.js';

describe('createRepositories', () => {
  test('identifies itself as the mock implementation', () => {
    assert.equal(createRepositories().kind, 'mock');
  });

  test('each call returns independent state', async () => {
    const first = createRepositories();
    const second = createRepositories();

    await first.recipes.create({ title: 'Only in first' });

    assert.equal((await first.recipes.findAll()).length, 1);
    assert.equal((await second.recipes.findAll()).length, 0);
  });
});

describe('read-only catalog repositories', () => {
  const repositories = createRepositories();

  for (const name of ['products', 'ingredients', 'stores']) {
    describe(name, () => {
      test('findAll returns a non-empty list of items with unique ids', async () => {
        const items = await repositories[name].findAll();
        const ids = items.map((item) => item.id);

        assert.ok(items.length > 0);
        assert.equal(new Set(ids).size, ids.length);
      });

      test('findById returns the matching item', async () => {
        const [first] = await repositories[name].findAll();
        const found = await repositories[name].findById(first.id);

        assert.deepEqual(found, first);
      });

      test('findById returns null for an unknown id', async () => {
        assert.equal(await repositories[name].findById('no-such-id'), null);
      });

      test('mutating a result does not change stored data', async () => {
        const [first] = await repositories[name].findAll();
        const originalName = first.name;
        first.name = 'MUTATED';

        const reloaded = await repositories[name].findById(first.id);
        assert.equal(reloaded.name, originalName);
      });
    });
  }

  test('a repository can be seeded with custom data', async () => {
    const products = createMockProductRepository([{ id: 'x', name: 'Custom' }]);

    assert.deepEqual(await products.findAll(), [{ id: 'x', name: 'Custom' }]);
  });
});

describe('product repository: findByIngredientId', () => {
  const repositories = createRepositories();

  test('returns every product linked to the ingredient, and only those', async () => {
    const products = await repositories.products.findByIngredientId('ing-004');

    assert.ok(products.length > 1);
    assert.ok(products.every((product) => product.ingredientId === 'ing-004'));
  });

  test('returns an empty list for an ingredient with no products, or an unknown id', async () => {
    const products = createMockProductRepository([{ id: 'x', ingredientId: 'a' }]);

    assert.deepEqual(await products.findByIngredientId('b'), []);
    assert.deepEqual(await repositories.products.findByIngredientId('no-such-ingredient'), []);
  });

  test('mutating a result does not change stored data', async () => {
    const [first] = await repositories.products.findByIngredientId('ing-004');
    first.name = 'MUTATED';

    const [reloaded] = await repositories.products.findByIngredientId('ing-004');
    assert.notEqual(reloaded.name, 'MUTATED');
  });
});

describe('inventory repository', () => {
  const repositories = createRepositories();

  test('findByStoreId returns only that store\'s records', async () => {
    const records = await repositories.inventory.findByStoreId('store-001');

    assert.ok(records.length > 0);
    assert.ok(records.every((record) => record.storeId === 'store-001'));
  });

  test('findByStoreId returns an empty list for an unknown store', async () => {
    assert.deepEqual(await repositories.inventory.findByStoreId('no-such-store'), []);
  });

  test('every record is labeled as mock data', async () => {
    const stores = await repositories.stores.findAll();
    for (const store of stores) {
      const records = await repositories.inventory.findByStoreId(store.id);
      assert.ok(records.every((record) => record.source === 'mock'));
    }
  });
});

describe('mock data integrity', () => {
  test('every inventory record refers to a known store and product', async () => {
    const repositories = createRepositories();
    const stores = await repositories.stores.findAll();

    for (const store of stores) {
      const records = await repositories.inventory.findByStoreId(store.id);
      assert.ok(records.length > 0, `${store.id} has no inventory`);

      for (const record of records) {
        const product = await repositories.products.findById(record.productId);
        assert.ok(product, `${store.id} lists unknown product ${record.productId}`);
        assert.ok(record.price > 0);
        assert.ok(!Number.isNaN(Date.parse(record.observedAt)));
      }
    }
  });
});

describe('mock catalog integrity', () => {
  test('every product links to exactly one known ingredient', async () => {
    const repositories = createRepositories();

    for (const product of await repositories.products.findAll()) {
      assert.equal(typeof product.ingredientId, 'string', `${product.id} has no ingredientId`);
      const ingredient = await repositories.ingredients.findById(product.ingredientId);
      assert.ok(ingredient, `${product.id} links to unknown ingredient ${product.ingredientId}`);
    }
  });

  test('every product has a package size in a known unit', async () => {
    const repositories = createRepositories();

    for (const product of await repositories.products.findAll()) {
      assert.ok(product.packageQuantity > 0, product.id);
      assert.equal(normalizeUnit(product.packageUnit), product.packageUnit, `${product.id}: ${product.packageUnit}`);
    }
  });

  test('no name or alias is claimed by two ingredients', async () => {
    const ingredients = await createRepositories().ingredients.findAll();
    const owners = new Map();

    for (const ingredient of ingredients) {
      for (const name of new Set([ingredient.name, ...ingredient.aliases].map(normalizeIngredientName))) {
        assert.ok(!owners.has(name), `"${name}" is claimed by ${owners.get(name)} and ${ingredient.id}`);
        owners.set(name, ingredient.id);
      }
    }
  });

  test('conversion data, where present, is positive numbers keyed by known units', async () => {
    for (const { id, conversions } of await createRepositories().ingredients.findAll()) {
      assert.equal(typeof conversions, 'object', id);
      if (conversions.gramsPerMl !== undefined) assert.ok(conversions.gramsPerMl > 0, id);
      for (const [unit, grams] of Object.entries(conversions.gramsPerUnit ?? {})) {
        assert.ok(['count', 'portion'].includes(unitDimension(unit)), `${id}: ${unit}`);
        assert.ok(grams > 0, `${id}: ${unit}`);
      }
    }
  });
});

describe('recipe repository', () => {
  test('create assigns an id and a creation timestamp', async () => {
    const recipes = createMockRecipeRepository();
    const created = await recipes.create({ title: 'Alfredo', ingredients: [] });

    assert.equal(typeof created.id, 'string');
    assert.ok(created.id.length > 0);
    assert.ok(!Number.isNaN(Date.parse(created.createdAt)));
    assert.equal(created.title, 'Alfredo');
  });

  test('findById returns a created recipe, or null when unknown', async () => {
    const recipes = createMockRecipeRepository();
    const created = await recipes.create({ title: 'Alfredo' });

    assert.deepEqual(await recipes.findById(created.id), created);
    assert.equal(await recipes.findById('no-such-id'), null);
  });

  test('findAll returns recipes newest first', async () => {
    const recipes = createMockRecipeRepository();
    await recipes.create({ title: 'First' });
    await recipes.create({ title: 'Second' });

    const titles = (await recipes.findAll()).map((recipe) => recipe.title);
    assert.deepEqual(titles, ['Second', 'First']);
  });

  test('update replaces the given fields, keeps the rest, and stamps updatedAt', async () => {
    const recipes = createMockRecipeRepository();
    const created = await recipes.create({ title: 'Alfredo', text: 'original', ingredients: [{ name: 'garlic' }] });

    const updated = await recipes.update(created.id, { ingredients: [{ name: 'butter' }, { name: 'cream' }] });

    assert.equal(updated.id, created.id);
    assert.equal(updated.createdAt, created.createdAt);
    assert.equal(updated.title, 'Alfredo');
    assert.equal(updated.text, 'original');
    assert.deepEqual(updated.ingredients.map((line) => line.name), ['butter', 'cream']);
    assert.ok(!Number.isNaN(Date.parse(updated.updatedAt)));
    assert.deepEqual(await recipes.findById(created.id), updated);
  });

  test('update cannot change the id or creation time, and returns null for an unknown id', async () => {
    const recipes = createMockRecipeRepository();
    const created = await recipes.create({ title: 'Alfredo' });

    const updated = await recipes.update(created.id, { id: 'hijacked', createdAt: '1999-01-01T00:00:00.000Z', title: 'New' });

    assert.equal(updated.id, created.id);
    assert.equal(updated.createdAt, created.createdAt);
    assert.equal(updated.title, 'New');
    assert.equal(await recipes.findById('hijacked'), null);
    assert.equal(await recipes.update('no-such-id', { title: 'x' }), null);
  });

  test('remove deletes one recipe, and returns false for an unknown id', async () => {
    const recipes = createMockRecipeRepository();
    const first = await recipes.create({ title: 'First' });
    const second = await recipes.create({ title: 'Second' });

    assert.equal(await recipes.remove(first.id), true);
    assert.equal(await recipes.remove(first.id), false);
    assert.equal(await recipes.remove('no-such-id'), false);
    assert.deepEqual((await recipes.findAll()).map((recipe) => recipe.id), [second.id]);
  });

  test('later changes to the input object do not affect the stored recipe', async () => {
    const recipes = createMockRecipeRepository();
    const input = { title: 'Alfredo', ingredients: [{ name: 'garlic' }] };
    const created = await recipes.create(input);

    input.ingredients.push({ name: 'sneaky' });

    const stored = await recipes.findById(created.id);
    assert.equal(stored.ingredients.length, 1);
  });
});
