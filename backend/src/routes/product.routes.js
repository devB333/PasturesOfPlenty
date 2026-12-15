import { Router } from 'express';
import { validate } from '../middleware/validate.js';
import { listProductsQuery } from '../validators/catalog.validators.js';

export function createProductRouter(catalogController) {
  const router = Router();
  router.get('/', validate({ query: listProductsQuery }), catalogController.listProducts);
  router.get('/:id', catalogController.getProduct);
  return router;
}
