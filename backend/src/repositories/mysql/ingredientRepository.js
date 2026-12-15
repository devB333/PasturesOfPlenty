import { describeIngredient } from '../../reference/ingredientReference.js';
import { toId, toKey } from './db.js';

const COLUMNS = 'ingredient_id, name, description';

/**
 * The table holds a name and a description. Aliases, category, and unit
 * conversions come from the reference table in code, looked up by name.
 */
function toIngredient(row) {
  return {
    id: toId(row.ingredient_id),
    name: row.name,
    description: row.description ?? null,
    ...describeIngredient(row.name),
  };
}

/** Ingredients, read from the `Ingredients` table. */
export function createMysqlIngredientRepository(db) {
  return {
    async findAll() {
      const rows = await db.query(`SELECT ${COLUMNS} FROM Ingredients ORDER BY ingredient_id`);
      return rows.map(toIngredient);
    },

    async findById(id) {
      const key = toKey(id);
      if (key === null) return null;
      const rows = await db.query(`SELECT ${COLUMNS} FROM Ingredients WHERE ingredient_id = ?`, [key]);
      return rows.length > 0 ? toIngredient(rows[0]) : null;
    },
  };
}
