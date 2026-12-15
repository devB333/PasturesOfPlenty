import { sendSuccess } from '../utils/apiResponse.js';

export function createCatalogController({ catalogService }) {
  return {
    async listProducts(req, res) {
      sendSuccess(res, await catalogService.listProducts(req.validated.query));
    },

    async getProduct(req, res) {
      sendSuccess(res, await catalogService.getProduct(req.params.id));
    },

    async listIngredients(req, res) {
      sendSuccess(res, await catalogService.listIngredients(req.validated.query));
    },
  };
}
