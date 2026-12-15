import { toId, toKey } from './db.js';

function toRecord(row) {
  return {
    storeId: toId(row.store_id),
    productId: toId(row.product_id),
    // null when the source reported the product without a price. A record
    // without a price is never put in a basket.
    price: row.price ?? null,
    // The table has no currency column; every price is taken to be US dollars.
    currency: 'USD',
    // 'in_stock' | 'low_stock' | 'out_of_stock' | 'unknown', as stored.
    availability: row.availability,
    // Only 'out_of_stock' rules a product out. 'unknown' means the source did
    // not say, so the product is still offered and `availability` goes out
    // with it, so the app can say the stock is unconfirmed.
    available: row.availability !== 'out_of_stock',
    // null means "the source did not report a count", not "zero".
    stockQuantity: row.stock_quantity ?? null,
    observedAt: row.last_checked instanceof Date ? row.last_checked.toISOString() : null,
    source: row.source,
  };
}

/** Inventory observations, read from the `Inventory` table. */
export function createMysqlInventoryRepository(db) {
  return {
    /** Every inventory record for one store; empty if the store has none. */
    async findByStoreId(storeId) {
      const key = toKey(storeId);
      if (key === null) return [];
      const rows = await db.query(
        `SELECT store_id, product_id, price, availability, stock_quantity, last_checked, source
           FROM Inventory
          WHERE store_id = ?
          ORDER BY product_id`,
        [key],
      );
      return rows.map(toRecord);
    },
  };
}
