import { mockIngredients } from '../../../mocks/ingredients.js';

// In-memory stand-in for the future MySQL ingredient repository.
export function createMockIngredientRepository(seed = mockIngredients) {
  const ingredients = structuredClone(seed);

  return {
    async findAll() {
      return structuredClone(ingredients);
    },

    async findById(id) {
      const ingredient = ingredients.find((item) => item.id === id);
      return ingredient ? structuredClone(ingredient) : null;
    },
  };
}
