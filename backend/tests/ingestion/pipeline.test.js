import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { loadIngestionConfig, scheduleVariable } from '../../ingestion/config.js';
import { createLogger } from '../../ingestion/logger.js';
import { createScheduler } from '../../ingestion/scheduler.js';
import { runProvider, runSync } from '../../ingestion/sync.js';
import { createMockIngestedRecordRepository } from '../../src/repositories/mock/ingestedRecordRepository.js';

const silentLogger = createLogger({ level: 'silent' });

/** A logger that records its output lines for inspection. */
function capturingLogger(level = 'debug') {
  const lines = [];
  return { lines, logger: createLogger({ level, write: (line) => lines.push(line) }) };
}

const record = (overrides = {}) => ({
  source: 'fake',
  externalId: 'p1',
  gtin: null,
  name: 'Thing',
  availability: 'unknown',
  observedAt: '2026-12-01T10:00:00Z',
  ...overrides,
});

/** A provider that returns canned records, or throws the given error. */
function fakeProvider(name, { records = [], failures = [], error = null, simulated = false } = {}) {
  let calls = 0;
  return {
    name,
    simulated,
    description: `fake ${name}`,
    get calls() {
      return calls;
    },
    async fetchRecords() {
      calls += 1;
      if (error) throw error;
      return { records: records.map((item) => ({ ...item, source: name })), failures };
    },
  };
}

describe('runProvider', () => {
  test('normalizes, deduplicates, and saves records, and reports the counts', async () => {
    const sink = createMockIngestedRecordRepository();
    const provider = fakeProvider('fake', {
      records: [
        record({ externalId: 'p1' }),
        record({ externalId: 'p1', observedAt: '2026-12-02T10:00:00Z' }), // newer duplicate of p1
        record({ externalId: 'p2', gtin: 'not-a-barcode' }), // kept, barcode blanked
        record({ externalId: 'p3', name: '' }), // rejected: no name
      ],
    });

    const summary = await runProvider(provider, { sink, logger: silentLogger });

    assert.equal(summary.status, 'ok');
    assert.equal(summary.fetched, 4);
    assert.equal(summary.rejected, 1);
    assert.deepEqual(summary.rejectionReasons, { missing_name: 1 });
    assert.equal(summary.duplicates, 1);
    assert.deepEqual(summary.fieldIssues, { invalid_gtin: 1 });
    assert.equal(summary.saved, 2);
    assert.equal(summary.inserted, 2);
    assert.equal(summary.error, null);

    const saved = await sink.findAll();
    assert.equal(saved.length, 2);
    assert.equal(saved.find((item) => item.externalId === 'p1').observedAt, '2026-12-02T10:00:00.000Z');
  });

  test('a second run updates existing records instead of adding duplicates', async () => {
    const sink = createMockIngestedRecordRepository();
    const provider = fakeProvider('fake', { records: [record({ externalId: 'p1' }), record({ externalId: 'p2' })] });

    const first = await runProvider(provider, { sink, logger: silentLogger });
    const second = await runProvider(provider, { sink, logger: silentLogger });

    assert.deepEqual([first.inserted, first.updated], [2, 0]);
    assert.deepEqual([second.inserted, second.updated], [0, 2]);
    assert.equal(await sink.count(), 2);
  });

  test('a provider failure is captured, not thrown, and nothing is saved', async () => {
    const sink = createMockIngestedRecordRepository();
    const provider = fakeProvider('fake', { error: new Error('source unreachable') });

    const summary = await runProvider(provider, { sink, logger: silentLogger });

    assert.equal(summary.status, 'failed');
    assert.equal(summary.error, 'source unreachable');
    assert.equal(summary.saved, 0);
    assert.equal(await sink.count(), 0);
  });

  test('a failure while saving is captured too', async () => {
    const sink = {
      async saveMany() {
        throw new Error('disk on fire');
      },
    };
    const provider = fakeProvider('fake', { records: [record()] });

    const summary = await runProvider(provider, { sink, logger: silentLogger });

    assert.equal(summary.status, 'failed');
    assert.equal(summary.error, 'disk on fire');
  });

  test('partial failures are counted and the run still succeeds', async () => {
    const sink = createMockIngestedRecordRepository();
    const provider = fakeProvider('fake', {
      records: [record()],
      failures: [{ item: 'garlic', message: 'HTTP 500' }],
    });

    const summary = await runProvider(provider, { sink, logger: silentLogger });

    assert.equal(summary.status, 'ok');
    assert.equal(summary.partialFailures, 1);
    assert.equal(summary.saved, 1);
  });

  test('reports whether the provider is simulated', async () => {
    const sink = createMockIngestedRecordRepository();

    const real = await runProvider(fakeProvider('real'), { sink, logger: silentLogger });
    const simulated = await runProvider(fakeProvider('sim', { simulated: true }), { sink, logger: silentLogger });

    assert.equal(real.simulated, false);
    assert.equal(simulated.simulated, true);
  });

  test('measures duration with the supplied clock', async () => {
    const times = [1000, 1250];
    const summary = await runProvider(fakeProvider('fake'), {
      sink: createMockIngestedRecordRepository(),
      logger: silentLogger,
      now: () => times.shift(),
    });

    assert.equal(summary.durationMs, 250);
  });

  test('logs the start, the outcome, and failures under the provider name', async () => {
    const { lines, logger } = capturingLogger();
    const sink = createMockIngestedRecordRepository();

    await runProvider(fakeProvider('good', { records: [record()] }), { sink, logger });
    await runProvider(fakeProvider('bad', { error: new Error('boom') }), { sink, logger });

    assert.ok(lines.some((line) => /INFO\s+\[ingestion:good\] starting/.test(line)));
    assert.ok(lines.some((line) => /INFO\s+\[ingestion:good\] finished .*"saved":1/.test(line)));
    assert.ok(lines.some((line) => /ERROR\s+\[ingestion:bad\] failed .*"error":"boom"/.test(line)));
  });
});

