// Geographic helpers. Pure functions, no I/O.

// Mean Earth radius (IUGG). The haversine formula treats the Earth as a
// sphere, which is accurate to about 0.5% - far finer than "which grocery
// store is closer" needs.
const EARTH_RADIUS_KM = 6371.0088;

export const KM_PER_MILE = 1.609344;

export const kmToMiles = (km) => km / KM_PER_MILE;
export const milesToKm = (miles) => miles * KM_PER_MILE;

const toRadians = (degrees) => (degrees * Math.PI) / 180;

/** True for a point with a latitude in [-90, 90] and a longitude in [-180, 180]. */
export function isValidCoordinates(point) {
  return (
    Number.isFinite(point?.latitude) &&
    Number.isFinite(point?.longitude) &&
    Math.abs(point.latitude) <= 90 &&
    Math.abs(point.longitude) <= 180
  );
}

/**
 * Great-circle ("as the crow flies") distance between two points, in km.
 * This is not driving distance: roads make real trips longer.
 *
 * @param {{ latitude: number, longitude: number }} from
 * @param {{ latitude: number, longitude: number }} to
 * @returns {number | null} null when either point is not a valid coordinate
 */
export function haversineKm(from, to) {
  if (!isValidCoordinates(from) || !isValidCoordinates(to)) return null;

  const deltaLatitude = toRadians(to.latitude - from.latitude);
  const deltaLongitude = toRadians(to.longitude - from.longitude);
  const a =
    Math.sin(deltaLatitude / 2) ** 2 +
    Math.cos(toRadians(from.latitude)) * Math.cos(toRadians(to.latitude)) * Math.sin(deltaLongitude / 2) ** 2;

  // Math.min guards against a rounding error pushing `a` just above 1 for
  // points on opposite sides of the globe.
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.sqrt(Math.min(1, a)));
}
