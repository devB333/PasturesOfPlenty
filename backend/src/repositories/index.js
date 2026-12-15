// The persistence boundary.
//
// Services receive the object returned by createRepositories() and call only
// the methods documented below. They never import a concrete repository, so
// swapping the mock implementations for MySQL-backed ones means changing this
// file and nothing above it.
//
// Rules every implementation follows:
//   - Every method is async, even when the mock could answer synchronously,
//     because a real database cannot.
//   - "Not found" is `null` (single item) or `[]` (list) - never an exception.
//     Deciding that a missing item is an HTTP 404 is the service's job.
//   - Ids are opaque strings. Callers must not parse or construct them.
//   - Returned objects are plain data in the application's own shape
//     (camelCase). A MySQL implementation maps rows to these shapes, so the
//     database schema is free to differ from them.
//
// Interface:
//
//   products     findAll()               -> Product[]
//                findById(id)            -> Product | null
//                findByIngredientId(id)  -> Product[]  (products linked to
//                                           that ingredient)
//   ingredients  findAll()               -> Ingredient[]
//                findById(id)            -> Ingredient | null
//   stores       findAll()               -> Store[]
//                findById(id)            -> Store | null
//   inventory    findByStoreId(storeId)  -> InventoryRecord[]
//   recipes      create(data)            -> Recipe   (adds id, createdAt)
//                findById(id)            -> Recipe | null
//                findAll()               -> Recipe[] (newest first)
//                update(id, changes)     -> Recipe | null  (replaces the given
//                                           fields, sets updatedAt)
//   ingestedRecords
//                saveMany(records)       -> { inserted, updated }
//                findAll()               -> NormalizedRecord[]
//                count()                 -> number
//
// The data shapes are illustrated by the files in backend/mocks/. The
// NormalizedRecord shape is documented at the top of ingestion/normalize.js.
// Methods are added here as later phases need them, not speculatively.

import { createMockProductRepository } from './mock/productRepository.js';
import { createMockIngredientRepository } from './mock/ingredientRepository.js';
import { createMockStoreRepository } from './mock/storeRepository.js';
import { MOCK_CENTER, MOCK_CENTER_ZIP } from '../../mocks/stores.js';
import { createMockInventoryRepository } from './mock/inventoryRepository.js';
import { createMockRecipeRepository } from './mock/recipeRepository.js';
import { createMockIngestedRecordRepository } from './mock/ingestedRecordRepository.js';

export function createRepositories() {
  return Object.freeze({
    // Reported by GET /api/health so it is always visible which
    // implementation is serving data.
    kind: 'mock',
    // A location with mock stores around it, so the app can offer "use the
    // demo area". A real data source has no such thing and omits this.
    demoLocation: Object.freeze({ ...MOCK_CENTER, label: 'Demo area (mock stores)', zip: MOCK_CENTER_ZIP }),
    products: createMockProductRepository(),
    ingredients: createMockIngredientRepository(),
    stores: createMockStoreRepository(),
    inventory: createMockInventoryRepository(),
    recipes: createMockRecipeRepository(),
    // Written by the ingestion process (backend/ingestion), not by the API.
    ingestedRecords: createMockIngestedRecordRepository(),
  });
}
