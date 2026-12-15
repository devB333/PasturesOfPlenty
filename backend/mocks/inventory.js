// ============================================================================
// MOCK DATA - simulated store inventory for development and testing only.
// Prices, availability, and stock levels are invented. Nothing here reflects
// any real store.
//
// Each store is set up to exercise a different ranking scenario:
//   store-001  carries everything, fresh data, highest prices, closest
//   store-002  cheaper, but no heavy cream, and garlic bulbs are out of stock
//              (jarred garlic is still on the shelf)
//   store-003  covers the basics, but every observation is 4 days old (stale);
//              no eggs
//   store-004  shelf-stable pantry items only (partial coverage)
//   store-005  cheapest and well stocked, but ~34 km away
// ============================================================================

// Timestamps are relative to process start so the mock data never ages into
// uselessness: "2 hours old" stays 2 hours old whenever the server is started.
const hoursAgo = (hours) => new Date(Date.now() - hours * 60 * 60 * 1000).toISOString();

/**
 * @param {string} storeId
 * @param {number} hoursOld  Age of every observation for this store.
 * @param {Array<[productId: string, price: number, options?: { available?: boolean, stockQuantity?: number | null }]>} rows
 */
function storeInventory(storeId, hoursOld, rows) {
  const observedAt = hoursAgo(hoursOld);
  return rows.map(([productId, price, options = {}]) => ({
    storeId,
    productId,
    price,
    currency: 'USD',
    available: options.available ?? true,
    // null means "the source did not report a count", not "zero".
    stockQuantity: options.stockQuantity ?? null,
    observedAt,
    source: 'mock',
  }));
}

export const mockInventory = [
  ...storeInventory('store-001', 2, [
    ['prod-001', 6.49, { stockQuantity: 14 }],
    ['prod-002', 12.99, { stockQuantity: 6 }],
    ['prod-003', 2.29],
    ['prod-004', 3.49],
    ['prod-005', 3.29, { stockQuantity: 20 }],
    ['prod-006', 5.49],
    ['prod-007', 0.89],
    ['prod-008', 3.99],
    ['prod-009', 2.99],
    ['prod-010', 1.99],
    ['prod-011', 5.99],
    ['prod-012', 2.49],
    ['prod-013', 4.99],
    ['prod-014', 2.49],
    ['prod-015', 4.99],
    ['prod-016', 5.29],
    ['prod-017', 8.99],
    ['prod-018', 1.49],
    ['prod-019', 4.49],
    ['prod-020', 3.99, { stockQuantity: 24 }],
  ]),

  ...storeInventory('store-002', 5, [
    ['prod-001', 5.79],
    ['prod-002', 11.49],
    ['prod-003', 1.89],
    ['prod-004', 2.99],
    // No heavy cream (prod-005 / prod-006) at this store.
    ['prod-007', 0.79, { available: false, stockQuantity: 0 }],
    ['prod-008', 3.49],
    ['prod-009', 2.49],
    ['prod-010', 1.69],
    ['prod-011', 4.99],
    ['prod-012', 2.19],
    ['prod-013', 4.49],
    ['prod-014', 2.19],
    ['prod-015', 4.49],
    ['prod-016', 4.79],
    ['prod-017', 7.99],
    ['prod-018', 1.19],
    ['prod-019', 3.99],
    ['prod-020', 3.49],
  ]),

  ...storeInventory('store-003', 96, [
    ['prod-001', 5.99],
    ['prod-003', 1.99],
    ['prod-005', 2.99],
    ['prod-006', 4.99],
    ['prod-007', 0.69],
    ['prod-010', 1.79],
    ['prod-012', 2.29],
    ['prod-015', 4.69],
    ['prod-016', 4.99],
    ['prod-017', 8.49],
    ['prod-018', 1.29],
    ['prod-019', 4.19],
  ]),

  ...storeInventory('store-004', 8, [
    ['prod-003', 2.09],
    ['prod-004', 3.19],
    ['prod-008', 3.79],
    ['prod-009', 2.79],
    ['prod-010', 1.89],
    ['prod-011', 5.49],
    ['prod-017', 8.29],
    ['prod-018', 1.39],
    ['prod-019', 4.29],
  ]),

  ...storeInventory('store-005', 3, [
    ['prod-001', 5.29, { stockQuantity: 30 }],
    ['prod-002', 10.49],
    ['prod-003', 1.59],
    ['prod-005', 2.69],
    ['prod-006', 4.49],
    ['prod-007', 0.59],
    ['prod-010', 1.49],
    ['prod-011', 4.49],
    ['prod-012', 1.99],
    ['prod-013', 3.99],
    ['prod-015', 3.99],
    ['prod-016', 4.29],
    ['prod-017', 6.99],
    ['prod-018', 0.99],
    ['prod-019', 3.49],
    ['prod-020', 2.99],
  ]),
];
