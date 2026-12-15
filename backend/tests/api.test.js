import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { startTestServer } from './helpers/testServer.js';

describe('HTTP API', () => {
  let server;

  before(async () => {
    server = await startTestServer({ CORS_ORIGIN: 'http://localhost:8081' });
  });

  after(async () => {
    await server.close();
  });

  describe('GET /api/health', () => {
    test('responds 200 with the success envelope', async () => {
      const res = await fetch(`${server.baseUrl}/api/health`);
      const body = await res.json();

      assert.equal(res.status, 200);
      assert.match(res.headers.get('content-type'), /application\/json/);
      assert.equal(body.success, true);
      assert.equal(body.data.status, 'ok');
      assert.equal(body.data.environment, 'test');
    });

    test('reports that data is served by the mock repositories', async () => {
      const res = await fetch(`${server.baseUrl}/api/health`);
      const { data } = await res.json();

      assert.equal(data.dataSource, 'mock');
    });

    test('with mock data, says where the mock stores are', async () => {
      const res = await fetch(`${server.baseUrl}/api/health`);
      const { data } = await res.json();

      assert.deepEqual(data.demoLocation, {
        latitude: 39.9612,
        longitude: -82.9988,
        label: 'Demo area (mock stores)',
        zip: '43215',
      });
    });

    test('includes a valid timestamp and a non-negative uptime', async () => {
      const res = await fetch(`${server.baseUrl}/api/health`);
      const { data } = await res.json();

      assert.ok(!Number.isNaN(Date.parse(data.timestamp)));
      assert.ok(data.uptimeSeconds >= 0);
    });
  });

  describe('error handling', () => {
    test('unknown routes return 404 with the error envelope', async () => {
      const res = await fetch(`${server.baseUrl}/api/does-not-exist`);
      const body = await res.json();

      assert.equal(res.status, 404);
      assert.equal(body.success, false);
      assert.equal(body.error.code, 'NOT_FOUND');
      assert.match(body.error.message, /GET \/api\/does-not-exist/);
    });

    test('malformed JSON bodies return 400 with the error envelope', async () => {
      const res = await fetch(`${server.baseUrl}/api/health`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: '{ not json',
      });
      const body = await res.json();

      assert.equal(res.status, 400);
      assert.equal(body.success, false);
      assert.equal(body.error.code, 'INVALID_JSON');
    });
  });

  describe('CORS', () => {
    test('allows a configured origin', async () => {
      const res = await fetch(`${server.baseUrl}/api/health`, {
        headers: { Origin: 'http://localhost:8081' },
      });

      assert.equal(res.headers.get('access-control-allow-origin'), 'http://localhost:8081');
    });

    test('does not allow an unlisted origin', async () => {
      const res = await fetch(`${server.baseUrl}/api/health`, {
        headers: { Origin: 'http://evil.example' },
      });

      assert.equal(res.headers.get('access-control-allow-origin'), null);
    });

    test('answers preflight requests with 204', async () => {
      const res = await fetch(`${server.baseUrl}/api/health`, {
        method: 'OPTIONS',
        headers: {
          Origin: 'http://localhost:8081',
          'Access-Control-Request-Method': 'POST',
        },
      });

      assert.equal(res.status, 204);
      assert.equal(res.headers.get('access-control-allow-origin'), 'http://localhost:8081');
    });

    test('a wildcard configuration allows any origin', async () => {
      const wildcard = await startTestServer({ CORS_ORIGIN: '*' });
      try {
        const res = await fetch(`${wildcard.baseUrl}/api/health`, {
          headers: { Origin: 'http://anything.example' },
        });
        assert.equal(res.headers.get('access-control-allow-origin'), '*');
      } finally {
        await wildcard.close();
      }
    });
  });
});
