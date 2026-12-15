// Environment configuration for the ingestion process. Separate from
// src/config.js because ingestion runs as its own process with its own
// settings, but the approach is the same: read once, validate, fail early.

export const PROVIDER_NAMES = ['usda-fdc', 'simulated-inventory'];

// Default refresh schedules (cron syntax: minute hour day-of-month month day-of-week).
const DEFAULT_SCHEDULES = {
  // Catalog data changes slowly: once a day, at 03:00.
  'usda-fdc': '0 3 * * *',
  // Inventory is the fast-moving part: every 30 minutes.
  'simulated-inventory': '*/30 * * * *',
};

/** 'usda-fdc' -> 'INGEST_SCHEDULE_USDA_FDC' */
export const scheduleVariable = (providerName) =>
  `INGEST_SCHEDULE_${providerName.toUpperCase().replace(/-/g, '_')}`;

function parseInteger(name, value, { min, max = Number.MAX_SAFE_INTEGER }) {
  const number = Number(value);
  if (!Number.isInteger(number) || number < min || number > max) {
    throw new Error(`Invalid ${name} "${value}": expected an integer between ${min} and ${max}.`);
  }
  return number;
}

function parseList(value) {
  return value
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
}

/**
 * @param {Record<string, string | undefined>} env
 */
export function loadIngestionConfig(env = process.env) {
  const providers = parseList(env.INGEST_PROVIDERS ?? PROVIDER_NAMES.join(','));
  for (const name of providers) {
    if (!PROVIDER_NAMES.includes(name)) {
      throw new Error(`Unknown provider "${name}" in INGEST_PROVIDERS: expected any of ${PROVIDER_NAMES.join(', ')}.`);
    }
  }

  const schedules = Object.fromEntries(
    PROVIDER_NAMES.map((name) => [name, env[scheduleVariable(name)] ?? DEFAULT_SCHEDULES[name]]),
  );

  return Object.freeze({
    providers,
    schedules,
    logLevel: env.INGEST_LOG_LEVEL ?? 'info',

    http: Object.freeze({
      // Sent with every outbound request so providers can identify the client.
      userAgent: env.INGEST_USER_AGENT ?? 'GroceryAppIngestion/0.1',
      maxRetries: parseInteger('INGEST_MAX_RETRIES', env.INGEST_MAX_RETRIES ?? '3', { min: 0, max: 10 }),
      baseDelayMs: parseInteger('INGEST_RETRY_BASE_MS', env.INGEST_RETRY_BASE_MS ?? '1000', { min: 1 }),
      timeoutMs: parseInteger('INGEST_TIMEOUT_MS', env.INGEST_TIMEOUT_MS ?? '15000', { min: 1 }),
    }),

    usda: Object.freeze({
      // No default: without a key the provider is skipped, with an explanation.
      apiKey: env.FDC_API_KEY || null,
      // null means "search for every ingredient the application knows about".
      queries: env.FDC_QUERIES ? parseList(env.FDC_QUERIES) : null,
      pageSize: parseInteger('FDC_PAGE_SIZE', env.FDC_PAGE_SIZE ?? '25', { min: 1, max: 200 }),
      // Minimum gap between requests. 4000 ms is 900 requests/hour, under the
      // documented 1,000/hour limit for a registered key.
      minIntervalMs: parseInteger('FDC_MIN_INTERVAL_MS', env.FDC_MIN_INTERVAL_MS ?? '4000', { min: 0 }),
    }),

    simulated: Object.freeze({
      seed: parseInteger('SIMULATED_SEED', env.SIMULATED_SEED ?? '1', { min: 0 }),
    }),
  });
}
