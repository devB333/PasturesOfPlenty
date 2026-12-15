// HTTP client for provider adapters. Every outbound request made by the
// ingestion pipeline goes through here, so every provider gets the same
// politeness guarantees:
//
//   - an identifying User-Agent,
//   - rate limiting (a minimum gap between requests),
//   - a timeout per attempt,
//   - retries with exponential backoff for transient failures only.
//
// It never retries a request the server has refused (401, 403, 404, ...):
// a refusal is an answer, not an obstacle to get around.

/** Thrown when a request ultimately fails. */
export class HttpRequestError extends Error {
  /**
   * @param {string} message
   * @param {{ url: string, status?: number | null, attempts: number, cause?: unknown }} info
   *   status is null when no HTTP response was received (network error, timeout).
   */
  constructor(message, { url, status = null, attempts, cause }) {
    super(message, { cause });
    this.name = 'HttpRequestError';
    this.url = url;
    this.status = status;
    this.attempts = attempts;
  }
}

// Statuses that signal a temporary condition worth retrying.
const RETRYABLE_STATUSES = new Set([408, 425, 429, 500, 502, 503, 504]);

const defaultSleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Reads a Retry-After header, which is either a number of seconds or an HTTP date.
 * @returns {number | null} milliseconds to wait, or null if absent/unparseable
 */
function parseRetryAfter(value, nowMs) {
  if (!value) return null;
  const seconds = Number(value);
  if (Number.isFinite(seconds)) return Math.max(0, seconds * 1000);
  const date = Date.parse(value);
  return Number.isNaN(date) ? null : Math.max(0, date - nowMs);
}

/**
 * @param {{
 *   userAgent: string,
 *   minIntervalMs?: number,   // minimum gap between request starts (rate limit)
 *   maxRetries?: number,      // retries after the first attempt
 *   baseDelayMs?: number,     // backoff: base * 2^attempt, with jitter
 *   maxDelayMs?: number,      // upper bound for any single wait
 *   timeoutMs?: number,       // per attempt
 *   logger?: { debug: Function, warn: Function },
 *   fetchImpl?: typeof fetch, // the next four exist so tests can run instantly
 *   sleep?: (ms: number) => Promise<void>,
 *   now?: () => number,
 *   random?: () => number,
 * }} options
 */
export function createHttpClient({
  userAgent,
  minIntervalMs = 0,
  maxRetries = 3,
  baseDelayMs = 1000,
  maxDelayMs = 30_000,
  timeoutMs = 15_000,
  logger,
  fetchImpl = fetch,
  sleep = defaultSleep,
  now = Date.now,
  random = Math.random,
}) {
  if (!userAgent) throw new Error('createHttpClient requires a userAgent.');

  // Earliest time the next request may start. Each caller reserves the next
  // slot before waiting, so concurrent callers are spaced out correctly too.
  let nextSlotAt = 0;

  async function waitForRateLimit() {
    const current = now();
    const startAt = Math.max(current, nextSlotAt);
    nextSlotAt = startAt + minIntervalMs;
    if (startAt > current) await sleep(startAt - current);
  }

  function backoffDelay(attempt) {
    const exponential = Math.min(maxDelayMs, baseDelayMs * 2 ** attempt);
    // "Equal jitter": half fixed, half random, so simultaneous clients spread out.
    return exponential / 2 + random() * (exponential / 2);
  }

  /**
   * GETs a URL and returns the parsed JSON body.
   * Throws HttpRequestError on a non-2xx response, an unreadable body, or
   * when retries are exhausted.
   */
  async function getJson(url, { headers = {} } = {}) {
    let lastError;

    for (let attempt = 0; attempt <= maxRetries; attempt += 1) {
      const attempts = attempt + 1;
      await waitForRateLimit();

      let response;
      try {
        response = await fetchImpl(url, {
          headers: { Accept: 'application/json', 'User-Agent': userAgent, ...headers },
          signal: AbortSignal.timeout(timeoutMs),
        });
      } catch (cause) {
        // No response at all: DNS failure, connection reset, or timeout.
        const reason = cause?.name === 'TimeoutError' ? `timed out after ${timeoutMs}ms` : 'network error';
        lastError = new HttpRequestError(`GET ${url} failed: ${reason}.`, { url, attempts, cause });
        if (attempt === maxRetries) break;
        const delay = backoffDelay(attempt);
        logger?.warn('request failed, retrying', { url, reason, attempt: attempts, delayMs: Math.round(delay) });
        await sleep(delay);
        continue;
      }

      if (response.ok) {
        try {
          return await response.json();
        } catch (cause) {
          throw new HttpRequestError(`GET ${url} returned a body that is not valid JSON.`, {
            url,
            status: response.status,
            attempts,
            cause,
          });
        }
      }

      lastError = new HttpRequestError(`GET ${url} failed with HTTP ${response.status}.`, {
        url,
        status: response.status,
        attempts,
      });

      if (!RETRYABLE_STATUSES.has(response.status) || attempt === maxRetries) break;

      // Prefer the server's own instruction over our backoff schedule.
      const retryAfter = parseRetryAfter(response.headers.get('retry-after'), now());
      const delay = Math.min(maxDelayMs, retryAfter ?? backoffDelay(attempt));
      logger?.warn('request failed, retrying', {
        url,
        status: response.status,
        attempt: attempts,
        delayMs: Math.round(delay),
      });
      await sleep(delay);
    }

    throw lastError;
  }

  return { getJson };
}
