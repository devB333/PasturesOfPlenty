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

    /**
     * Replaces the given fields of a stored recipe and stamps `updatedAt`.
     * `id` and `createdAt` cannot be changed. Returns null for an unknown id.
     */
    async update(id, changes) {
      const index = recipes.findIndex((item) => item.id === id);
      if (index === -1) return null;

      const { id: _id, createdAt: _createdAt, ...allowed } = structuredClone(changes);
      recipes[index] = { ...recipes[index], ...allowed, updatedAt: new Date().toISOString() };
      return structuredClone(recipes[index]);
    },

    /** Deletes a recipe. Returns false for an unknown id. */
    async remove(id) {
      const index = recipes.findIndex((item) => item.id === id);
      if (index === -1) return false;
      recipes.splice(index, 1);
      return true;
    },

    /** All recipes, most recently created first. */
    async findAll() {
      return structuredClone(recipes).reverse();
    },
  };
}
