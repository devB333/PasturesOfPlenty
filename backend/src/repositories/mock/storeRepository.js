import { mockStores } from '../../../mocks/stores.js';

// In-memory stand-in for the future MySQL store repository.
//
// Radius filtering is intentionally not here: it lives in
// services/geoSearch.service.js. If it is later delegated to MySQL, a
// `findNearby` method can be added to this interface and called from that one
// service, without touching anything else.
export function createMockStoreRepository(seed = mockStores) {
  const stores = structuredClone(seed);

  return {
    async findAll() {
      return structuredClone(stores);
    },

    async findById(id) {
      const store = stores.find((item) => item.id === id);
      return store ? structuredClone(store) : null;
    },
  };
}
