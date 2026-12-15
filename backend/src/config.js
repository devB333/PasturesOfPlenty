// Reads and validates environment variables in one place, so the rest of the
// application never touches process.env directly.

const NODE_ENVS = ['development', 'test', 'production'];

function parsePort(value, name = 'PORT') {
  const port = Number(value);
  if (!Number.isInteger(port) || port < 0 || port > 65535) {
    throw new Error(`Invalid ${name} "${value}": expected an integer between 0 and 65535.`);
  }
  return port;
}

function parseNodeEnv(value) {
  if (!NODE_ENVS.includes(value)) {
    throw new Error(`Invalid NODE_ENV "${value}": expected one of ${NODE_ENVS.join(', ')}.`);
  }
  return value;
}

function parseList(value) {
  return value
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
}

function parsePositiveNumber(name, value) {
  const number = Number(value);
  if (value.trim() === '' || !Number.isFinite(number) || number <= 0) {
    throw new Error(`Invalid ${name} "${value}": expected a number greater than 0.`);
  }
  return number;
}

/** How old an inventory observation may be before it is labeled aging, then stale. */
function parseFreshness(env) {
  const freshHours = parsePositiveNumber('INVENTORY_FRESH_HOURS', env.INVENTORY_FRESH_HOURS ?? '24');
  const staleHours = parsePositiveNumber('INVENTORY_STALE_HOURS', env.INVENTORY_STALE_HOURS ?? '72');
  if (staleHours <= freshHours) {
    throw new Error(
      `Invalid INVENTORY_STALE_HOURS "${staleHours}": expected a value greater than INVENTORY_FRESH_HOURS (${freshHours}).`,
    );
  }
  return Object.freeze({ freshHours, staleHours });
}

function parseBoolean(name, value) {
  if (value === 'true') return true;
  if (value === 'false') return false;
  throw new Error(`Invalid ${name} "${value}": expected true or false.`);
}

const DATA_SOURCES = ['mock', 'mysql'];

function parseDataSource(value) {
  if (!DATA_SOURCES.includes(value)) {
    throw new Error(`Invalid DATA_SOURCE "${value}": expected one of ${DATA_SOURCES.join(', ')}.`);
  }
  return value;
}

/** Connection settings for the MySQL database. Read only when DATA_SOURCE is mysql. */
function parseDatabase(env) {
  if (!env.DB_USER) {
    throw new Error('DATA_SOURCE is "mysql" but DB_USER is not set. Add the DB_* settings to backend/.env.');
  }
  return Object.freeze({
    host: env.DB_HOST ?? '127.0.0.1',
    port: parsePort(env.DB_PORT ?? '3306', 'DB_PORT'),
    user: env.DB_USER,
    password: env.DB_PASSWORD ?? '',
    name: env.DB_NAME ?? 'grocery_db',
    // Needed for a database on another machine. See repositories/mysql/db.js.
    ssl: parseBoolean('DB_SSL', env.DB_SSL ?? 'false'),
  });
}

/**
 * Builds the application configuration. Throws on invalid values so a
 * misconfigured server fails at startup instead of misbehaving later.
 *
 * @param {Record<string, string | undefined>} env
 */
export function loadConfig(env = process.env) {
  const dataSource = parseDataSource(env.DATA_SOURCE ?? 'mock');

  return Object.freeze({
    // 'mock' serves the in-memory mock data; 'mysql' serves the database.
    dataSource,
    database: dataSource === 'mysql' ? parseDatabase(env) : null,
    nodeEnv: parseNodeEnv(env.NODE_ENV ?? 'development'),
    port: parsePort(env.PORT ?? '3000'),
    host: env.HOST ?? '0.0.0.0',
    corsOrigins: parseList(env.CORS_ORIGIN ?? 'http://localhost:8081'),
    freshness: parseFreshness(env),
  });
}
