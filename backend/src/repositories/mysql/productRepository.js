import { describeIngredient } from '../../reference/ingredientReference.js';
import { normalizeUnit } from '../../utils/units.js';
import { toId, toKey } from './db.js';

// A product's ingredient comes from the ProductIngredients link table. The
// application treats the link as one ingredient per product; the table would
// allow more, and each query below says what it does in that case.
const SELECT = `
  SELECT p.product_id, p.gtin, p.name, p.brand, p.description,
         p.package_quantity, p.package_unit, p.image_url,
         pi.ingredient_id, i.name AS ingredient_name
    FROM Products p`;

function toProduct(row) {
  return {
    id: toId(row.product_id),
    // null when the product is not linked to any ingredient. Such a product
    // is in the catalog but can never be offered for a recipe.
    ingredientId: row.ingredient_id === null ? null : toId(row.ingredient_id),
    upc: row.gtin,
    name: row.name,
    brand: row.brand ?? null,
    description: row.description ?? null,
    // The table has no category; a product takes its ingredient's.
    category: row.ingredient_name === null ? null : describeIngredient(row.ingredient_name).category,
    packageQuantity: row.package_quantity ?? null,
    // Stored as free text. A spelling the unit table knows ("Ounces") is
    // returned in canonical form ("oz"); anything else is returned as written
    // and the package size is then treated as unknown.
    packageUnit: normalizeUnit(row.package_unit) ?? row.package_unit ?? null,
    imageUrl: row.image_url ?? null,
  };
}

/** One entry per product: if a product has several links, the lowest ingredient id is reported. */
function firstLinkOnly(rows) {
  const seen = new Set();
  return rows.filter((row) => !seen.has(row.product_id) && seen.add(row.product_id));
}

const LEFT_LINKS = `
    LEFT JOIN ProductIngredients pi ON pi.product_id = p.product_id
    LEFT JOIN Ingredients i ON i.ingredient_id = pi.ingredient_id`;

/** Products, read from `Products` and `ProductIngredients`. */
export function createMysqlProductRepository(db) {
  return {
    async findAll() {
      const rows = await db.query(`${SELECT} ${LEFT_LINKS} ORDER BY p.product_id, pi.ingredient_id`);
      return firstLinkOnly(rows).map(toProduct);
    },

    async findById(id) {
      const key = toKey(id);
      if (key === null) return null;
      const rows = await db.query(`${SELECT} ${LEFT_LINKS} WHERE p.product_id = ? ORDER BY pi.ingredient_id`, [key]);
      return rows.length > 0 ? toProduct(rows[0]) : null;
    },

    /** Every product linked to the ingredient, each reported with that ingredient's id. */
    async findByIngredientId(ingredientId) {
      const key = toKey(ingredientId);
      if (key === null) return [];
      const rows = await db.query(
        `${SELECT}
           JOIN ProductIngredients pi ON pi.product_id = p.product_id
           JOIN Ingredients i ON i.ingredient_id = pi.ingredient_id
          WHERE pi.ingredient_id = ?
          ORDER BY p.product_id`,
        [key],
      );
      return rows.map(toProduct);
    },
  };
}
