import { mockInventory } from '../../../mocks/inventory.js';

// In-memory stand-in for the future MySQL inventory repository.
export function createMockInventoryRepository(seed = mockInventory) {
  const records = structuredClone(seed);

  return {
    /** Every inventory record for one store; empty if the store has none. */
    async findByStoreId(storeId) {
      return structuredClone(records.filter((record) => record.storeId === storeId));
    },
  };
}
