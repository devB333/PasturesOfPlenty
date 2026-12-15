import { recordKey } from '../../../ingestion/normalize.js';

// In-memory destination for normalized ingestion records.
//
// Nothing is persisted: records exist only inside the process that ran the
// ingestion and are gone when it exits. This stands in for the database
// tables the real implementation will write to.
export function createMockIngestedRecordRepository() {
  // Keyed by record identity, so saving a newer observation of the same
  // product at the same store replaces the old one instead of piling up.
  const records = new Map();

  return {
    /**
     * Inserts new records and replaces existing ones with the same identity.
     * @returns {Promise<{ inserted: number, updated: number }>}
     */
    async saveMany(newRecords) {
      let inserted = 0;
      let updated = 0;

      for (const record of newRecords) {
        const key = recordKey(record);
        if (records.has(key)) updated += 1;
        else inserted += 1;
        records.set(key, structuredClone(record));
      }

      return { inserted, updated };
    },

    async findAll() {
      return structuredClone([...records.values()]);
    },

    async count() {
      return records.size;
    },
  };
}
