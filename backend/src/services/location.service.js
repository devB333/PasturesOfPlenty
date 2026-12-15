import { HttpError } from '../utils/httpError.js';

/**
 * Turns what a person types for "where am I" into coordinates.
 *
 * Today that is a US ZIP code, looked up in a table bundled with the backend,
 * so nothing the user types is sent to an outside service. A street-address
 * lookup would be added here, behind the same kind of method.
 *
 * @param {{ zipTable: Map<string, { latitude: number, longitude: number }> }} deps
 */
export function createLocationService({ zipTable }) {
  return {
    /**
     * @param {string} zip Five digits (the request validator guarantees it).
     * @returns {{ zip: string, latitude: number, longitude: number }}
     *   A point inside the ZIP code area, roughly its centre.
     */
    findZip(zip) {
      const point = zipTable.get(zip);
      if (!point) {
        // Real ZIP codes can be missing: the table covers areas where people
        // live, not ZIP codes used only for PO boxes or a single organization.
        throw new HttpError(404, 'ZIP_NOT_FOUND', `ZIP code ${zip} was not found.`);
      }
      return { zip, latitude: point.latitude, longitude: point.longitude };
    },
  };
}
