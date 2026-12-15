import { createDb } from './db.js';
import { createMysqlIngredientRepository } from './ingredientRepository.js';
import { createMysqlProductRepository } from './productRepository.js';
import { createMysqlStoreRepository } from './storeRepository.js';
import { createMysqlInventoryRepository } from './inventoryRepository.js';
import { createMysqlRecipeRepository } from './recipeRepository.js';
import { createMockIngestedRecordRepository } from '../mock/ingestedRecordRepository.js';

// The tables the application reads and writes, named as the schema names them.
export const TABLES = Object.freeze([
  'Ingredients',
  'Products',
  'ProductIngredients',
  'Retailers',
  'Stores',
  'Inventory',
  'Recipes',
  'RecipeIngredients',
]);

/**
 * The repositories backed by the MySQL database.
 *
 * @param {{ host: string, port: number, user: string, password: string, name: string }} database
 */
export function createMysqlRepositories(database) {
  const db = createDb(database);

  return Object.freeze({
    kind: 'mysql',
    products: createMysqlProductRepository(db),
    ingredients: createMysqlIngredientRepository(db),
    stores: createMysqlStoreRepository(db),
    inventory: createMysqlInventoryRepository(db),
    recipes: createMysqlRecipeRepository(db),
    // The schema has no table for raw ingestion records, so the ingestion
    // process keeps them in memory whichever data source the API uses.
    ingestedRecords: createMockIngestedRecordRepository(),

    /**
     * Confirms the database answers and has the expected tables, so a wrong
     * password or database name stops the server at startup with a clear
     * message instead of failing on the first request.
     */
    async ready() {
      const rows = await db.query(
        'SELECT table_name AS name FROM information_schema.tables WHERE table_schema = DATABASE()',
      );
      const present = new Set(rows.map((row) => row.name));
      const missing = TABLES.filter((table) => !present.has(table));
      if (missing.length > 0) {
        throw new Error(`Database "${database.name}" is missing table(s): ${missing.join(', ')}.`);
      }
    },

    close: () => db.close(),
  });
}
