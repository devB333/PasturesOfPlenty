import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { HttpRequestError } from '../../ingestion/http.js';
import { createLogger } from '../../ingestion/logger.js';
import { normalizeRecord } from '../../ingestion/normalize.js';
import { createProviders } from '../../ingestion/providers/index.js';
import { createUsdaFdcProvider, keepLatestPerBarcode } from '../../ingestion/providers/usdaFoodDataCentral.js';
import { createSimulatedInventoryProvider } from '../../ingestion/providers/simulatedInventory.js';
import { loadIngestionConfig } from '../../ingestion/config.js';
import { createRepositories } from '../../src/repositories/index.js';
import { mockStores } from '../../mocks/stores.js';
import { mockProducts } from '../../mocks/products.js';
import { usdaSearchResponse } from './fixtures/usdaSearch.js';

const logger = createLogger({ level: 'silent' });
const fixedNow = () => new Date('2026-12-14T12:00:00Z');

/** A fake HTTP client that answers from a queue and records each call. */
function fakeHttp(answers) {
  const calls = [];
  return {
    calls,
    async getJson(url, options) {
      calls.push({ url, options });
      const answer = answers.shift();
      if (answer instanceof Error) throw answer;
      return answer;
    },
  };
}

const httpError = (status) => new HttpRequestError(`failed with HTTP ${status}`, { url: 'x', status, attempts: 1 });

