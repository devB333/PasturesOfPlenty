import { Router } from 'express';
import { validate } from '../middleware/validate.js';
import { nearbyStoresQuery } from '../validators/search.validators.js';

export function createStoreRouter(storeController) {
  const router = Router();
  router.get('/', storeController.listStores);
  // Declared before any '/:id' route so "nearby" is not read as a store id.
  router.get('/nearby', validate({ query: nearbyStoresQuery }), storeController.findNearby);
  router.get('/:id/inventory', storeController.getInventory);
  return router;
}