describe('runSync', () => {
  test('one failing provider does not stop the others', async () => {
    const sink = createMockIngestedRecordRepository();
    const providers = [
      fakeProvider('first', { records: [record({ externalId: 'a' })] }),
      fakeProvider('broken', { error: new Error('boom') }),
      fakeProvider('last', { records: [record({ externalId: 'b' })] }),
    ];

    const { ok, results } = await runSync({ providers, sink, logger: silentLogger });

    assert.equal(ok, false);
    assert.deepEqual(
      results.map((result) => [result.provider, result.status]),
      [
        ['first', 'ok'],
        ['broken', 'failed'],
        ['last', 'ok'],
      ],
    );
    assert.equal(await sink.count(), 2);
  });

  test('ok is true when every provider succeeds', async () => {
    const { ok } = await runSync({
      providers: [fakeProvider('a'), fakeProvider('b')],
      sink: createMockIngestedRecordRepository(),
      logger: silentLogger,
    });

    assert.equal(ok, true);
  });

  test('records from different sources are kept separately', async () => {
    const sink = createMockIngestedRecordRepository();
    const same = record({ externalId: 'p1' });

    await runSync({
      providers: [fakeProvider('source-a', { records: [same] }), fakeProvider('source-b', { records: [same] })],
      sink,
      logger: silentLogger,
    });

    assert.equal(await sink.count(), 2);
  });
});

