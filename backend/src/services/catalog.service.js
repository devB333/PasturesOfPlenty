import { notFound } from '../utils/httpError.js';
import { normalizeIngredientName } from '../utils/ingredientNames.js';

/**
 * Builds a predicate for the `q` search filter. Every word of the query must
 * begin a word of the text, compared in normalized form: "egg" finds "Large
 * Eggs" but not "Parmigiano Reggiano", and "Tomatoes" finds "tomato".
 */
function searchFor(query) {
  const needles = normalizeIngredientName(query).split(' ');
  return (text) => {
    const words = normalizeIngredientName(text).split(' ');
    return needles.every((needle) => words.some((word) => word.startsWith(needle)));
  };
}

/**
 * Read access to the catalog: products (things on a shelf) and ingredients
 * (things a recipe asks for).
 *
 * Filtering happens here, in memory, over the full list. That is fine for the
 * mock catalog; with a real database the filters and paging belong in the
 * repository's query, and this is the only code that would change.
 */
export function createCatalogService({ repositories }) {
  return {
    /** @param {{ ingredientId?: string, category?: string, q?: string }} [filters] */
    async listProducts({ ingredientId, category, q } = {}) {
      let products = ingredientId
        ? await repositories.products.findByIngredientId(ingredientId)
        : await repositories.products.findAll();

      if (category) products = products.filter((product) => product.category === category.toLowerCase());
      if (q) {
        const matches = searchFor(q);
        products = products.filter((product) => [product.name, product.brand].some(matches));
      }
      return products;
    },

    async getProduct(id) {
      const product = await repositories.products.findById(id);
      if (!product) throw notFound(`No product with id "${id}".`);
      return product;
    },

    /** @param {{ category?: string, q?: string }} [filters] */
    async listIngredients({ category, q } = {}) {
      let ingredients = await repositories.ingredients.findAll();

      if (category) ingredients = ingredients.filter((ingredient) => ingredient.category === category.toLowerCase());
      if (q) {
        const matches = searchFor(q);
        ingredients = ingredients.filter((ingredient) =>
          [ingredient.name, ...(ingredient.aliases ?? [])].some(matches),
        );
      }
      return ingredients;
    },
  };
}
