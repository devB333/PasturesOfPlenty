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
