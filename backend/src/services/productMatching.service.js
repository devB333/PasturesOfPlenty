import { calculatePackagesForAll } from '../utils/packageQuantity.js';

/**
 * The second matching step: from an ingredient to the products that satisfy
 * it, with the number of packages a recipe line needs of each.
 *
 * A product qualifies only through its link to the ingredient
 * (`product.ingredientId`). Product names are never compared with recipe
 * text, which is what keeps "Garlic Powder" out of the results for garlic.
 *
 * A product is never dropped because its package size cannot be compared
 * with the recipe's quantity. It is returned with `purchase.estimated: true`
 * and the reason, so the caller can show it as an estimate. Dropping it would
 * make an ingredient look unavailable when only the arithmetic was missing.
 *
 * Which store carries a product, and at what price, is decided per store in
 * services/basket.js.
 */
export function createProductMatchingService({ repositories }) {
  return {
    /**
     * @param {{ id: string, conversions?: object }} ingredient
     * @param {{ quantity: number | null, unit: string | null } | Array<object>} needed
     *   One recipe line's amount, or several lines for the same ingredient,
     *   whose amounts are added together.
     * @returns {Promise<Array<object>>} Each product with a `purchase` field;
     *   see calculatePackagesForAll() for its shape.
     */
    async findProductsFor(ingredient, needed) {
      const needs = Array.isArray(needed) ? needed : [needed];
      const products = await repositories.products.findByIngredientId(ingredient.id);
      return products.map((product) => ({
        ...product,
        purchase: calculatePackagesForAll(needs, product, ingredient.conversions),
      }));
    },
  };
}
