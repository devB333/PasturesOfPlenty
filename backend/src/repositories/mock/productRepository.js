import { mockProducts } from '../../../mocks/products.js';

// In-memory stand-in for the future MySQL product repository.
// Results are cloned so callers cannot mutate the stored data, just as they
// could not mutate rows in a database by editing a query result.
export function createMockProductRepository(seed = mockProducts) {
  const products = structuredClone(seed);

  return {
    async findAll() {
      return structuredClone(products);
    },

    async findById(id) {
      const product = products.find((item) => item.id === id);
      return product ? structuredClone(product) : null;
    },

    /** Every product linked to the ingredient; [] when there are none. */
    async findByIngredientId(ingredientId) {
      return structuredClone(products.filter((item) => item.ingredientId === ingredientId));
    },
  };
}
