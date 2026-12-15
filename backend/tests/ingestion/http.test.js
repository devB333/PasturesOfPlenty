import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { createHttpClient, HttpRequestError } from '../../ingestion/http.js';

const json = (body, status = 200, headers = {}) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', ...headers } });

/**
 * Builds a client whose network, clock, and randomness are all fake, so
 * retry and rate-limit behavior can be observed without real waiting.
 *
 * `responses` is a queue: each entry is a Response, an Error to throw, or a
 * function returning either.
 */
function harness(responses, { frozenClock = false, ...options } = {}) {
  const calls = []; // { url, headers, at }
  const sleeps = []; // every delay requested, in ms
  let clock = 1_000_000;

  const client = createHttpClient({
    userAgent: 'TestAgent/1.0',
    baseDelayMs: 100,
    maxDelayMs: 10_000,
    maxRetries: 3,
    // random() = 1 makes the jittered delay equal the full exponential value.
    random: () => 1,
    ...options,
    fetchImpl: async (url, init) => {
      calls.push({ url, headers: init.headers, at: clock });
      const next = responses.shift();
      if (next === undefined) throw new Error('test harness: no more responses queued');
      const value = typeof next === 'function' ? next() : next;
      if (value instanceof Error) throw value;
      return value;
    },
    sleep: async (ms) => {
      sleeps.push(ms);
      // Sleeping normally moves the fake clock forward. That models one
      // caller at a time; tests with simultaneous callers freeze the clock
      // and inspect the requested delays instead.
      if (!frozenClock) clock += ms;
    },
    now: () => clock,
  });

  return { client, calls, sleeps };
}

const networkError = () => new TypeError('fetch failed');
const timeoutError = () => Object.assign(new Error('timed out'), { name: 'TimeoutError' });

describe('createHttpClient', () => {
  test('requires a User-Agent', () => {
    assert.throws(() => createHttpClient({}), /userAgent/);
  });

  test('returns parsed JSON and sends the User-Agent and custom headers', async () => {
    const { client, calls } = harness([json({ hello: 'world' })]);

    const body = await client.getJson('https://api.example/items', { headers: { 'X-Api-Key': 'secret' } });

    assert.deepEqual(body, { hello: 'world' });
    assert.equal(calls.length, 1);
    assert.equal(calls[0].headers['User-Agent'], 'TestAgent/1.0');
    assert.equal(calls[0].headers['X-Api-Key'], 'secret');
  });
});

describe('retries with exponential backoff', () => {
  test('retries a server error and succeeds', async () => {
    const { client, calls, sleeps } = harness([json({}, 503), json({ ok: true })]);

    assert.deepEqual(await client.getJson('https://api.example/x'), { ok: true });
    assert.equal(calls.length, 2);
    assert.deepEqual(sleeps, [100]);
  });

  test('doubles the delay on each attempt', async () => {
    const { client, sleeps } = harness([json({}, 500), json({}, 502), json({}, 504), json({ ok: true })]);

    await client.getJson('https://api.example/x');

    assert.deepEqual(sleeps, [100, 200, 400]);
  });

  test('caps the delay at maxDelayMs', async () => {
    const { client, sleeps } = harness([json({}, 500), json({}, 500), json({}, 500), json({ ok: true })], {
      baseDelayMs: 4000,
      maxDelayMs: 5000,
    });

    await client.getJson('https://api.example/x');

    assert.deepEqual(sleeps, [4000, 5000, 5000]);
  });

  test('applies jitter: the delay is between half and all of the exponential value', async () => {
    const { client, sleeps } = harness([json({}, 500), json({ ok: true })], { random: () => 0 });

    await client.getJson('https://api.example/x');

    assert.deepEqual(sleeps, [50]);
  });

  test('retries network errors and timeouts', async () => {
    const { client, calls } = harness([networkError, timeoutError, json({ ok: true })]);

    assert.deepEqual(await client.getJson('https://api.example/x'), { ok: true });
    assert.equal(calls.length, 3);
  });

  test('gives up after maxRetries and reports the last failure', async () => {
    const { client, calls } = harness([json({}, 503), json({}, 503), json({}, 503), json({}, 503)]);

    await assert.rejects(client.getJson('https://api.example/x'), (error) => {
      assert.ok(error instanceof HttpRequestError);
      assert.equal(error.status, 503);
      assert.equal(error.attempts, 4);
      assert.equal(error.url, 'https://api.example/x');
      return true;
    });
    assert.equal(calls.length, 4); // 1 attempt + 3 retries
  });

  test('a persistent network failure has no status', async () => {
    const { client } = harness([networkError, networkError], { maxRetries: 1 });

    await assert.rejects(client.getJson('https://api.example/x'), (error) => {
      assert.equal(error.status, null);
      assert.match(error.message, /network error/);
      return true;
    });
  });

  test('a timeout is reported as a timeout', async () => {
    const { client } = harness([timeoutError], { maxRetries: 0, timeoutMs: 1234 });

    await assert.rejects(client.getJson('https://api.example/x'), /timed out after 1234ms/);
  });

  test('maxRetries: 0 means a single attempt', async () => {
    const { client, calls, sleeps } = harness([json({}, 503)], { maxRetries: 0 });

    await assert.rejects(client.getJson('https://api.example/x'));
    assert.equal(calls.length, 1);
    assert.deepEqual(sleeps, []);
  });
});