describe('USDA FoodData Central provider', () => {
  const build = (http, overrides = {}) =>
    createUsdaFdcProvider({ apiKey: 'test-key', queries: ['heavy cream'], http, now: fixedNow, ...overrides });

  test('requires an API key', () => {
    assert.throws(() => createUsdaFdcProvider({ apiKey: null, queries: [], http: fakeHttp([]) }), /API key/);
  });

  test('identifies itself as a real (not simulated) source', () => {
    const provider = build(fakeHttp([]));

    assert.equal(provider.name, 'usda-fdc');
    assert.equal(provider.simulated, false);
  });

  test('sends the key in a header, never in the URL', async () => {
    const http = fakeHttp([usdaSearchResponse]);

    await build(http).fetchRecords({ logger });

    assert.equal(http.calls[0].options.headers['X-Api-Key'], 'test-key');
    assert.ok(!http.calls[0].url.includes('test-key'));
  });

  test('searches branded foods, one request per query', async () => {
    const http = fakeHttp([usdaSearchResponse, usdaSearchResponse]);

    await build(http, { queries: ['heavy cream', 'all-purpose flour'], pageSize: 10 }).fetchRecords({ logger });

    assert.equal(http.calls.length, 2);
    const params = new URL(http.calls[1].url).searchParams;
    assert.equal(params.get('query'), 'all-purpose flour');
    assert.equal(params.get('dataType'), 'Branded');
    assert.equal(params.get('pageSize'), '10');
  });

  test('maps a result to the record shape', async () => {
    const { records } = await build(fakeHttp([usdaSearchResponse])).fetchRecords({ logger });

    assert.deepEqual(records[0], {
      source: 'usda-fdc',
      simulated: false,
      externalId: 1001,
      gtin: '021130072057',
      name: 'Heavy Whipping Cream',
      brand: 'Lucerne',
      description: null,
      category: 'Cream',
      packageQuantity: 473,
      packageUnit: 'ml',
      retailer: null,
      storeId: null,
      storeLocation: null,
      price: null,
      currency: null,
      availability: 'unknown',
      stockQuantity: null,
      observedAt: '2026-12-14T12:00:00.000Z',
    });
  });

  test('never claims a price, a store, or availability', async () => {
    const { records } = await build(fakeHttp([usdaSearchResponse])).fetchRecords({ logger });

    for (const record of records) {
      assert.equal(record.price, null);
      assert.equal(record.storeId, null);
      assert.equal(record.availability, 'unknown');
      assert.equal(record.stockQuantity, null);
    }
  });

  test('converts upper-case text to title case, keeping apostrophes intact', async () => {
    const { records } = await build(fakeHttp([usdaSearchResponse])).fetchRecords({ logger });

    assert.equal(records[1].name, 'All Purpose Flour');
    assert.equal(records[1].brand, "Freedom's Choice");
  });

  test('falls back to the brand owner, and leaves mixed-case text alone', async () => {
    const { records } = await build(fakeHttp([usdaSearchResponse])).fetchRecords({ logger });

    assert.equal(records[2].brand, "Miller's Cheese Corp.");
  });

  test('leaves the package size empty when the source has none', async () => {
    const { records } = await build(fakeHttp([usdaSearchResponse])).fetchRecords({ logger });
    const garlic = records.find((record) => record.name === 'Garlic');

    assert.equal(garlic.packageQuantity, null);
    assert.equal(garlic.packageUnit, null);
  });

  test('warns when the source states a package size that cannot be parsed', async () => {
    const lines = [];
    const capturing = createLogger({ level: 'warn', write: (line) => lines.push(line) });
    const foods = [
      { fdcId: 1, gtinUpc: '021130072057', description: 'ODD ONE', packageWeight: 'one big tub' },
      { fdcId: 2, gtinUpc: '842798102302', description: 'NO SIZE STATED' },
    ];

    const { records } = await build(fakeHttp([{ foods }])).fetchRecords({ logger: capturing });

    assert.equal(records.length, 2);
    assert.equal(records[0].packageQuantity, null);
    // Only the unreadable size is reported; a missing size is normal.
    assert.equal(lines.length, 1);
    assert.match(lines[0], /package sizes could not be parsed \{"count":1,"examples":\["one big tub"\]\}/);
  });

  test('drops products marketed outside the United States', async () => {
    const { records } = await build(fakeHttp([usdaSearchResponse])).fetchRecords({ logger });

    assert.equal(records.length, 4);
    assert.ok(!records.some((record) => record.name === 'Invented Import'));
  });

  test('every mapped record passes normalization cleanly', async () => {
    const { records } = await build(fakeHttp([usdaSearchResponse])).fetchRecords({ logger });

    for (const record of records) {
      const result = normalizeRecord(record);
      assert.equal(result.ok, true);
      assert.deepEqual(result.issues, []);
      assert.ok(result.record.gtin, 'expected a valid barcode');
    }
  });

  test('when a barcode appears more than once, keeps the most recently published entry', async () => {
    const older = { fdcId: 1, gtinUpc: '021130072057', description: 'OLD LABEL', publishedDate: '2021-07-29', marketCountry: 'United States' };
    const newer = { fdcId: 2, gtinUpc: '021130072057', description: 'NEW LABEL', publishedDate: '2023-07-13', marketCountry: 'United States' };

    // The same barcode can come back from two different searches, in either order.
    for (const order of [[older, newer], [newer, older]]) {
      const http = fakeHttp([{ foods: [order[0]] }, { foods: [order[1]] }]);
      const { records } = await build(http, { queries: ['a', 'b'] }).fetchRecords({ logger });

      assert.equal(records.length, 1);
      assert.equal(records[0].name, 'New Label');
    }
  });

  test('keepLatestPerBarcode keeps every entry that has no barcode', () => {
    const foods = [{ fdcId: 1 }, { fdcId: 2 }, { fdcId: 3, gtinUpc: '021130072057' }];

    assert.equal(keepLatestPerBarcode(foods).length, 3);
  });

  describe('failures', () => {
    test('one failed query is reported and the others still run', async () => {
      const http = fakeHttp([httpError(500), usdaSearchResponse]);

      const { records, failures } = await build(http, { queries: ['a', 'b'] }).fetchRecords({ logger });

      assert.equal(records.length, 4);
      assert.deepEqual(failures, [{ item: 'a', message: 'failed with HTTP 500' }]);
    });

    test('an unexpected response shape is a partial failure', async () => {
      const http = fakeHttp([{ unexpected: true }, usdaSearchResponse]);

      const { records, failures } = await build(http, { queries: ['a', 'b'] }).fetchRecords({ logger });

      assert.equal(records.length, 4);
      assert.equal(failures.length, 1);
      assert.equal(failures[0].item, 'a');
    });

    test('throws when every query fails', async () => {
      const http = fakeHttp([httpError(500), httpError(502)]);

      await assert.rejects(build(http, { queries: ['a', 'b'] }).fetchRecords({ logger }), /all 2 searches failed/);
    });

    test('a rejected API key stops the run at once', async () => {
      const http = fakeHttp([httpError(403), usdaSearchResponse]);

      await assert.rejects(build(http, { queries: ['a', 'b'] }).fetchRecords({ logger }), /API key rejected \(HTTP 403\)/);
      assert.equal(http.calls.length, 1);
    });

    test('hitting the rate limit stops the run at once', async () => {
      const http = fakeHttp([usdaSearchResponse, httpError(429), usdaSearchResponse]);

      await assert.rejects(
        build(http, { queries: ['a', 'b', 'c'] }).fetchRecords({ logger }),
        /rate limit reached \(HTTP 429\)/,
      );
      assert.equal(http.calls.length, 2);
    });

    test('an empty result set is not a failure', async () => {
      const http = fakeHttp([{ totalHits: 0, foods: [] }]);

      assert.deepEqual(await build(http).fetchRecords({ logger }), { records: [], failures: [] });
    });
  });
});

