import { HttpError } from '../utils/httpError.js';
import { kmToMiles } from '../utils/geo.js';
import { buildBasket } from './basket.js';
import { rankBaskets } from './ranking.js';
import { shoppingAmount } from './recipe.service.js';

const round = (value, places) => Number(value.toFixed(places));

/**
 * The core feature: given a stored recipe and a location, which nearby
 * stores can supply it, at what cost, ranked.
 *
 *   recipe lines -> ingredients -> linked products with package counts
 *                -> each nearby store's basket -> ranking
 *
 * Everything is answered from stored data. No external provider is called
 * while handling the request.
 *
 * @param {{
 *   repositories: object,
 *   recipeService: object,
 *   productMatchingService: object,
 *   geoSearchService: object,
 *   freshness: { freshHours: number, staleHours: number },
 *   now?: () => Date,
 * }} deps
 */
export function createMatchService({
  repositories,
  recipeService,
  productMatchingService,
  geoSearchService,
  freshness,
  now = () => new Date(),
}) {
  /**
   * Groups a recipe's resolved lines into one need per ingredient, so that
   * an ingredient used twice is bought once, in the combined amount.
   *
   * An optional line is kept apart from required lines for the same
   * ingredient, unless optional ingredients are being treated as required.
   */
  async function buildNeeds(lines, includeOptional) {
    const groups = new Map();
    for (const { line, resolved } of lines) {
      if (!resolved.ingredient) continue;
      const optional = line.optional && !includeOptional;
      const key = `${resolved.ingredient.id}|${optional}`;
      const group = groups.get(key) ?? { ingredient: resolved.ingredient, optional, lines: [] };
      group.lines.push(line);
      groups.set(key, group);
    }

    return Promise.all(
      [...groups.values()].map(async (group) => ({
        ...group,
        products: await productMatchingService.findProductsFor(group.ingredient, group.lines.map(shoppingAmount)),
      })),
    );
  }

  return {
    /**
     * @param {string} recipeId
     * @param {{
     *   latitude: number, longitude: number, radiusKm: number,
     *   sort: 'balanced' | 'cheapest' | 'closest' | 'coverage',
     *   includeOptional: boolean,
     *   limit: number,
     * }} search
     */
    async matchRecipe(recipeId, { latitude, longitude, radiusKm, sort, includeOptional, limit }) {
      const { recipe, lines } = await recipeService.getResolvedRecipe(recipeId);

      const needs = await buildNeeds(lines, includeOptional);
      const requiredCount = needs.filter((need) => !need.optional).length;
      const unmatched = lines
        .filter(({ resolved }) => !resolved.ingredient)
        .map(({ line, resolved }) => ({
          raw: line.raw,
          name: line.name,
          optional: line.optional,
          matchStatus: resolved.status,
          suggestions: resolved.suggestions,
        }));

      if (requiredCount === 0) {
        throw new HttpError(
          422,
          'NO_MATCHABLE_INGREDIENTS',
          'None of the recipe\'s required ingredients could be matched to the catalog, so there is nothing to shop for.',
          { unmatched },
        );
      }

      const stores = await geoSearchService.findStoresNear({ latitude, longitude, radiusKm });
      const at = now();

      const baskets = await Promise.all(
        stores.map(async ({ distanceKm, distanceMiles, ...store }) => ({
          key: store.id,
          store,
          distanceKm,
          distanceMiles,
          ...buildBasket({
            needs,
            inventory: await repositories.inventory.findByStoreId(store.id),
            freshness: { ...freshness, now: at },
          }),
        })),
      );

      // A store with none of the ingredients is not a result, only a count.
      const useful = baskets.filter((basket) => basket.coverage.covered > 0);
      const ranked = rankBaskets(useful, { mode: sort, radiusKm }).map(({ key: _key, ...basket }) => basket);

      return {
        recipe: {
          id: recipe.id,
          title: recipe.title,
          ingredientCount: lines.length,
          // Distinct ingredients a store must supply to count as complete.
          requiredCount,
          optionalCount: needs.length - requiredCount,
          // Lines the catalog could not identify. No store can be checked for
          // them, so they are outside every basket and every coverage figure.
          unmatched,
        },
        search: {
          latitude,
          longitude,
          radiusKm: round(radiusKm, 2),
          radiusMiles: round(kmToMiles(radiusKm), 2),
          sort,
          includeOptional,
        },
        summary: {
          storesInRange: stores.length,
          storesWithMatches: useful.length,
          completeBaskets: useful.filter((basket) => basket.complete).length,
        },
        results: ranked.slice(0, limit),
      };
    },
  };
}
