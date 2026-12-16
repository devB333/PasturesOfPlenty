import { toId, toKey } from './db.js';

// Recipes, stored in `Recipes` and `RecipeIngredients`.
//
// WHAT THE TABLES HOLD. A recipe's name and creation time, and one row per
// ingredient line that is linked to a catalog ingredient: the ingredient, a
// quantity, a unit, preparation notes, and whether it is optional.
//
// WHAT THEY CANNOT HOLD, and what happens to it:
//
//   - A line that matched no ingredient ("milk", when the catalog has whole
//     milk and reduced-fat milk). RecipeIngredients.ingredient_id is NOT
//     NULL, so there is no row to put it in.
//   - The recipe's original text, the lines the parser skipped, and the time
//     of the last edit. There are no columns for them.
//
//   These are kept in this process's memory (`session` below), so a recipe
//   reads back complete for as long as the server runs. After a restart only
//   what the tables hold comes back.
//
//   - The name as the recipe wrote it ("flour") and the low end of a range
//     ("2-3 cloves"). A stored line reads back under its ingredient's name
//     ("all-purpose flour") with the amount to shop for (3), which is the
//     upper end, so the shopper is not left short.
//
// `descriptoin`, `instructions`, and `servings` are left NULL: the
// application does not collect them.

const NAME_LENGTH = 255;
const NOTES_LENGTH = 255;
const DEFAULT_NAME = 'Untitled recipe';

const LINE_COLUMNS = `
  ri.recipe_id, ri.ingredient_id, ri.quantity, ri.unit, ri.preparation_notes, ri.is_optional,
  i.name AS ingredient_name`;

/** A stored row, in the ParsedIngredient shape the services work with. */
function toLine(row) {
  return {
    raw: null,
    quantity: row.quantity > 0 ? row.quantity : null,
    quantityMax: null,
    unit: row.unit ?? null,
    name: row.ingredient_name.toLowerCase(),
    preparation: row.preparation_notes ?? null,
    optional: row.is_optional === 1,
    ingredientId: toId(row.ingredient_id),
    // The link is explicit in the table, so it is reported the way a link the
    // user chose is: kept as it is until the line is renamed.
    matchMethod: 'selected',
  };
}

const isStorable = (line) => toKey(line.ingredientId ?? null) !== null;

function toRow(recipeKey, line) {
  return [
    recipeKey,
    toKey(line.ingredientId),
    line.quantityMax ?? line.quantity ?? null,
    line.unit ?? null,
    line.preparation ? line.preparation.slice(0, NOTES_LENGTH) : null,
    line.optional ? 1 : 0,
  ];
}

