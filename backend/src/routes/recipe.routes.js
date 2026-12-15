import { Router } from 'express';
import { validate } from '../middleware/validate.js';
import { createRecipeBody } from '../validators/recipe.validators.js';
import { matchRecipeBody } from '../validators/search.validators.js';

export function createRecipeRouter(recipeController) {
  const router = Router();
  router.post('/', validate({ body: createRecipeBody }), recipeController.createRecipe);
  router.get('/:id', recipeController.getRecipe);
  router.post('/:id/match', validate({ body: matchRecipeBody }), recipeController.matchRecipe);
  return router;
}
