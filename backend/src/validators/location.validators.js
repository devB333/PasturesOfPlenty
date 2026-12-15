import { isPlainObject } from './common.js';

/**
 * Path parameters of GET /api/locations/zip/:zip.
 *
 * Accepts a five-digit US ZIP code, or ZIP+4 ("43215-1234"), of which only
 * the first five digits are used.
 */
export function zipParams(params) {
  const raw = isPlainObject(params) && typeof params.zip === 'string' ? params.zip.trim() : '';
  const match = raw.match(/^(\d{5})(?:-\d{4})?$/);

  if (!match) {
    return { value: null, issues: [{ path: 'zip', message: 'Must be a 5-digit US ZIP code, like 43215.' }] };
  }
  return { value: { zip: match[1] }, issues: [] };
}
