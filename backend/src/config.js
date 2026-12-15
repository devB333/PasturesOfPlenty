// Reads and validates environment variables in one place, so the rest of the
// application never touches process.env directly.

const NODE_ENVS = ['development', 'test', 'production'];

function parsePort(value) {
  const port = Number(value);
  if (!Number.isInteger(port) || port < 0 || port > 65535) {
    throw new Error(`Invalid PORT "${value}": expected an integer between 0 and 65535.`);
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

/**
 * Builds the application configuration. Throws on invalid values so a
 * misconfigured server fails at startup instead of misbehaving later.
 *
 * @param {Record<string, string | undefined>} env
 */
export function loadConfig(env = process.env) {
  return Object.freeze({
    nodeEnv: parseNodeEnv(env.NODE_ENV ?? 'development'),
    port: parsePort(env.PORT ?? '3000'),
    host: env.HOST ?? '0.0.0.0',
    corsOrigins: parseList(env.CORS_ORIGIN ?? 'http://localhost:8081'),
    freshness: parseFreshness(env),
  });
}
