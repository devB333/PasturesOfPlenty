import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { loadConfig } from '../src/config.js';

describe('loadConfig', () => {
  test('uses defaults when no environment variables are set', () => {
    const config = loadConfig({});

    assert.equal(config.nodeEnv, 'development');
    assert.equal(config.port, 3000);
    assert.equal(config.host, '0.0.0.0');
    assert.deepEqual(config.corsOrigins, ['http://localhost:8081']);
  });

  test('reads values from the environment', () => {
    const config = loadConfig({
      NODE_ENV: 'production',
      PORT: '8080',
      HOST: '127.0.0.1',
      CORS_ORIGIN: 'https://a.example, https://b.example',
    });

    assert.equal(config.nodeEnv, 'production');
    assert.equal(config.port, 8080);
    assert.equal(config.host, '127.0.0.1');
    assert.deepEqual(config.corsOrigins, ['https://a.example', 'https://b.example']);
  });

  test('rejects a port that is not an integer in range', () => {
    assert.throws(() => loadConfig({ PORT: 'abc' }), /Invalid PORT/);
    assert.throws(() => loadConfig({ PORT: '70000' }), /Invalid PORT/);
    assert.throws(() => loadConfig({ PORT: '30.5' }), /Invalid PORT/);
  });

  test('rejects an unknown NODE_ENV', () => {
    assert.throws(() => loadConfig({ NODE_ENV: 'staging' }), /Invalid NODE_ENV/);
  });

  test('returns a frozen object', () => {
    assert.ok(Object.isFrozen(loadConfig({})));
  });

  test('inventory freshness thresholds default to 24 and 72 hours', () => {
    assert.deepEqual(loadConfig({}).freshness, { freshHours: 24, staleHours: 72 });
  });

  test('reads inventory freshness thresholds from the environment', () => {
    const config = loadConfig({ INVENTORY_FRESH_HOURS: '6', INVENTORY_STALE_HOURS: '36.5' });
    assert.deepEqual(config.freshness, { freshHours: 6, staleHours: 36.5 });
  });

  test('rejects freshness thresholds that are not positive numbers in order', () => {
    assert.throws(() => loadConfig({ INVENTORY_FRESH_HOURS: 'soon' }), /Invalid INVENTORY_FRESH_HOURS/);
    assert.throws(() => loadConfig({ INVENTORY_FRESH_HOURS: '0' }), /Invalid INVENTORY_FRESH_HOURS/);
    assert.throws(() => loadConfig({ INVENTORY_STALE_HOURS: '' }), /Invalid INVENTORY_STALE_HOURS/);
    assert.throws(() => loadConfig({ INVENTORY_FRESH_HOURS: '48', INVENTORY_STALE_HOURS: '24' }), /Invalid INVENTORY_STALE_HOURS/);
  });
});

describe('loadConfig: data source', () => {
  test('defaults to mock data, with no database settings', () => {
    const config = loadConfig({});
    assert.equal(config.dataSource, 'mock');
    assert.equal(config.database, null);
  });

  test('ignores DB_* settings unless the data source is mysql', () => {
    assert.equal(loadConfig({ DB_USER: 'someone', DB_PORT: 'not a port' }).database, null);
  });

  test('reads the database settings when the data source is mysql', () => {
    const config = loadConfig({
      DATA_SOURCE: 'mysql',
      DB_HOST: 'db.example',
      DB_PORT: '3307',
      DB_USER: 'app',
      DB_PASSWORD: 'secret',
      DB_NAME: 'groceries',
      DB_SSL: 'true',
    });
    assert.equal(config.dataSource, 'mysql');
    assert.deepEqual(config.database, {
      host: 'db.example', port: 3307, user: 'app', password: 'secret', name: 'groceries', ssl: true,
    });
  });

  test('database settings default to a local server and the grocery_db database', () => {
    assert.deepEqual(loadConfig({ DATA_SOURCE: 'mysql', DB_USER: 'app' }).database, {
      host: '127.0.0.1', port: 3306, user: 'app', password: '', name: 'grocery_db', ssl: false,
    });
  });

  test('rejects mysql without a user, an unknown data source, and bad DB_PORT or DB_SSL', () => {
    assert.throws(() => loadConfig({ DATA_SOURCE: 'mysql' }), /DB_USER is not set/);
    assert.throws(() => loadConfig({ DATA_SOURCE: 'postgres' }), /Invalid DATA_SOURCE/);
    assert.throws(() => loadConfig({ DATA_SOURCE: 'mysql', DB_USER: 'app', DB_PORT: 'x' }), /Invalid DB_PORT/);
    assert.throws(() => loadConfig({ DATA_SOURCE: 'mysql', DB_USER: 'app', DB_SSL: 'yes' }), /Invalid DB_SSL/);
  });
});
