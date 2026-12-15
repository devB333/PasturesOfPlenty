import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

// Reads data/zip-centroids.csv: one line per US ZIP code area with the
// latitude and longitude of a point inside it. The file is real, public-domain
// reference data from the US Census Bureau (see scripts/buildZipTable.js), not
// mock data, and it is not part of the database.

const DEFAULT_PATH = fileURLToPath(new URL('../../data/zip-centroids.csv', import.meta.url));

/**
 * Parses the text of a ZIP table. Lines starting with "#" are comments.
 * @param {string} text
 * @returns {Map<string, { latitude: number, longitude: number }>}
 */
export function parseZipTable(text) {
  const table = new Map();
  for (const line of text.split(/\r?\n/)) {
    if (line === '' || line.startsWith('#')) continue;

    const [zip, latitude, longitude] = line.split(',');
    const point = { latitude: Number(latitude), longitude: Number(longitude) };
    if (!/^\d{5}$/.test(zip) || !Number.isFinite(point.latitude) || !Number.isFinite(point.longitude)) {
      throw new Error(`Unreadable line in the ZIP table: "${line}"`);
    }
    table.set(zip, point);
  }
  return table;
}

let cached = null;

/**
 * The bundled ZIP table, read from disk once per process (about 34,000 rows).
 * @returns {Map<string, { latitude: number, longitude: number }>}
 */
export function loadZipTable() {
  cached ??= parseZipTable(readFileSync(DEFAULT_PATH, 'utf8'));
  return cached;
}
