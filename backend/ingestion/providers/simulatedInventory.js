// ============================================================================
// SIMULATED DATA PROVIDER - for development and testing only.
//
// No real source of live, per-store grocery inventory is available to this
// project (see docs/data-providers.md). This provider invents plausible
// prices and stock levels so the rest of the application can be built and
// tested. NOTHING it produces reflects any real store.
//
// Every record it emits is marked `simulated: true` and has the source
// 'simulated-inventory', so simulated data can always be told apart from
// real data, and filtered out, wherever it ends up.
// ============================================================================

export const SIMULATED_SOURCE = 'simulated-inventory';

/**
 * Small deterministic random number generator (mulberry32). The same seed
 * always yields the same sequence, which keeps the simulated world stable
 * between runs and makes tests repeatable.
 */
function createRandom(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const roundToCents = (value) => Math.round(value * 100) / 100;

/**
 * @param {{
 *   stores: Array<{ id, name, retailer, address, latitude, longitude }>,
 *   products: Array<{ id, name, brand, description, category, packageQuantity, packageUnit }>,
 *   seed?: number,
 *   now?: () => Date,
 * }} options
 */
export function createSimulatedInventoryProvider({ stores, products, seed = 1, now = () => new Date() }) {
  return {
    name: SIMULATED_SOURCE,
    description: 'SIMULATED store inventory and prices (generated; not real)',
    simulated: true,

    async fetchRecords() {
      const random = createRandom(seed);
      const observedAt = now().toISOString();

      // One base price per product; each store then prices a little above or
      // below it, the way real chains differ.
      const basePrices = new Map(products.map((product) => [product.id, 1.5 + random() * 8.5]));

      const records = [];
      for (const store of stores) {
        const priceLevel = 0.9 + random() * 0.25;

        for (const product of products) {
          // Draw all values first so one product's outcome never shifts the
          // random sequence for the next.
          const carried = random() < 0.85;
          const inStock = random() < 0.9;
          const reportsCount = random() < 0.3;
          const count = 1 + Math.floor(random() * 40);

          if (!carried) continue;

          records.push({
            source: SIMULATED_SOURCE,
            simulated: true,
            externalId: product.id,
            // No barcode: simulated products must not claim a real GTIN.
            gtin: null,
            name: product.name,
            brand: product.brand,
            description: product.description,
            category: product.category,
            packageQuantity: product.packageQuantity,
            packageUnit: product.packageUnit,
            retailer: store.retailer,
            storeId: store.id,
            storeLocation: { latitude: store.latitude, longitude: store.longitude, address: store.address },
            price: roundToCents(basePrices.get(product.id) * priceLevel),
            currency: 'USD',
            availability: inStock ? 'in_stock' : 'out_of_stock',
            // A count only some of the time, as with real sources.
            stockQuantity: inStock ? (reportsCount ? count : null) : 0,
            observedAt,
          });
        }
      }

      return { records, failures: [] };
    },
  };
}