describe('createScheduler', () => {
  /** Stand-in for node-cron that records what was scheduled. */
  function fakeCron({ valid = () => true } = {}) {
    const scheduled = [];
    return {
      scheduled,
      validate: (expression) => valid(expression),
      schedule(expression, task, options) {
        const entry = { expression, task, options, stopped: false, stop: () => (entry.stopped = true) };
        scheduled.push(entry);
        return entry;
      },
    };
  }

  const providers = [fakeProvider('alpha'), fakeProvider('beta')];
  const schedules = { alpha: '0 3 * * *', beta: '*/30 * * * *' };

  test('schedules each provider with its own expression, without overlap', () => {
    const cron = fakeCron();
    createScheduler({ providers, schedules, runProvider: async () => {}, logger: silentLogger, cron }).start();

    assert.deepEqual(
      cron.scheduled.map((entry) => [entry.options.name, entry.expression, entry.options.noOverlap]),
      [
        ['alpha', '0 3 * * *', true],
        ['beta', '*/30 * * * *', true],
      ],
    );
  });

  test('a scheduled tick runs that provider', async () => {
    const cron = fakeCron();
    const ran = [];
    createScheduler({ providers, schedules, runProvider: async (provider) => ran.push(provider.name), logger: silentLogger, cron }).start();

    await cron.scheduled[1].task();

    assert.deepEqual(ran, ['beta']);
  });

  test('a crashing run is logged and does not escape the timer', async () => {
    const cron = fakeCron();
    const { lines, logger } = capturingLogger();
    createScheduler({
      providers,
      schedules,
      runProvider: async () => {
        throw new Error('unexpected');
      },
      logger,
      cron,
    }).start();

    await assert.doesNotReject(cron.scheduled[0].task());
    assert.ok(lines.some((line) => /ERROR.*scheduled run crashed.*unexpected/.test(line)));
  });

  test('rejects an invalid cron expression before scheduling anything', () => {
    const cron = fakeCron({ valid: (expression) => expression !== 'every day' });

    assert.throws(
      () => createScheduler({ providers, schedules: { ...schedules, beta: 'every day' }, runProvider: async () => {}, logger: silentLogger, cron }),
      /Invalid schedule "every day" for provider "beta"/,
    );
    assert.equal(cron.scheduled.length, 0);
  });

  test('rejects a provider with no schedule', () => {
    assert.throws(
      () => createScheduler({ providers, schedules: { alpha: '0 3 * * *' }, runProvider: async () => {}, logger: silentLogger, cron: fakeCron() }),
      /No schedule configured for provider "beta"/,
    );
  });

  test('stop cancels every task, and start is safe to call twice', () => {
    const cron = fakeCron();
    const scheduler = createScheduler({ providers, schedules, runProvider: async () => {}, logger: silentLogger, cron });

    scheduler.start();
    scheduler.start();
    assert.equal(cron.scheduled.length, 2);

    scheduler.stop();
    assert.ok(cron.scheduled.every((entry) => entry.stopped));
  });

  test('accepts the default schedules with the real cron library', () => {
    const config = loadIngestionConfig({});
    const real = [fakeProvider('usda-fdc'), fakeProvider('simulated-inventory')];

    // Construction validates the expressions; nothing is started.
    assert.doesNotThrow(() => createScheduler({ providers: real, schedules: config.schedules, runProvider: async () => {}, logger: silentLogger }));
  });

  test('the real cron library rejects a malformed expression', () => {
    assert.throws(
      () => createScheduler({ providers: [fakeProvider('alpha')], schedules: { alpha: 'not a schedule' }, runProvider: async () => {}, logger: silentLogger }),
      /Invalid schedule/,
    );
  });
});

describe('loadIngestionConfig', () => {
  test('has working defaults with nothing set', () => {
    const config = loadIngestionConfig({});

    assert.deepEqual(config.providers, ['usda-fdc', 'simulated-inventory']);
    assert.equal(config.usda.apiKey, null);
    assert.equal(config.usda.queries, null);
    assert.equal(config.usda.pageSize, 25);
    assert.equal(config.http.maxRetries, 3);
    assert.equal(config.logLevel, 'info');
    assert.ok(config.http.userAgent.length > 0);
  });

  test('never has a built-in API key', () => {
    assert.equal(loadIngestionConfig({}).usda.apiKey, null);
    assert.equal(loadIngestionConfig({ FDC_API_KEY: '' }).usda.apiKey, null);
  });

  test('reads provider selection, schedules, and USDA settings from the environment', () => {
    const config = loadIngestionConfig({
      INGEST_PROVIDERS: 'simulated-inventory',
      INGEST_SCHEDULE_SIMULATED_INVENTORY: '*/5 * * * *',
      FDC_API_KEY: 'abc123',
      FDC_QUERIES: 'whole milk, butter',
      FDC_PAGE_SIZE: '50',
      INGEST_USER_AGENT: 'MyApp/2.0 (contact@example.com)',
      SIMULATED_SEED: '42',
    });

    assert.deepEqual(config.providers, ['simulated-inventory']);
    assert.equal(config.schedules['simulated-inventory'], '*/5 * * * *');
    assert.equal(config.schedules['usda-fdc'], '0 3 * * *');
    assert.equal(config.usda.apiKey, 'abc123');
    assert.deepEqual(config.usda.queries, ['whole milk', 'butter']);
    assert.equal(config.usda.pageSize, 50);
    assert.equal(config.http.userAgent, 'MyApp/2.0 (contact@example.com)');
    assert.equal(config.simulated.seed, 42);
  });

  test('the default request spacing stays under the documented USDA limit', () => {
    const { minIntervalMs } = loadIngestionConfig({}).usda;
    const requestsPerHour = (60 * 60 * 1000) / minIntervalMs;

    assert.ok(requestsPerHour <= 1000);
  });

  test('rejects unknown providers and out-of-range numbers', () => {
    assert.throws(() => loadIngestionConfig({ INGEST_PROVIDERS: 'walmart-scraper' }), /Unknown provider "walmart-scraper"/);
    assert.throws(() => loadIngestionConfig({ FDC_PAGE_SIZE: '500' }), /Invalid FDC_PAGE_SIZE/);
    assert.throws(() => loadIngestionConfig({ INGEST_MAX_RETRIES: '-1' }), /Invalid INGEST_MAX_RETRIES/);
    assert.throws(() => loadIngestionConfig({ INGEST_TIMEOUT_MS: 'soon' }), /Invalid INGEST_TIMEOUT_MS/);
  });

  test('scheduleVariable derives the environment variable name', () => {
    assert.equal(scheduleVariable('usda-fdc'), 'INGEST_SCHEDULE_USDA_FDC');
    assert.equal(scheduleVariable('simulated-inventory'), 'INGEST_SCHEDULE_SIMULATED_INVENTORY');
  });
});

