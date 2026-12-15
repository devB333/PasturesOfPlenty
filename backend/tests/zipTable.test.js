import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { loadZipTable, parseZipTable } from '../src/utils/zipTable.js';
import { createLocationService } from '../src/services/location.service.js';
import { zipParams } from '../src/validators/location.validators.js';
import { MOCK_CENTER, MOCK_CENTER_ZIP } from '../mocks/stores.js';
import { haversineKm } from '../src/utils/geo.js';

describe('parseZipTable', () => {
  test('reads zip,latitude,longitude lines and skips comments and blank lines', () => {
    const table = parseZipTable('# a comment\n43215,39.9669,-83.0130\n\n00601,18.1806,-66.7500\n');

    assert.equal(table.size, 2);
    assert.deepEqual(table.get('43215'), { latitude: 39.9669, longitude: -83.013 });
    assert.deepEqual(table.get('00601'), { latitude: 18.1806, longitude: -66.75 });
  });

  test('accepts Windows line endings', () => {
    const table = parseZipTable('# comment\r\n43215,39.9669,-83.0130\r\n');

    assert.deepEqual(table.get('43215'), { latitude: 39.9669, longitude: -83.013 });
  });

  test('refuses a line it cannot read rather than skipping it', () => {
    assert.throws(() => parseZipTable('4321,39.9,-83.0\n'), /Unreadable line/);
    assert.throws(() => parseZipTable('43215,north,-83.0\n'), /Unreadable line/);
    assert.throws(() => parseZipTable('43215,39.9\n'), /Unreadable line/);
  });
});

describe('the bundled ZIP table', () => {
  const table = loadZipTable();

  test('covers the United States', () => {
    assert.ok(table.size > 33000, `only ${table.size} ZIP codes`);
    for (const zip of ['10001', '43215', '60601', '90210', '99501', '96813', '00601']) {
      assert.ok(table.has(zip), zip);
    }
  });

  test('every point is a valid coordinate', () => {
    for (const [zip, { latitude, longitude }] of table) {
      assert.ok(latitude >= -90 && latitude <= 90 && longitude >= -180 && longitude <= 180, zip);
    }
  });

  test('places well-known ZIP codes where they are', () => {
    const near = (zip, latitude, longitude) => haversineKm(table.get(zip), { latitude, longitude });

    assert.ok(near('10001', 40.75, -73.997) < 3); // Manhattan
    assert.ok(near('90210', 34.09, -118.41) < 5); // Beverly Hills
  });

  test("the demo area's ZIP code is where the mock stores are, so a ZIP search can find them", () => {
    assert.equal(MOCK_CENTER_ZIP, '43215');
    assert.ok(haversineKm(table.get(MOCK_CENTER_ZIP), MOCK_CENTER) < 3);
  });

  test('is read from disk once', () => {
    assert.equal(loadZipTable(), table);
  });
});

describe('locationService.findZip', () => {
  const service = createLocationService({ zipTable: parseZipTable('43215,39.9669,-83.0130\n') });

  test('returns the point for a known ZIP code', () => {
    assert.deepEqual(service.findZip('43215'), { zip: '43215', latitude: 39.9669, longitude: -83.013 });
  });

  test('an unknown ZIP code is a 404 with its own code', () => {
    assert.throws(
      () => service.findZip('00000'),
      (error) => error.status === 404 && error.code === 'ZIP_NOT_FOUND' && /00000/.test(error.message),
    );
  });
});

describe('zipParams', () => {
  test('accepts five digits, trimmed', () => {
    assert.deepEqual(zipParams({ zip: '43215' }), { value: { zip: '43215' }, issues: [] });
    assert.deepEqual(zipParams({ zip: ' 43215 ' }).value, { zip: '43215' });
  });

  test('keeps leading zeros', () => {
    assert.deepEqual(zipParams({ zip: '00601' }).value, { zip: '00601' });
  });

  test('uses the first five digits of ZIP+4', () => {
    assert.deepEqual(zipParams({ zip: '43215-1234' }).value, { zip: '43215' });
  });

  test('rejects anything else', () => {
    for (const zip of ['4321', '432156', 'abcde', '43215-12', '43 215', '', '4321a', '-43215']) {
      const { value, issues } = zipParams({ zip });
      assert.equal(value, null, zip);
      assert.deepEqual(issues.map((issue) => issue.path), ['zip'], zip);
    }
    assert.equal(zipParams({}).value, null);
    assert.equal(zipParams(undefined).value, null);
  });
});
