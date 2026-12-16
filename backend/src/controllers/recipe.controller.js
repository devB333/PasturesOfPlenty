import { sendSuccess } from '../utils/apiResponse.js';

export function createRecipeController({ recipeService, matchService }) {
  return {
    async createRecipe(req, res) {
      sendSuccess(res, await recipeService.createRecipe(req.validated.body), 201);
    },

    async listRecipes(req, res) {
      sendSuccess(res, await recipeService.listRecipes());
    },

    async updateRecipe(req, res) {
      sendSuccess(res, await recipeService.updateRecipe(req.params.id, req.validated.body));
    },

    async getRecipe(req, res) {
      sendSuccess(res, await recipeService.getRecipe(req.params.id));
    },

    async deleteRecipe(req, res) {
      sendSuccess(res, await recipeService.deleteRecipe(req.params.id));
    },

    async matchRecipe(req, res) {
      sendSuccess(res, await matchService.matchRecipe(req.params.id, req.validated.body));
    },
  };
}