describe('refusals are not retried', () => {
  for (const status of [400, 401, 403, 404]) {
    test(`HTTP ${status} fails immediately`, async () => {
      const { client, calls, sleeps } = harness([json({ error: 'no' }, status)]);

      await assert.rejects(client.getJson('https://api.example/x'), (error) => {
        assert.equal(error.status, status);
        assert.equal(error.attempts, 1);
        return true;
      });
      assert.equal(calls.length, 1);
      assert.deepEqual(sleeps, []);
    });
  }
});

describe('rate limiting responses (HTTP 429)', () => {
  test('waits for the number of seconds in Retry-After', async () => {
    const { client, sleeps } = harness([json({}, 429, { 'retry-after': '7' }), json({ ok: true })]);

    await client.getJson('https://api.example/x');

    assert.deepEqual(sleeps, [7000]);
  });

  test('understands Retry-After given as a date', async () => {
    // The harness clock starts at 1,000,000 ms after the epoch.
    const retryAt = new Date(1_000_000 + 3000).toUTCString();
    const { client, sleeps } = harness([json({}, 429, { 'retry-after': retryAt }), json({ ok: true })]);

    await client.getJson('https://api.example/x');

    assert.deepEqual(sleeps, [3000]);
  });

  test('never waits longer than maxDelayMs, whatever the server asks', async () => {
    const { client, sleeps } = harness([json({}, 429, { 'retry-after': '3600' }), json({ ok: true })]);

    await client.getJson('https://api.example/x');

    assert.deepEqual(sleeps, [10_000]);
  });

  test('falls back to backoff when there is no Retry-After', async () => {
    const { client, sleeps } = harness([json({}, 429), json({ ok: true })]);

    await client.getJson('https://api.example/x');

    assert.deepEqual(sleeps, [100]);
  });
});

describe('malformed responses', () => {
  test('a 200 with a non-JSON body fails without retrying', async () => {
    const { client, calls } = harness([new Response('<html>Sign in</html>', { status: 200 })]);

    await assert.rejects(client.getJson('https://api.example/x'), /not valid JSON/);
    assert.equal(calls.length, 1);
  });
});

describe('request spacing (minIntervalMs)', () => {
  test('spaces sequential requests at least minIntervalMs apart', async () => {
    const { client, calls } = harness([json({}), json({}), json({})], { minIntervalMs: 1000 });

    await client.getJson('https://api.example/1');
    await client.getJson('https://api.example/2');
    await client.getJson('https://api.example/3');

    assert.deepEqual(
      calls.map((call) => call.at - calls[0].at),
      [0, 1000, 2000],
    );
  });

  test('spaces concurrent requests too', async () => {
    const { client, sleeps } = harness([json({}), json({}), json({})], { minIntervalMs: 500, frozenClock: true });

    // Three requests issued at the same instant.
    await Promise.all([
      client.getJson('https://api.example/1'),
      client.getJson('https://api.example/2'),
      client.getJson('https://api.example/3'),
    ]);

    // The first goes at once; the others are told to wait one and two intervals.
    assert.deepEqual(sleeps, [500, 1000]);
  });

  test('does not wait when requests are already far enough apart', async () => {
    const { client, sleeps } = harness([json({})], { minIntervalMs: 1000 });

    await client.getJson('https://api.example/1');

    assert.deepEqual(sleeps, []);
  });

  test('retries are spaced as well', async () => {
    const { client, calls } = harness([json({}, 503), json({ ok: true })], { minIntervalMs: 5000, baseDelayMs: 100 });

    await client.getJson('https://api.example/x');

    assert.ok(calls[1].at - calls[0].at >= 5000);
  });
});
