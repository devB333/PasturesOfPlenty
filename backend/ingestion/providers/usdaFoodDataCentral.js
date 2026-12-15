// Provider adapter: USDA FoodData Central, "Branded Foods" data.
//
// REAL DATA. Product catalog information for packaged foods sold in the
// United States: barcode, name, brand, category, and package size.
//
// What it does NOT provide: prices, stores, or stock. Every record from this
// adapter therefore has price = null, no store, and availability = 'unknown'.
//
// API: https://api.nal.usda.gov/fdc/v1/foods/search  (requires a free API key)
// Details, limits, and licensing: docs/data-providers.md

import { parsePackageSize } from '../normalize.js';

export const USDA_FDC_SOURCE = 'usda-fdc';

const SEARCH_URL = 'https://api.nal.usda.gov/fdc/v1/foods/search';

// Statuses after which further requests in this run are pointless: the key
// was rejected, or the rate limit is exhausted.
const STOP_STATUSES = new Set([401, 403, 429]);

/**
 * The source data is mostly upper case ("FREEDOM'S CHOICE"). Text with no
 * lower-case letters is converted to title case; anything else is left alone.
 */
function tidyCase(text) {
  if (typeof text !== 'string' || /[a-z]/.test(text)) return text;
  return text.toLowerCase().replace(/(^|[\s\-/(&])([a-z])/g, (_, before, letter) => before + letter.toUpperCase());
}

/**
 * USDA publishes an updated product as a new entry with the same barcode
 * ("Duplicate codes signify an update to the product", per its field
 * descriptions). This keeps only the most recently published entry for each
 * barcode. Entries without a barcode are all kept.
 */
export function keepLatestPerBarcode(foods) {
  const latest = new Map();
  const withoutBarcode = [];

  for (const food of foods) {
    if (!food.gtinUpc) {
      withoutBarcode.push(food);
      continue;
    }
    const existing = latest.get(food.gtinUpc);
    // publishedDate is an ISO date (YYYY-MM-DD), so string comparison orders it.
    if (!existing || String(food.publishedDate ?? '') >= String(existing.publishedDate ?? '')) {
      latest.set(food.gtinUpc, food);
    }
  }

  return [...latest.values(), ...withoutBarcode];
}

/** Converts one FoodData Central search result into the pipeline's raw record. */
export function toRecord(food, observedAt) {
  const size = parsePackageSize(food.packageWeight);

  return {
    source: USDA_FDC_SOURCE,
    simulated: false,
    externalId: food.fdcId,
    gtin: food.gtinUpc,
    name: tidyCase(food.description),
    brand: tidyCase(food.brandName || food.brandOwner),
    description: null,
    category: food.foodCategory,
    packageQuantity: size?.quantity ?? null,
    packageUnit: size?.unit ?? null,
    retailer: null,
    storeId: null,
    storeLocation: null,
    price: null,
    currency: null,
    availability: 'unknown',
    stockQuantity: null,
    observedAt,
  };
}

/**
 * @param {{
 *   apiKey: string,
 *   queries: string[],          // search terms, one request each
 *   pageSize?: number,          // results per term
 *   http: { getJson: Function },
 *   now?: () => Date,
 * }} options
 */
export function createUsdaFdcProvider({ apiKey, queries, pageSize = 25, http, now = () => new Date() }) {
  if (!apiKey) throw new Error('The USDA FoodData Central provider requires an API key.');

  return {
    name: USDA_FDC_SOURCE,
    description: 'USDA FoodData Central branded foods (real product catalog; no prices or inventory)',
    simulated: false,

    async fetchRecords({ logger }) {
      const foods = [];
      const failures = [];

      for (const query of queries) {
        const params = new URLSearchParams({
          query,
          dataType: 'Branded',
          pageSize: String(pageSize),
          requireAllWords: 'true',
        });

        let body;
        try {
          // The key travels in a header, never in the URL, so it cannot end
          // up in logs or error messages.
          body = await http.getJson(`${SEARCH_URL}?${params}`, { headers: { 'X-Api-Key': apiKey } });
        } catch (error) {
          if (STOP_STATUSES.has(error.status)) {
            const why = error.status === 429 ? 'rate limit reached' : 'API key rejected';
            throw new Error(`USDA FoodData Central: ${why} (HTTP ${error.status}).`, { cause: error });
          }
          failures.push({ item: query, message: error.message });
          logger.warn('search failed', { query, error: error.message });
          continue;
        }

        if (!Array.isArray(body?.foods)) {
          failures.push({ item: query, message: 'Response did not contain a "foods" list.' });
          logger.warn('unexpected response shape', { query });
          continue;
        }

        // The dataset also covers products marketed in New Zealand.
        const usFoods = body.foods.filter((food) => !food.marketCountry || food.marketCountry === 'United States');
        foods.push(...usFoods);
        logger.debug('search complete', { query, returned: body.foods.length, kept: usFoods.length, totalHits: body.totalHits });
      }

      if (queries.length > 0 && failures.length === queries.length) {
        throw new Error(`USDA FoodData Central: all ${queries.length} searches failed. First error: ${failures[0].message}`);
      }

      const observedAt = now().toISOString();
      const latest = keepLatestPerBarcode(foods);
      const records = latest.map((food) => toRecord(food, observedAt));

      // A size the source stated but we could not read would otherwise vanish
      // silently, so say so. (A product with no stated size is not a problem.)
      const unreadable = latest.filter((food) => food.packageWeight && !parsePackageSize(food.packageWeight));
      if (unreadable.length > 0) {
        logger.warn('package sizes could not be parsed', {
          count: unreadable.length,
          examples: unreadable.slice(0, 3).map((food) => food.packageWeight),
        });
      }

      return { records, failures };
    },
  };
}
