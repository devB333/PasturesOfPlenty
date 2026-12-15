import { matchRecipe } from '../services/api';
import { useAsyncData } from './useAsyncData';

// The Results screen and the Store screen show the same search. The most
// recent answer is kept here so opening a store does not repeat the request.
// One entry only: a new search replaces it.
let cached = { key: null, data: null };

const keyOf = (recipeId, search) =>
  search ? JSON.stringify([recipeId, search.latitude, search.longitude, search.radiusMiles, search.sort, search.includeOptional]) : 'none';

/**
 * Ranked stores for a recipe and search settings.
 *
 * @param {string} recipeId
 * @param {object | null} search From utils/search.js fromRouteParams(); null means "no valid search".
 * @returns The useAsyncData result; `reload` always asks the server again.
 */
export function useRecipeMatch(recipeId, search) {
  const key = keyOf(recipeId, search);

  const result = useAsyncData(async () => {
    if (!search) throw Object.assign(new Error('This search is missing its location. Go back and set one.'), { code: 'NO_SEARCH' });
    if (cached.key === key) return cached.data;

    const data = await matchRecipe(recipeId, search);
    cached = { key, data };
    return data;
  }, key);

  return {
    ...result,
    reload: () => {
      cached = { key: null, data: null };
      result.reload();
    },
  };
}
