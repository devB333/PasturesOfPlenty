import { Router } from 'express';
import { validate } from '../middleware/validate.js';
import { createRecipeBody, updateRecipeBody } from '../validators/recipe.validators.js';
import { matchRecipeBody } from '../validators/search.validators.js';

export function createRecipeRouter(recipeController) {
  const router = Router();
  router.get('/', recipeController.listRecipes);
  router.post('/', validate({ body: createRecipeBody }), recipeController.createRecipe);
  router.get('/:id', recipeController.getRecipe);
  router.put('/:id', validate({ body: updateRecipeBody }), recipeController.updateRecipe);
  router.delete('/:id', recipeController.deleteRecipe);
  router.post('/:id/match', validate({ body: matchRecipeBody }), recipeController.matchRecipe);
  return router;
}
