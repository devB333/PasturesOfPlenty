// Provider adapters: one per external data source.
//
// THE PROVIDER INTERFACE
//
// A provider is a plain object:
//
//   name         string    Stable identifier. Becomes `source` on its records.
//   description  string    One line for logs.
//   simulated    boolean   true only if the data is generated, not real.
//   fetchRecords({ logger }) -> Promise<{ records, failures }>
//
//     records   Array of raw records in the shape documented at the top of
//               normalize.js. The adapter's whole job is this conversion from
//               the source's format. It does not validate or deduplicate;
//               the pipeline does that for every provider alike.
//     failures  Array of { item, message } for parts of the fetch that failed
//               while others succeeded (e.g. one search term out of nine).
//
//   fetchRecords throws only when the run as a whole failed (bad credentials,
//   source unreachable). The pipeline catches that, records it, and carries on
//   with the other providers.
//
// Rules for every adapter:
//   - All HTTP goes through ingestion/http.js (rate limiting, retries, timeout).
//   - Use only access the source has granted. Never work around
//     authentication, rate limits, blocks, or anti-bot measures.
//   - Never infer availability. If the source does not state that an item is
//     in stock, availability is 'unknown'.
//
// To add a provider: write the adapter in this folder, add its name to
// PROVIDER_NAMES in ../config.js, and add a builder below.

import { createHttpClient } from '../http.js';
import { createUsdaFdcProvider } from './usdaFoodDataCentral.js';
import { createSimulatedInventoryProvider } from './simulatedInventory.js';

/**
 * Builds the providers enabled in the configuration.
 *
 * @returns {Promise<{ providers: object[], skipped: Array<{ name: string, reason: string }> }>}
 *   `skipped` lists enabled providers that cannot run, and why.
 */
export async function createProviders({ config, repositories, logger }) {
  const builders = {
    'usda-fdc': async () => {
      if (!config.usda.apiKey) {
        return { skip: 'FDC_API_KEY is not set (free key: https://fdc.nal.usda.gov/api-key-signup)' };
      }
      const queries =
        config.usda.queries ?? (await repositories.ingredients.findAll()).map((ingredient) => ingredient.name);

      return createUsdaFdcProvider({
        apiKey: config.usda.apiKey,
        queries,
        pageSize: config.usda.pageSize,
        http: createHttpClient({
          ...config.http,
          minIntervalMs: config.usda.minIntervalMs,
          logger: logger.child('http:usda-fdc'),
        }),
      });
    },

    'simulated-inventory': async () =>
      createSimulatedInventoryProvider({
        stores: await repositories.stores.findAll(),
        products: await repositories.products.findAll(),
        seed: config.simulated.seed,
      }),
  };

  const providers = [];
  const skipped = [];

  for (const name of config.providers) {
    const built = await builders[name]();
    if (built.skip) skipped.push({ name, reason: built.skip });
    else providers.push(built);
  }

  return { providers, skipped };
}
