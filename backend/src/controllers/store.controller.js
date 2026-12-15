import { sendSuccess } from '../utils/apiResponse.js';

export function createStoreController({ storeService }) {
  return {
    async listStores(req, res) {
      sendSuccess(res, await storeService.listStores());
    },

    async findNearby(req, res) {
      sendSuccess(res, await storeService.findNearby(req.validated.query));
    },

    async getInventory(req, res) {
      sendSuccess(res, await storeService.getInventory(req.params.id));
    },
  };
}
