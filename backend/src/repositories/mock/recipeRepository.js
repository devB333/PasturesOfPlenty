import { randomUUID } from 'node:crypto';

// In-memory stand-in for the future MySQL recipe repository.
// Recipes live only as long as the server process: restarting clears them.
export function createMockRecipeRepository(seed = []) {
  const recipes = structuredClone(seed);

  return {
    /** Stores a recipe and returns it with a generated `id` and `createdAt`. */
    async create(data) {
      const recipe = {
        ...structuredClone(data),
        id: randomUUID(),
        createdAt: new Date().toISOString(),
      };
      recipes.push(recipe);
      return structuredClone(recipe);
    },

    async findById(id) {
      const recipe = recipes.find((item) => item.id === id);
      return recipe ? structuredClone(recipe) : null;
    },

    /** All recipes, most recently created first. */
    async findAll() {
      return structuredClone(recipes).reverse();
    },
  };
}
