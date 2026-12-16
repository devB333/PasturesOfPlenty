import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { createDb } from '../../src/repositories/mysql/db.js';
import { createMysqlRepositories } from '../../src/repositories/mysql/index.js';
import { createRepositories } from '../../src/repositories/index.js';
import { loadConfig } from '../../src/config.js';
import { seedMockData } from '../../scripts/seedMockData.js';
import { resetSchema, testSettings } from './helpers.js';

const NOT_IDS = ['abc', '12abc', '0', '-1', '1.5', ' 1', '99999999999', ''];

describe('MySQL repositories', { skip: testSettings.skip }, () => {
  let db;
  let repositories;
  const mock = createRepositories();

  /** The database key of a seeded row, by name. */
  const keyOf = async (table, column, name) => {
    const [row] = await db.query(`SELECT ${column} AS id FROM \`${table}\` WHERE name = ?`, [name]);
    return String(row.id);
  };

  before(async () => {
    db = createDb(testSettings.database);
    await resetSchema(db);
    await seedMockData(db);
    repositories = createMysqlRepositories(testSettings.database);
  });

  after(async () => {
    await repositories?.close();
    await db?.close();
  });

  describe('selection and startup', () => {
    test('createRepositories returns them when the data source is mysql', async () => {
      const { database } = testSettings;
      const config = loadConfig({
        DATA_SOURCE: 'mysql',
        DB_HOST: database.host,
        DB_PORT: String(database.port),
        DB_USER: database.user,
        DB_PASSWORD: database.password,
        DB_NAME: database.name,
      });
      const chosen = createRepositories(config);

      assert.equal(chosen.kind, 'mysql');
      assert.equal(chosen.demoLocation, undefined);
      await chosen.ready();
      await chosen.close();
    });

    test('ready() rejects with a clear reason when the password is wrong', async () => {
      const wrong = createMysqlRepositories({ ...testSettings.database, password: 'not-the-password' });
      await assert.rejects(wrong.ready(), { code: 'DATABASE_UNAVAILABLE' });
      await wrong.close();
    });

    test('the seed refuses to run on a database that already has data', async () => {
      await assert.rejects(seedMockData(db), /already has 14 row\(s\)/);
    });
  });

  describe('ingredients', () => {
    test('findAll returns every row, with aliases and conversions from the reference table', async () => {
      const ingredients = await repositories.ingredients.findAll();
      const expected = await mock.ingredients.findAll();

      assert.equal(ingredients.length, expected.length);
      const strip = ({ id: _id, description: _description, ...rest }) => rest;
      assert.deepEqual(ingredients.map(strip), expected.map(strip));
      assert.ok(ingredients.every((ingredient) => /^\d+$/.test(ingredient.id)));
    });

    test('an ingredient the reference table does not know still works, without aliases', async () => {
      const result = await db.query('INSERT INTO Ingredients (name, description) VALUES (?, ?)', ['Saffron', 'A spice.']);
      const found = await repositories.ingredients.findById(String(result.insertId));

      assert.deepEqual(found, {
        id: String(result.insertId),
        name: 'Saffron',
        description: 'A spice.',
        aliases: [],
        category: null,
        conversions: {},
      });
      await db.query('DELETE FROM Ingredients WHERE ingredient_id = ?', [result.insertId]);
    });

    test('the reference table is found whatever the capitalization in the database', async () => {
      const id = await keyOf('Ingredients', 'ingredient_id', 'whole milk');
      await db.query('UPDATE Ingredients SET name = ? WHERE ingredient_id = ?', ['Whole Milk', id]);
      const found = await repositories.ingredients.findById(id);
      await db.query('UPDATE Ingredients SET name = ? WHERE ingredient_id = ?', ['whole milk', id]);

      assert.equal(found.name, 'Whole Milk');
      assert.deepEqual(found.aliases, ['full-fat milk', 'full cream milk']);
      assert.deepEqual(found.conversions, { gramsPerMl: 1.03 });
    });

    test('findById returns null for an unknown id and for text that is not an id', async () => {
      assert.equal(await repositories.ingredients.findById('999999'), null);
      for (const id of NOT_IDS) assert.equal(await repositories.ingredients.findById(id), null, `id "${id}"`);
    });
  });

  describe('products', () => {
    test('findAll returns every product in the application shape', async () => {
      const products = await repositories.products.findAll();
      const expected = await mock.products.findAll();

      assert.equal(products.length, expected.length);
      const strip = ({ id: _id, ingredientId: _ingredientId, imageUrl: _imageUrl, category: _category, ...rest }) => rest;
      assert.deepEqual(products.map(strip), expected.map(strip));
      assert.ok(products.every((product) => typeof product.packageQuantity === 'number'));
    });

    test('a product takes the category of its ingredient, the table having none', async () => {
      const products = await repositories.products.findAll();
      const category = (name) => products.find((product) => product.name === name).category;

      assert.equal(category('Garlic Bulb'), 'produce');
      // Linked to garlic, so it is produce here; the mock data calls it a condiment.
      assert.equal(category('Minced Garlic in Water'), 'produce');
      assert.equal(category('Garlic Powder'), 'spices');
    });

    test('findByIngredientId returns the linked products only', async () => {
      const garlic = await keyOf('Ingredients', 'ingredient_id', 'garlic');
      const [mockGarlic] = (await mock.ingredients.findAll()).filter((ingredient) => ingredient.name === 'garlic');

      const products = await repositories.products.findByIngredientId(garlic);
      const expected = await mock.products.findByIngredientId(mockGarlic.id);

      assert.deepEqual(
        products.map((product) => product.name),
        expected.map((product) => product.name),
      );
      assert.ok(products.every((product) => product.ingredientId === garlic));
      assert.ok(!products.some((product) => /powder/i.test(product.name)));
    });

    test('findByIngredientId is empty for an unknown id and for text that is not an id', async () => {
      assert.deepEqual(await repositories.products.findByIngredientId('999999'), []);
      for (const id of NOT_IDS) assert.deepEqual(await repositories.products.findByIngredientId(id), []);
    });

    test('findById returns one product, or null', async () => {
      const [first] = await repositories.products.findAll();
      assert.deepEqual(await repositories.products.findById(first.id), first);
      assert.equal(await repositories.products.findById('999999'), null);
      for (const id of NOT_IDS) assert.equal(await repositories.products.findById(id), null);
    });

    test('a product with no link, no package size, and an unfamiliar unit is still returned', async () => {
      const result = await db.query(
        'INSERT INTO Products (gtin, name, package_quantity, package_unit) VALUES (?, ?, ?, ?), (?, ?, ?, ?)',
        ['00000000009991', 'Unlinked Thing', null, null, '00000000009992', 'Boxed Thing', 2, 'Ounces'],
      );
      const unlinked = await repositories.products.findById(String(result.insertId));
      const boxed = await repositories.products.findById(String(result.insertId + 1));
      await db.query('DELETE FROM Products WHERE product_id IN (?, ?)', [result.insertId, result.insertId + 1]);

      assert.equal(unlinked.ingredientId, null);
      assert.equal(unlinked.category, null);
      assert.equal(unlinked.packageQuantity, null);
      assert.equal(unlinked.packageUnit, null);
      assert.equal(unlinked.brand, null);
      assert.equal(boxed.packageUnit, 'oz');
    });

    test('a product linked to two ingredients is listed once, and found under each', async () => {
      const garlic = await keyOf('Ingredients', 'ingredient_id', 'garlic');
      const salt = await keyOf('Ingredients', 'ingredient_id', 'salt');
      const result = await db.query('INSERT INTO Products (gtin, name) VALUES (?, ?)', ['00000000009993', 'Garlic Salt']);
      await db.query('INSERT INTO ProductIngredients (product_id, ingredient_id) VALUES (?, ?), (?, ?)', [
        result.insertId, garlic, result.insertId, salt,
      ]);

      const all = await repositories.products.findAll();
      const underGarlic = await repositories.products.findByIngredientId(garlic);
      const underSalt = await repositories.products.findByIngredientId(salt);
      await db.query('DELETE FROM Products WHERE product_id = ?', [result.insertId]);

      assert.equal(all.filter((product) => product.name === 'Garlic Salt').length, 1);
      assert.equal(underGarlic.find((product) => product.name === 'Garlic Salt').ingredientId, garlic);
      assert.equal(underSalt.find((product) => product.name === 'Garlic Salt').ingredientId, salt);
    });
  });

  describe('stores', () => {
    test('findAll builds the name and address from the retailer and the address columns', async () => {
      const stores = await repositories.stores.findAll();
      const expected = await mock.stores.findAll();

      assert.equal(stores.length, expected.length);
      assert.deepEqual(
        stores.map(({ latitude, longitude, retailer }) => ({ latitude, longitude, retailer })),
        expected.map(({ latitude, longitude, retailer }) => ({ latitude, longitude, retailer })),
      );
      assert.equal(stores[0].name, 'Mock Mart Mockville');
      assert.equal(stores[0].address, '100 Example Ave, Mockville, OH');
    });

    test('the postal code is part of the address when there is one', async () => {
      const [first] = await repositories.stores.findAll();
      await db.query('UPDATE Stores SET postal_code = ? WHERE store_id = ?', ['43215', first.id]);
      const found = await repositories.stores.findById(first.id);
      await db.query('UPDATE Stores SET postal_code = NULL WHERE store_id = ?', [first.id]);

      assert.equal(found.address, '100 Example Ave, Mockville, OH 43215');
    });

    test('findById returns null for an unknown id and for text that is not an id', async () => {
      assert.equal(await repositories.stores.findById('999999'), null);
      for (const id of NOT_IDS) assert.equal(await repositories.stores.findById(id), null);
    });
  });

  describe('inventory', () => {
    test('findByStoreId returns that store\'s records in the application shape', async () => {
      const [store] = await repositories.stores.findAll();
      const [mockStore] = await mock.stores.findAll();

      const records = await repositories.inventory.findByStoreId(store.id);
      const expected = await mock.inventory.findByStoreId(mockStore.id);

      assert.equal(records.length, expected.length);
      assert.deepEqual(
        records.map(({ price, available, stockQuantity, source, currency }) => ({ price, available, stockQuantity, source, currency })),
        expected.map(({ price, available, stockQuantity, source, currency }) => ({ price, available, stockQuantity, source, currency })),
      );
      assert.ok(records.every((record) => record.storeId === store.id && record.availability === 'in_stock'));
      // DATETIME keeps whole seconds.
      const drift = Math.abs(new Date(records[0].observedAt) - new Date(expected[0].observedAt));
      assert.ok(drift <= 1000, `observedAt differs by ${drift} ms`);
    });

    test('availability: only out_of_stock makes a product unavailable', async () => {
      const [store] = await repositories.stores.findAll();
      const before = await repositories.inventory.findByStoreId(store.id);
      const [a, b, c, d] = before.map((record) => record.productId);

      await db.query("UPDATE Inventory SET availability = 'unknown' WHERE store_id = ? AND product_id = ?", [store.id, a]);
      await db.query("UPDATE Inventory SET availability = 'low_stock' WHERE store_id = ? AND product_id = ?", [store.id, b]);
      await db.query("UPDATE Inventory SET availability = 'out_of_stock' WHERE store_id = ? AND product_id = ?", [store.id, c]);
      await db.query('UPDATE Inventory SET price = NULL WHERE store_id = ? AND product_id = ?', [store.id, d]);

      const records = await repositories.inventory.findByStoreId(store.id);
      const of = (productId) => records.find((record) => record.productId === productId);

      await db.query("UPDATE Inventory SET availability = 'in_stock' WHERE store_id = ?", [store.id]);
      await db.query('UPDATE Inventory SET price = ? WHERE store_id = ? AND product_id = ?', [before[3].price, store.id, d]);

      assert.deepEqual([of(a).availability, of(a).available], ['unknown', true]);
      assert.deepEqual([of(b).availability, of(b).available], ['low_stock', true]);
      assert.deepEqual([of(c).availability, of(c).available], ['out_of_stock', false]);
      assert.equal(of(d).price, null);
    });

    test('findByStoreId is empty for an unknown store and for text that is not an id', async () => {
      assert.deepEqual(await repositories.inventory.findByStoreId('999999'), []);
      for (const id of NOT_IDS) assert.deepEqual(await repositories.inventory.findByStoreId(id), []);
    });
  });

  describe('recipes', () => {
    let garlic;
    let flour;

    const line = (fields) => ({
      raw: null, quantity: null, quantityMax: null, unit: null, preparation: null, optional: false,
      ingredientId: null, matchMethod: null, ...fields,
    });

    before(async () => {
      garlic = await keyOf('Ingredients', 'ingredient_id', 'garlic');
      flour = await keyOf('Ingredients', 'ingredient_id', 'all-purpose flour');
    });

    test('create stores the recipe and its linked lines, and returns it with an id', async () => {
      const created = await repositories.recipes.create({
        title: 'Stored',
        source: 'text',
        text: '2-3 cloves garlic, minced\n1 1/3 cups flour',
        skippedLines: [{ line: 3, text: 'Mix.' }],
        ingredients: [
          line({ raw: '2-3 cloves garlic, minced', quantity: 2, quantityMax: 3, unit: 'clove', name: 'garlic', preparation: 'minced', ingredientId: garlic, matchMethod: 'exact' }),
          line({ raw: '1 1/3 cups flour', quantity: 4 / 3, unit: 'cup', name: 'flour', optional: true, ingredientId: flour, matchMethod: 'exact' }),
        ],
      });

      assert.match(created.id, /^\d+$/);
      assert.equal(created.title, 'Stored');
      assert.ok(!Number.isNaN(Date.parse(created.createdAt)));
      assert.ok(Math.abs(Date.now() - Date.parse(created.createdAt)) < 60_000, 'createdAt is read as UTC');

      const rows = await db.query('SELECT * FROM RecipeIngredients WHERE recipe_id = ? ORDER BY recipe_ingredient_id', [created.id]);
      assert.deepEqual(
        rows.map(({ ingredient_id, quantity, unit, preparation_notes, is_optional }) => [String(ingredient_id), quantity, unit, preparation_notes, is_optional]),
        [
          // A range is stored as its upper end.
          [garlic, 3, 'clove', 'minced', 0],
          [flour, 1.333, 'cup', null, 1],
        ],
      );
      const [recipeRow] = await db.query('SELECT * FROM Recipes WHERE recipe_id = ?', [created.id]);
      assert.equal(recipeRow.name, 'Stored');
      assert.equal(recipeRow.instructions, null);
    });

    test('a stored line reads back under its ingredient name, with the link kept', async () => {
      const created = await repositories.recipes.create({
        title: 'Read back',
        ingredients: [line({ quantity: 2, unit: 'cup', name: 'flour', ingredientId: flour, matchMethod: 'exact' })],
      });
      const found = await repositories.recipes.findById(created.id);

      assert.deepEqual(found.ingredients, [
        line({ quantity: 2, unit: 'cup', name: 'all-purpose flour', ingredientId: flour, matchMethod: 'selected' }),
      ]);
      assert.deepEqual(found, created);
    });

    test('lines that match no ingredient are kept for the session, in their place', async () => {
      const milk = line({ raw: '1 cup milk', quantity: 1, unit: 'cup', name: 'milk' });
      const mystery = line({ name: 'unobtainium' });
      const created = await repositories.recipes.create({
        title: 'Partly matched',
        source: 'text',
        text: 'original text',
        skippedLines: [{ line: 9, text: 'Stir.' }],
        ingredients: [
          milk,
          line({ quantity: 1, name: 'garlic', ingredientId: garlic, matchMethod: 'exact' }),
          mystery,
          line({ quantity: 2, unit: 'cup', name: 'flour', ingredientId: flour, matchMethod: 'exact' }),
        ],
      });

      const found = await repositories.recipes.findById(created.id);
      assert.deepEqual(found.ingredients.map((item) => item.name), ['milk', 'garlic', 'unobtainium', 'all-purpose flour']);
      assert.deepEqual(found.ingredients[0], milk);
      assert.equal(found.text, 'original text');
      assert.equal(found.source, 'text');
      assert.deepEqual(found.skippedLines, [{ line: 9, text: 'Stir.' }]);

      const [{ count }] = await db.query('SELECT COUNT(*) AS count FROM RecipeIngredients WHERE recipe_id = ?', [created.id]);
      assert.equal(count, 2);

      // A second set of repositories is what a restarted server would have.
      const restarted = createMysqlRepositories(testSettings.database);
      const afterRestart = await restarted.recipes.findById(created.id);
      await restarted.close();

      assert.deepEqual(afterRestart.ingredients.map((item) => item.name), ['garlic', 'all-purpose flour']);
      assert.equal(afterRestart.title, 'Partly matched');
      assert.equal(afterRestart.createdAt, found.createdAt);
      assert.equal(afterRestart.text, null);
      assert.deepEqual(afterRestart.skippedLines, []);
    });

    test('update replaces the title and the lines, and sets updatedAt', async () => {
      const created = await repositories.recipes.create({
        title: 'Before',
        ingredients: [line({ quantity: 1, name: 'garlic', ingredientId: garlic, matchMethod: 'exact' }), line({ name: 'milk' })],
      });
      assert.equal(created.updatedAt, undefined);

      const updated = await repositories.recipes.update(created.id, {
        title: 'After',
        ingredients: [line({ quantity: 5, unit: 'cup', name: 'flour', ingredientId: flour, matchMethod: 'selected' })],
      });

      assert.equal(updated.title, 'After');
      assert.equal(updated.createdAt, created.createdAt);
      assert.ok(!Number.isNaN(Date.parse(updated.updatedAt)));
      assert.deepEqual(updated.ingredients, [
        line({ quantity: 5, unit: 'cup', name: 'all-purpose flour', ingredientId: flour, matchMethod: 'selected' }),
      ]);
      assert.deepEqual(await repositories.recipes.findById(created.id), updated);
    });

    test('update changes only the fields it is given', async () => {
      const created = await repositories.recipes.create({
        title: 'Keep my lines',
        ingredients: [line({ quantity: 1, name: 'garlic', ingredientId: garlic, matchMethod: 'exact' })],
      });
      const updated = await repositories.recipes.update(created.id, { title: 'Renamed' });

      assert.equal(updated.title, 'Renamed');
      assert.deepEqual(updated.ingredients, created.ingredients);
    });

    test('a failed update changes nothing', async () => {
      const created = await repositories.recipes.create({
        title: 'Unchanged',
        ingredients: [line({ quantity: 1, name: 'garlic', ingredientId: garlic, matchMethod: 'exact' })],
      });

      // The second line points at an ingredient that does not exist, which the
      // foreign key refuses after the old rows were already deleted.
      await assert.rejects(
        repositories.recipes.update(created.id, {
          title: 'Changed',
          ingredients: [
            line({ quantity: 2, name: 'flour', ingredientId: flour, matchMethod: 'exact' }),
            line({ quantity: 1, name: 'ghost', ingredientId: '999999', matchMethod: 'selected' }),
          ],
        }),
      );

      assert.deepEqual(await repositories.recipes.findById(created.id), created);
    });

    test('remove deletes the recipe and its lines, and leaves other recipes and the catalog alone', async () => {
      const lines = [line({ quantity: 1, name: 'garlic', ingredientId: garlic, matchMethod: 'exact' }), line({ name: 'milk' })];
      const doomed = await repositories.recipes.create({ title: 'Doomed', ingredients: lines });
      const kept = await repositories.recipes.create({ title: 'Kept', ingredients: lines });
      const lineCount = async (id) =>
        (await db.query('SELECT COUNT(*) AS count FROM RecipeIngredients WHERE recipe_id = ?', [id]))[0].count;
      assert.equal(await lineCount(doomed.id), 1);

      assert.equal(await repositories.recipes.remove(doomed.id), true);

      assert.equal(await repositories.recipes.findById(doomed.id), null);
      assert.equal(await lineCount(doomed.id), 0);
      assert.deepEqual(await repositories.recipes.findById(kept.id), kept);
      assert.equal((await repositories.ingredients.findById(garlic)).name, 'garlic');
      assert.equal(await repositories.recipes.remove(doomed.id), false);
    });

    test('remove returns false for an unknown id and for text that is not an id', async () => {
      for (const id of ['999999', ...NOT_IDS]) {
        assert.equal(await repositories.recipes.remove(id), false, `id "${id}"`);
      }
    });

    test('unknown ids: findById and update return null', async () => {
      assert.equal(await repositories.recipes.findById('999999'), null);
      assert.equal(await repositories.recipes.update('999999', { title: 'x' }), null);
      for (const id of [...NOT_IDS, 'c0ffee00-0000-4000-8000-000000000000']) {
        assert.equal(await repositories.recipes.findById(id), null, `id "${id}"`);
        assert.equal(await repositories.recipes.update(id, { title: 'x' }), null, `id "${id}"`);
      }
    });

    test('findAll returns every recipe, newest first, with its lines', async () => {
      const older = await repositories.recipes.create({ title: 'Older' });
      const newer = await repositories.recipes.create({
        title: 'Newer',
        ingredients: [line({ quantity: 1, name: 'garlic', ingredientId: garlic, matchMethod: 'exact' }), line({ name: 'milk' })],
      });

      const all = await repositories.recipes.findAll();
      const [{ count }] = await db.query('SELECT COUNT(*) AS count FROM Recipes');

      assert.equal(all.length, count);
      assert.deepEqual(all.slice(0, 2).map((recipe) => recipe.id), [newer.id, older.id]);
      assert.equal(all[0].ingredients.length, 2);
      assert.deepEqual(all[1].ingredients, []);
    });

    test('a recipe written by hand in the database is read like any other', async () => {
      const result = await db.query('INSERT INTO Recipes (name, descriptoin, servings) VALUES (?, ?, ?)', ['By hand', 'From DBeaver', 4]);
      await db.query(
        'INSERT INTO RecipeIngredients (recipe_id, ingredient_id, quantity, unit, is_optional) VALUES (?, ?, ?, ?, ?), (?, ?, ?, ?, ?)',
        [result.insertId, flour, 2.5, 'cup', 0, result.insertId, garlic, null, null, 1],
      );

      const found = await repositories.recipes.findById(String(result.insertId));

      assert.equal(found.title, 'By hand');
      assert.deepEqual(found.ingredients, [
        line({ quantity: 2.5, unit: 'cup', name: 'all-purpose flour', ingredientId: flour, matchMethod: 'selected' }),
        line({ name: 'garlic', optional: true, ingredientId: garlic, matchMethod: 'selected' }),
      ]);
    });
  });
});
