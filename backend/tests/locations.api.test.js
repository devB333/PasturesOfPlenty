import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { startTestServer } from './helpers/testServer.js';

describe('GET /api/locations/zip/:zip', () => {
  let server;
  const get = async (path) => {
    const res = await fetch(`${server.baseUrl}${path}`);
    return { status: res.status, body: await res.json() };
  };

  before(async () => {
    server = await startTestServer();
  });
  after(async () => {
    await server.close();
  });

  test('returns the coordinates of a ZIP code', async () => {
    const { status, body } = await get('/api/locations/zip/43215');

    assert.equal(status, 200);
    assert.deepEqual(body, { success: true, data: { zip: '43215', latitude: 39.9669, longitude: -83.013 } });
  });

  test('accepts ZIP+4 and answers for the five-digit ZIP', async () => {
    const { status, body } = await get('/api/locations/zip/43215-1234');

    assert.equal(status, 200);
    assert.equal(body.data.zip, '43215');
  });

  test('a ZIP code that is not in the table is a 404', async () => {
    const { status, body } = await get('/api/locations/zip/00000');

    assert.equal(status, 404);
    assert.equal(body.success, false);
    assert.equal(body.error.code, 'ZIP_NOT_FOUND');
    assert.match(body.error.message, /00000/);
  });

  test('something that is not a ZIP code is a validation error', async () => {
    for (const zip of ['4321', 'abcde', '432156', '43215-']) {
      const { status, body } = await get(`/api/locations/zip/${zip}`);

      assert.equal(status, 400, zip);
      assert.equal(body.error.code, 'VALIDATION_ERROR', zip);
      assert.deepEqual(body.error.details.issues.map((issue) => issue.path), ['params.zip'], zip);
    }
  });

  test('the coordinates work as a search location: ZIP 43215 finds the mock stores', async () => {
    const { data } = (await get('/api/locations/zip/43215')).body;
    const nearby = await get(`/api/stores/nearby?latitude=${data.latitude}&longitude=${data.longitude}&radiusMiles=10`);

    assert.equal(nearby.status, 200);
    assert.equal(nearby.body.data.length, 4);
  });

  test('there is no listing of all ZIP codes', async () => {
    assert.equal((await get('/api/locations/zip')).status, 404);
    assert.equal((await get('/api/locations')).status, 404);
  });
});
