import { toId, toKey } from './db.js';

// Column names are spelled as the schema spells them (`adress`,
// `retialer_id`). This file and scripts/seedMockData.js are the only places
// those two store-side names appear.
const SELECT = `
  SELECT s.store_id, s.adress, s.city, s.state, s.postal_code, s.latitude, s.longitude,
         r.name AS retailer_name
    FROM Stores s
    JOIN Retailers r ON r.retialer_id = s.retailer_id`;

function toStore(row) {
  const region = [row.state, row.postal_code].filter(Boolean).join(' ');
  return {
    id: toId(row.store_id),
    // The table has no store name: a store is known by its retailer and city.
    name: `${row.retailer_name} ${row.city}`,
    retailer: row.retailer_name,
    address: [row.adress, row.city, region].filter(Boolean).join(', '),
    latitude: row.latitude,
    longitude: row.longitude,
  };
}

/**
 * Stores, read from `Stores` and `Retailers`.
 *
 * Radius filtering stays in services/geoSearch.service.js, as with the mock
 * repository: every store is read and the distance is worked out in code.
 */
export function createMysqlStoreRepository(db) {
  return {
    async findAll() {
      const rows = await db.query(`${SELECT} ORDER BY s.store_id`);
      return rows.map(toStore);
    },

    async findById(id) {
      const key = toKey(id);
      if (key === null) return null;
      const rows = await db.query(`${SELECT} WHERE s.store_id = ?`, [key]);
      return rows.length > 0 ? toStore(rows[0]) : null;
    },
  };
}
