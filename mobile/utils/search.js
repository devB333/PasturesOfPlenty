// The store search settings: their defaults, the choices offered, and how they
// travel between screens as route parameters. Pure functions.

export const RADIUS_OPTIONS_MILES = [2, 5, 10, 25, 50];

export const SORT_OPTIONS = [
  { value: 'balanced', label: 'Best overall', description: 'Weighs price, distance, and how current the prices are.' },
  { value: 'cheapest', label: 'Cheapest', description: 'Lowest total among stores that have everything.' },
  { value: 'closest', label: 'Closest', description: 'Nearest store that has everything.' },
  { value: 'coverage', label: 'Most ingredients', description: 'Stores carrying the most of the recipe.' },
];

export const DEFAULT_SEARCH = Object.freeze({ radiusMiles: 10, sort: 'balanced', includeOptional: false });

/**
 * Reads a latitude and a longitude typed as text.
 * @returns {{ latitude: number, longitude: number } | { error: string }}
 */
export function parseCoordinates(latitudeText, longitudeText) {
  const read = (text) => (String(text ?? '').trim() === '' ? Number.NaN : Number(String(text).trim()));
  const latitude = read(latitudeText);
  const longitude = read(longitudeText);

  if (!Number.isFinite(latitude) || latitude < -90 || latitude > 90) {
    return { error: 'Latitude must be a number between -90 and 90.' };
  }
  if (!Number.isFinite(longitude) || longitude < -180 || longitude > 180) {
    return { error: 'Longitude must be a number between -180 and 180.' };
  }
  return { latitude, longitude };
}

/**
 * Reads a US ZIP code typed as text: five digits, or ZIP+4 ("43215-1234"),
 * of which the first five digits are used.
 * @returns {{ zip: string } | { error: string }}
 */
export function parseZip(text) {
  const match = String(text ?? '').trim().match(/^(\d{5})(?:-\d{4})?$/);
  return match ? { zip: match[1] } : { error: 'Enter a 5-digit ZIP code, like 43215.' };
}

/** A search as route parameters (all strings), for router.push(). */
export function toRouteParams({ latitude, longitude, radiusMiles, sort, includeOptional, locationLabel }) {
  return {
    lat: String(latitude),
    lng: String(longitude),
    radius: String(radiusMiles),
    sort,
    optional: includeOptional ? '1' : '0',
    place: locationLabel ?? '',
  };
}

/**
 * Reads a search back from route parameters. Anything missing or invalid
 * falls back to its default, except the location: without valid coordinates
 * there is no search, and null is returned.
 */
export function fromRouteParams(params) {
  const coordinates = parseCoordinates(params?.lat, params?.lng);
  if (coordinates.error) return null;

  const radius = Number(params.radius);
  const sort = SORT_OPTIONS.some((option) => option.value === params.sort) ? params.sort : DEFAULT_SEARCH.sort;

  return {
    ...coordinates,
    radiusMiles: Number.isFinite(radius) && radius > 0 && radius <= 100 ? radius : DEFAULT_SEARCH.radiusMiles,
    sort,
    includeOptional: params.optional === '1',
    locationLabel: typeof params.place === 'string' && params.place ? params.place : null,
  };
}

/** Coordinates as short text: '39.9612, -82.9988'. */
export function formatCoordinates({ latitude, longitude }) {
  return `${Number(latitude).toFixed(4)}, ${Number(longitude).toFixed(4)}`;
}
