import { Router } from 'express';
import { validate } from '../middleware/validate.js';
import { listIngredientsQuery } from '../validators/catalog.validators.js';

export function createIngredientRouter(catalogController) {
  const router = Router();
  router.get('/', validate({ query: listIngredientsQuery }), catalogController.listIngredients);
  return router;
}
