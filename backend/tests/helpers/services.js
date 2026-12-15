import { createMockProductRepository } from '../../src/repositories/mock/productRepository.js';
import { createMockIngredientRepository } from '../../src/repositories/mock/ingredientRepository.js';
import { createMockStoreRepository } from '../../src/repositories/mock/storeRepository.js';
import { createMockInventoryRepository } from '../../src/repositories/mock/inventoryRepository.js';
import { createMockRecipeRepository } from '../../src/repositories/mock/recipeRepository.js';
import { createProductMatchingService } from '../../src/services/productMatching.service.js';
import { createRecipeService } from '../../src/services/recipe.service.js';
import { createGeoSearchService } from '../../src/services/geoSearch.service.js';
import { createStoreService } from '../../src/services/store.service.js';
import { createMatchService } from '../../src/services/match.service.js';
import { DEFAULT_FRESHNESS } from '../../src/utils/freshness.js';

/**
 * Mock repositories seeded with the given data. Any collection left out
 * falls back to the standard mock data.
 */
export function createTestRepositories({ products, ingredients, stores, inventory, recipes } = {}) {
  return {
    kind: 'mock',
    products: createMockProductRepository(products),
    ingredients: createMockIngredientRepository(ingredients),
    stores: createMockStoreRepository(stores),
    inventory: createMockInventoryRepository(inventory),
    recipes: createMockRecipeRepository(recipes),
  };
}

/** The service graph from app.js, over the given repositories and clock. */
export function createTestServices(repositories, { now, freshness = DEFAULT_FRESHNESS } = {}) {
  const productMatchingService = createProductMatchingService({ repositories });
  const recipeService = createRecipeService({ repositories, productMatchingService });
  const geoSearchService = createGeoSearchService({ repositories });
  const storeService = createStoreService({ repositories, geoSearchService, freshness, now });
  const matchService = createMatchService({
    repositories,
    recipeService,
    productMatchingService,
    geoSearchService,
    freshness,
    now,
  });
  return { productMatchingService, recipeService, geoSearchService, storeService, matchService };
}
