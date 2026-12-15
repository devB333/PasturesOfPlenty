import { notFound } from '../utils/httpError.js';
import { classifyFreshness } from '../utils/freshness.js';

/**
 * Read access to stores and what they stock.
 *
 * @param {{ repositories: object, geoSearchService: object, freshness: object, now?: () => Date }} deps
 *   `freshness` holds the thresholds, { freshHours, staleHours }.
 */
export function createStoreService({ repositories, geoSearchService, freshness, now = () => new Date() }) {
  return {
    listStores() {
      return repositories.stores.findAll();
    },

    /** @param {{ latitude: number, longitude: number, radiusKm: number }} search */
    findNearby(search) {
      return geoSearchService.findStoresNear(search);
    },

    /**
     * Everything one store lists, each record with its product and the age
     * of the observation. Out-of-stock records are included: "listed but
     * unavailable" is information too.
     */
    async getInventory(storeId) {
      const store = await repositories.stores.findById(storeId);
      if (!store) throw notFound(`No store with id "${storeId}".`);

      const records = await repositories.inventory.findByStoreId(storeId);
      const at = now();

      const items = await Promise.all(
        records.map(async ({ storeId: _storeId, productId, ...record }) => ({
          // null if the product has left the catalog since the observation.
          product: await repositories.products.findById(productId),
          productId,
          ...record,
          ...classifyFreshness(record.observedAt, { ...freshness, now: at }),
        })),
      );
      items.sort((a, b) => (a.product?.name ?? '').localeCompare(b.product?.name ?? '') || a.productId.localeCompare(b.productId));

      return { store, items };
    },
  };
}