describe('createLogger', () => {
  test('writes timestamped, leveled lines with JSON context', () => {
    const { lines, logger } = capturingLogger('info');

    logger.info('hello', { count: 3 });

    assert.equal(lines.length, 1);
    assert.match(lines[0], /^\d{4}-\d{2}-\d{2}T[\d:.]+Z INFO  \[ingestion\] hello \{"count":3\}$/);
  });

  test('suppresses messages below the configured level', () => {
    const { lines, logger } = capturingLogger('warn');

    logger.debug('no');
    logger.info('no');
    logger.warn('yes');
    logger.error('yes');

    assert.equal(lines.length, 2);
  });

  test('silent suppresses everything', () => {
    const { lines, logger } = capturingLogger('silent');

    logger.error('nothing');

    assert.equal(lines.length, 0);
  });

  test('child loggers extend the name and share the level and output', () => {
    const { lines, logger } = capturingLogger('info');

    logger.child('sync').child('usda').info('nested');
    logger.child('sync').debug('hidden');

    assert.equal(lines.length, 1);
    assert.match(lines[0], /\[ingestion:sync:usda\] nested$/);
  });

  test('rejects an unknown level', () => {
    assert.throws(() => createLogger({ level: 'verbose' }), /Invalid log level/);
  });
});

describe('ingested record repository (mock)', () => {
  const normalized = (overrides = {}) => ({ source: 's', externalId: 'p1', gtin: null, storeId: null, name: 'Thing', ...overrides });

  test('inserts new records and replaces ones with the same identity', async () => {
    const repository = createMockIngestedRecordRepository();

    assert.deepEqual(await repository.saveMany([normalized(), normalized({ externalId: 'p2' })]), { inserted: 2, updated: 0 });
    assert.deepEqual(await repository.saveMany([normalized({ name: 'Renamed' }), normalized({ externalId: 'p3' })]), {
      inserted: 1,
      updated: 1,
    });

    assert.equal(await repository.count(), 3);
    const all = await repository.findAll();
    assert.equal(all.find((item) => item.externalId === 'p1').name, 'Renamed');
  });

  test('stored data cannot be changed through returned or supplied objects', async () => {
    const repository = createMockIngestedRecordRepository();
    const input = normalized();
    await repository.saveMany([input]);

    input.name = 'changed after saving';
    (await repository.findAll())[0].name = 'changed through result';

    assert.equal((await repository.findAll())[0].name, 'Thing');
  });

  test('starts empty', async () => {
    const repository = createMockIngestedRecordRepository();

    assert.equal(await repository.count(), 0);
    assert.deepEqual(await repository.findAll(), []);
  });
});
