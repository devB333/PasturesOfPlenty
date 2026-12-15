// Fills an EMPTY database with the application's mock data, so the app can be
// run against MySQL before real data exists.
//
//   npm run db:seed        (uses the DB_* settings in backend/.env)
//
// Everything it inserts is MOCK DATA: invented stores, brands, and prices.
// Inventory rows are written with source 'mock'. It refuses to run if any
// catalog, store, or inventory table already has rows, and it never deletes
// or changes anything.

import { pathToFileURL } from 'node:url';
import { mockIngredients } from '../mocks/ingredients.js';
import { mockProducts } from '../mocks/products.js';
import { mockStores } from '../mocks/stores.js';
import { mockInventory } from '../mocks/inventory.js';

const SEEDED_TABLES = ['Ingredients', 'Products', 'ProductIngredients', 'Retailers', 'Stores', 'Inventory'];

// The mock stores are placed around Columbus, Ohio (ZIP 43215).
const MOCK_STATE = 'OH';

/**
 * @param {{ query: Function, transaction: Function }} db From repositories/mysql/db.js.
 * @returns {Promise<Record<string, number>>} rows inserted, per table
 */
export async function seedMockData(db) {
  for (const table of SEEDED_TABLES) {
    const [{ count }] = await db.query(`SELECT COUNT(*) AS count FROM \`${table}\``);
    if (count > 0) {
      throw new Error(`Table ${table} already has ${count} row(s). The seed only fills an empty database.`);
    }
  }

  return db.transaction(async (tx) => {
    // Mock id -> the key the database assigned.
    const ingredientKeys = new Map();
    for (const ingredient of mockIngredients) {
      const result = await tx.query('INSERT INTO Ingredients (name) VALUES (?)', [ingredient.name]);
      ingredientKeys.set(ingredient.id, result.insertId);
    }

    const productKeys = new Map();
    for (const product of mockProducts) {
      const result = await tx.query(
        `INSERT INTO Products (gtin, name, brand, description, package_quantity, package_unit)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [product.upc, product.name, product.brand, product.description, product.packageQuantity, product.packageUnit],
      );
      productKeys.set(product.id, result.insertId);
      await tx.query('INSERT INTO ProductIngredients (product_id, ingredient_id) VALUES (?, ?)', [
        result.insertId,
        ingredientKeys.get(product.ingredientId),
      ]);
    }

    const retailerKeys = new Map();
    const storeKeys = new Map();
    for (const store of mockStores) {
      if (!retailerKeys.has(store.retailer)) {
        const result = await tx.query('INSERT INTO Retailers (name) VALUES (?)', [store.retailer]);
        retailerKeys.set(store.retailer, result.insertId);
      }
      // Mock addresses are written "street, city".
      const [street, city] = store.address.split(', ');
      const result = await tx.query(
        `INSERT INTO Stores (retailer_id, adress, city, state, latitude, longitude)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [retailerKeys.get(store.retailer), street, city, MOCK_STATE, store.latitude, store.longitude],
      );
      storeKeys.set(store.id, result.insertId);
    }

    for (const record of mockInventory) {
      await tx.query(
        `INSERT INTO Inventory (store_id, product_id, price, availability, stock_quantity, last_checked, source)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [
          storeKeys.get(record.storeId),
          productKeys.get(record.productId),
          record.price,
          record.available ? 'in_stock' : 'out_of_stock',
          record.stockQuantity,
          new Date(record.observedAt),
          record.source,
        ],
      );
    }

    return {
      Ingredients: ingredientKeys.size,
      Products: productKeys.size,
      ProductIngredients: productKeys.size,
      Retailers: retailerKeys.size,
      Stores: storeKeys.size,
      Inventory: mockInventory.length,
    };
  });
}

// Run from the command line.
if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const { loadConfig } = await import('../src/config.js');
  const { createDb } = await import('../src/repositories/mysql/db.js');

  let db;
  try {
    const config = loadConfig({ ...process.env, DATA_SOURCE: 'mysql' });
    db = createDb(config.database);
    const inserted = await seedMockData(db);
    console.log(`[seed] MOCK DATA inserted into "${config.database.name}":`);
    for (const [table, count] of Object.entries(inserted)) console.log(`[seed]   ${table}: ${count}`);
  } catch (err) {
    console.error(`[seed] nothing was inserted: ${err.message}`);
    process.exitCode = 1;
  } finally {
    await db?.close().catch(() => {});
  }
}