describe('simulated inventory provider', () => {
  const build = (overrides = {}) =>
    createSimulatedInventoryProvider({ stores: mockStores, products: mockProducts, seed: 1, now: fixedNow, ...overrides });

  test('declares itself simulated', () => {
    const provider = build();

    assert.equal(provider.name, 'simulated-inventory');
    assert.equal(provider.simulated, true);
    assert.match(provider.description, /SIMULATED/);
  });

  test('labels every record as simulated, with no barcode', async () => {
    const { records } = await build().fetchRecords();

    assert.ok(records.length > 0);
    for (const record of records) {
      assert.equal(record.simulated, true);
      assert.equal(record.source, 'simulated-inventory');
      assert.equal(record.gtin, null);
    }
  });

  test('the simulated flag survives normalization', async () => {
    const { records } = await build().fetchRecords();

    for (const record of records) {
      const result = normalizeRecord(record);
      assert.equal(result.ok, true);
      assert.equal(result.record.simulated, true);
    }
  });

  test('is deterministic: the same seed gives the same data', async () => {
    const first = await build().fetchRecords();
    const second = await build().fetchRecords();

    assert.deepEqual(first, second);
  });

  test('a different seed gives different data', async () => {
    const first = await build({ seed: 1 }).fetchRecords();
    const second = await build({ seed: 2 }).fetchRecords();

    assert.notDeepEqual(first, second);
  });

  test('produces at most one record per store and product', async () => {
    const { records } = await build().fetchRecords();
    const keys = records.map((record) => `${record.storeId}|${record.externalId}`);

    assert.equal(new Set(keys).size, keys.length);
    assert.ok(records.length <= mockStores.length * mockProducts.length);
  });

  test('every record has a store, a positive price, and an explicit availability', async () => {
    const { records } = await build().fetchRecords();
    const storeIds = new Set(mockStores.map((store) => store.id));

    for (const record of records) {
      assert.ok(storeIds.has(record.storeId));
      assert.ok(record.price > 0);
      assert.equal(record.currency, 'USD');
      assert.ok(['in_stock', 'out_of_stock'].includes(record.availability));
      assert.equal(record.observedAt, '2026-12-14T12:00:00.000Z');
    }
  });

  test('stock counts are consistent with availability', async () => {
    const { records } = await build().fetchRecords();

    for (const record of records) {
      if (record.availability === 'out_of_stock') assert.equal(record.stockQuantity, 0);
      else assert.ok(record.stockQuantity === null || record.stockQuantity > 0);
    }
    // The mix should include each case, or the simulation is not exercising them.
    assert.ok(records.some((record) => record.availability === 'out_of_stock'));
    assert.ok(records.some((record) => record.stockQuantity === null));
    assert.ok(records.some((record) => record.stockQuantity > 0));
  });

  test('some products are missing from some stores', async () => {
    const { records } = await build().fetchRecords();

    assert.ok(records.length < mockStores.length * mockProducts.length);
  });
});

describe('createProviders', () => {
  const repositories = createRepositories();

  test('skips the USDA provider, with a reason, when no API key is configured', async () => {
    const config = loadIngestionConfig({});

    const { providers, skipped } = await createProviders({ config, repositories, logger });

    assert.deepEqual(
      providers.map((provider) => provider.name),
      ['simulated-inventory'],
    );
    assert.equal(skipped.length, 1);
    assert.equal(skipped[0].name, 'usda-fdc');
    assert.match(skipped[0].reason, /FDC_API_KEY/);
  });

  test('builds the USDA provider when a key is configured', async () => {
    const config = loadIngestionConfig({ FDC_API_KEY: 'abc' });

    const { providers, skipped } = await createProviders({ config, repositories, logger });

    assert.deepEqual(
      providers.map((provider) => provider.name),
      ['usda-fdc', 'simulated-inventory'],
    );
    assert.deepEqual(skipped, []);
  });

  test('builds only the providers that are enabled', async () => {
    const config = loadIngestionConfig({ INGEST_PROVIDERS: 'simulated-inventory', FDC_API_KEY: 'abc' });

    const { providers } = await createProviders({ config, repositories, logger });

    assert.deepEqual(
      providers.map((provider) => provider.name),
      ['simulated-inventory'],
    );
  });
});