/** @param {{ query: Function, transaction: Function }} db */
export function createMysqlRecipeRepository(db) {
  // Recipe id -> the parts of a recipe the tables have no place for.
  const session = new Map();

  /** Remembers the lines that cannot be stored, each with its position in the recipe. */
  function unstoredLines(lines) {
    return lines.flatMap((line, index) => (isStorable(line) ? [] : [{ index, line: structuredClone(line) }]));
  }

  async function insertLines(tx, recipeKey, lines) {
    const rows = lines.filter(isStorable).map((line) => toRow(recipeKey, line));
    if (rows.length === 0) return;
    await tx.query(
      `INSERT INTO RecipeIngredients
         (recipe_id, ingredient_id, quantity, unit, preparation_notes, is_optional)
       VALUES ?`,
      [rows],
    );
  }

  /** The recipe as the application sees it: stored rows, plus what this process remembers. */
  function assemble(recipeRow, lineRows) {
    const id = toId(recipeRow.recipe_id);
    const kept = session.get(id);

    const ingredients = lineRows.map(toLine);
    // Put each remembered line back where it was. Going in ascending order of
    // position rebuilds the original order.
    for (const { index, line } of kept?.unstored ?? []) {
      ingredients.splice(Math.min(index, ingredients.length), 0, structuredClone(line));
    }

    return {
      id,
      title: recipeRow.name,
      source: kept?.source ?? 'structured',
      text: kept?.text ?? null,
      ingredients,
      skippedLines: structuredClone(kept?.skippedLines ?? []),
      createdAt: recipeRow.created_at.toISOString(),
      ...(kept?.updatedAt ? { updatedAt: kept.updatedAt } : {}),
    };
  }

  async function read(executor, key) {
    const recipes = await executor.query('SELECT recipe_id, name, created_at FROM Recipes WHERE recipe_id = ?', [key]);
    if (recipes.length === 0) return null;

    const lines = await executor.query(
      `SELECT ${LINE_COLUMNS}
         FROM RecipeIngredients ri
         JOIN Ingredients i ON i.ingredient_id = ri.ingredient_id
        WHERE ri.recipe_id = ?
        ORDER BY ri.recipe_ingredient_id`,
      [key],
    );
    return assemble(recipes[0], lines);
  }

  return {
    /** Stores a recipe and returns it with a generated `id` and `createdAt`. */
    async create(data) {
      const lines = data.ingredients ?? [];

      const key = await db.transaction(async (tx) => {
        const result = await tx.query('INSERT INTO Recipes (name) VALUES (?)', [
          (data.title ?? DEFAULT_NAME).slice(0, NAME_LENGTH),
        ]);
        await insertLines(tx, result.insertId, lines);
        return result.insertId;
      });

      // Remembered only once the rows are committed.
      session.set(toId(key), {
        source: data.source ?? 'structured',
        text: data.text ?? null,
        skippedLines: structuredClone(data.skippedLines ?? []),
        updatedAt: null,
        unstored: unstoredLines(lines),
      });
      return read(db, key);
    },

    async findById(id) {
      const key = toKey(id);
      return key === null ? null : read(db, key);
    },

    /**
     * Replaces the given fields of a stored recipe. `title` and `ingredients`
     * are written to the tables; the ingredient rows are replaced as a set.
     * Returns null for an unknown id.
     */
    async update(id, changes) {
      const key = toKey(id);
      if (key === null) return null;

      const found = await db.transaction(async (tx) => {
        const existing = await tx.query('SELECT recipe_id FROM Recipes WHERE recipe_id = ? FOR UPDATE', [key]);
        if (existing.length === 0) return false;

        if (changes.title !== undefined) {
          await tx.query('UPDATE Recipes SET name = ? WHERE recipe_id = ?', [
            (changes.title ?? DEFAULT_NAME).slice(0, NAME_LENGTH),
            key,
          ]);
        }
        if (changes.ingredients !== undefined) {
          await tx.query('DELETE FROM RecipeIngredients WHERE recipe_id = ?', [key]);
          await insertLines(tx, key, changes.ingredients);
        }
        return true;
      });
      if (!found) return null;

      // Remembered only once the rows are committed.
      const kept = session.get(id) ?? { source: 'structured', text: null, skippedLines: [], unstored: [] };
      session.set(id, {
        ...kept,
        ...(changes.text !== undefined ? { text: changes.text } : {}),
        ...(changes.skippedLines !== undefined ? { skippedLines: structuredClone(changes.skippedLines) } : {}),
        ...(changes.ingredients !== undefined ? { unstored: unstoredLines(changes.ingredients) } : {}),
        updatedAt: new Date().toISOString(),
      });
      return read(db, key);
    },

    /**
     * Deletes a recipe. Its RecipeIngredients rows go with it: the schema
     * declares that foreign key ON DELETE CASCADE. Returns false for an
     * unknown id.
     */
    async remove(id) {
      const key = toKey(id);
      if (key === null) return false;
      const result = await db.query('DELETE FROM Recipes WHERE recipe_id = ?', [key]);
      session.delete(id);
      return result.affectedRows > 0;
    },

    /** All recipes, most recently created first. */
    async findAll() {
      const recipes = await db.query('SELECT recipe_id, name, created_at FROM Recipes ORDER BY created_at DESC, recipe_id DESC');
      const lines = await db.query(
        `SELECT ${LINE_COLUMNS}
           FROM RecipeIngredients ri
           JOIN Ingredients i ON i.ingredient_id = ri.ingredient_id
          ORDER BY ri.recipe_ingredient_id`,
      );

      const byRecipe = new Map();
      for (const line of lines) {
        const list = byRecipe.get(line.recipe_id) ?? [];
        list.push(line);
        byRecipe.set(line.recipe_id, list);
      }
      return recipes.map((recipe) => assemble(recipe, byRecipe.get(recipe.recipe_id) ?? []));
    },
  };
}
