import { Router } from 'express';
import { createHealthRouter } from './health.routes.js';
import { createProductRouter } from './product.routes.js';
import { createIngredientRouter } from './ingredient.routes.js';
import { createRecipeRouter } from './recipe.routes.js';
import { createStoreRouter } from './store.routes.js';
import { createLocationRouter } from './location.routes.js';

/** Mounts every resource router under /api. */
export function createApiRouter({ healthController, catalogController, recipeController, storeController, locationController }) {
  const router = Router();
  router.use('/health', createHealthRouter(healthController));
  router.use('/products', createProductRouter(catalogController));
  router.use('/ingredients', createIngredientRouter(catalogController));
  router.use('/recipes', createRecipeRouter(recipeController));
  router.use('/stores', createStoreRouter(storeController));
  router.use('/locations', createLocationRouter(locationController));
  return router;
}
