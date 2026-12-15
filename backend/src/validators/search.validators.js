import { KM_PER_MILE, milesToKm } from '../utils/geo.js';
import { DEFAULT_RANKING_MODE, RANKING_MODES } from '../services/ranking.js';
import { isPlainObject, numberInRange } from './common.js';

export const SEARCH_LIMITS = {
  defaultRadiusMiles: 10,
  maxRadiusMiles: 100,
  defaultResults: 20,
  maxResults: 50,
};

const MAX_RADIUS_KM = Number((SEARCH_LIMITS.maxRadiusMiles * KM_PER_MILE).toFixed(1));

/**
 * Reads a search area: `latitude`, `longitude`, and a radius given as
 * `radiusKm` or `radiusMiles` (not both; 10 miles when neither is given).
 *
 * @param {boolean} fromString true for query strings, where numbers arrive as text
 * @returns {{ latitude: number | null, longitude: number | null, radiusKm: number | null }}
 */
function searchArea(source, issues, fromString) {
  const latitude = numberInRange(source, 'latitude', { min: -90, max: 90, required: true, fromString }, issues);
  const longitude = numberInRange(source, 'longitude', { min: -180, max: 180, required: true, fromString }, issues);

  const given = (field) => source[field] !== undefined && source[field] !== null && source[field] !== '';
  if (given('radiusKm') && given('radiusMiles')) {
    issues.push({ path: 'radiusKm', message: 'Give radiusKm or radiusMiles, not both.' });
    return { latitude, longitude, radiusKm: null };
  }

  const positive = { min: 0, exclusiveMin: true, fromString };
  const km = numberInRange(source, 'radiusKm', { ...positive, max: MAX_RADIUS_KM }, issues);
  const miles = numberInRange(source, 'radiusMiles', { ...positive, max: SEARCH_LIMITS.maxRadiusMiles }, issues);
  const radiusKm = km ?? milesToKm(miles ?? SEARCH_LIMITS.defaultRadiusMiles);

  return { latitude, longitude, radiusKm };
}

/** Query of GET /api/stores/nearby: ?latitude=&longitude=&radiusKm=|radiusMiles= */
export function nearbyStoresQuery(query) {
  const issues = [];
  const value = searchArea(isPlainObject(query) ? query : {}, issues, true);
  return { value, issues };
}

/**
 * Body of POST /api/recipes/:id/match:
 *
 *   {
 *     "latitude": number, "longitude": number,     required
 *     "radiusKm" | "radiusMiles": number,          optional, default 10 miles
 *     "sort": "balanced" | "cheapest" | "closest" | "coverage",   default "balanced"
 *     "includeOptional": boolean,                  default false
 *     "limit": integer 1-50                        default 20
 *   }
 */
export function matchRecipeBody(body) {
  const issues = [];
  if (!isPlainObject(body)) {
    return { value: null, issues: [{ path: '', message: 'Must be a JSON object.' }] };
  }

  const area = searchArea(body, issues, false);

  const sort = body.sort ?? DEFAULT_RANKING_MODE;
  if (!RANKING_MODES.includes(sort)) {
    issues.push({ path: 'sort', message: `Must be one of: ${RANKING_MODES.join(', ')}.` });
  }

  if (body.includeOptional !== undefined && typeof body.includeOptional !== 'boolean') {
    issues.push({ path: 'includeOptional', message: 'Must be true or false.' });
  }

  const limit = numberInRange(body, 'limit', { min: 1, max: SEARCH_LIMITS.maxResults }, issues);
  if (limit !== null && !Number.isInteger(limit)) issues.push({ path: 'limit', message: 'Must be a whole number.' });

  return {
    value: {
      ...area,
      sort,
      includeOptional: body.includeOptional === true,
      limit: limit ?? SEARCH_LIMITS.defaultResults,
    },
    issues,
  };
}
