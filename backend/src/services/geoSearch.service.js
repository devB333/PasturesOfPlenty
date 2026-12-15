import { haversineKm, kmToMiles } from '../utils/geo.js';

const round = (value, places) => Number(value.toFixed(places));

/**
 * Finds stores near a point.
 *
 * This is the one place that answers "which stores are within N km". Today
 * it reads every store and measures each distance here. When the database
 * arrives, the same question can be put to MySQL instead (a spatial query,
 * or a bounding-box pre-filter) by replacing the body of findStoresNear();
 * callers will not notice.
 */
export function createGeoSearchService({ repositories }) {
  return {
    /**
     * @param {{ latitude: number, longitude: number, radiusKm: number }} search
     * @returns {Promise<Array<object>>} Stores within the radius, nearest
     *   first, each with `distanceKm` and `distanceMiles` (two decimals).
     *   A store exactly on the radius is included. Stores without usable
     *   coordinates are left out.
     */
    async findStoresNear({ latitude, longitude, radiusKm }) {
      const stores = await repositories.stores.findAll();

      return stores
        .map((store) => ({ store, distanceKm: haversineKm({ latitude, longitude }, store) }))
        .filter(({ distanceKm }) => distanceKm !== null && distanceKm <= radiusKm)
        .sort((a, b) => a.distanceKm - b.distanceKm || a.store.id.localeCompare(b.store.id))
        .map(({ store, distanceKm }) => ({
          ...store,
          distanceKm: round(distanceKm, 2),
          distanceMiles: round(kmToMiles(distanceKm), 2),
        }));
    },
  };
}
