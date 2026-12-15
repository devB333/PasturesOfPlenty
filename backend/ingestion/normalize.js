// Transform step of the ingestion pipeline: turns whatever a provider adapter
// produced into one consistent, validated record shape.
//
// The normalized record:
//
//   source           string   which provider produced it (the "data source")
//   simulated        boolean  true only for generated development data
//   externalId       string   the provider's own product identifier
//   gtin             string | null   normalized barcode (see normalizeGtin)
//   name             string
//   brand            string | null
//   description      string | null
//   category         string | null   the provider's category label, as given
//   packageQuantity  number | null
//   packageUnit      string | null   canonical unit (see src/utils/units.js)
//   retailer         string | null
//   storeId          string | null   the provider's store identifier
//   storeLocation    { latitude, longitude, address } | null
//   price            number | null
//   currency         string | null   ISO 4217 code, e.g. 'USD'
//   availability     'in_stock' | 'out_of_stock' | 'unknown'
//   stockQuantity    number | null   only when the source states a count
//   observedAt       string   ISO 8601 time the observation was made
//
// Availability is never inferred. A product listing or a price observation
// says nothing about whether an item is on the shelf today, so anything a
// provider does not state explicitly stays 'unknown' / null.

import { normalizeUnit, unitDimension } from '../src/utils/units.js';

const AVAILABILITY_VALUES = ['in_stock', 'out_of_stock', 'unknown'];

// ---------------------------------------------------------------------------
// Product identifiers
// ---------------------------------------------------------------------------

/** True when the last digit is the correct GS1 check digit for the rest. */
function hasValidCheckDigit(digits) {
  let sum = 0;
  // Walking right to left from the digit before the check digit, weights
  // alternate 3, 1, 3, 1, ...
  for (let i = digits.length - 2, weight = 3; i >= 0; i -= 1, weight = 4 - weight) {
    sum += Number(digits[i]) * weight;
  }
  return (10 - (sum % 10)) % 10 === Number(digits[digits.length - 1]);
}

/**
 * Normalizes a UPC / EAN / GTIN barcode to one canonical spelling so the same
 * product compares equal across sources that pad it differently.
 *
 * Sources disagree on leading zeros: the same item appears as the 12-digit
 * UPC-A "041497083312", the 13-digit "0041497083312", and the 14-digit
 * "00041497083312". Leading zeros carry no information, so this strips them
 * and pads back to the shortest standard length that fits:
 *
 *   up to 8 digits  -> 8  (GTIN-8)
 *   up to 13 digits -> 13 (a UPC-A becomes its EAN-13 form, with a leading 0)
 *   14 digits       -> 14 (GTIN-14, kept because its first digit is meaningful)
 *
 * @param {unknown} raw
 * @returns {string | null} the canonical GTIN, or null if `raw` is not a
 *   barcode with a valid check digit
 */
export function normalizeGtin(raw) {
  if (typeof raw !== 'string' && typeof raw !== 'number') return null;

  const digits = String(raw).replace(/[\s-]/g, '');
  if (!/^\d+$/.test(digits)) return null;

  const significant = digits.replace(/^0+/, '');
  if (significant.length === 0 || significant.length > 14) return null;

  const length = significant.length <= 8 ? 8 : significant.length <= 13 ? 13 : 14;
  const gtin = significant.padStart(length, '0');

  return hasValidCheckDigit(gtin) ? gtin : null;
}

// ---------------------------------------------------------------------------
// Package sizes
// ---------------------------------------------------------------------------

const METRIC_UNITS = new Set(['mg', 'g', 'kg', 'ml', 'cl', 'dl', 'l']);

/** Parses "1.5" / "1,5" / "1,000" / "1/2" into a number. */
function parseNumber(text) {
  const fraction = text.match(/^(\d+)\/(\d+)$/);
  if (fraction) return Number(fraction[1]) / Number(fraction[2]);

  // A comma followed by exactly three digits is a thousands separator
  // ("1,000 g") unless the number starts with 0 ("0,500 kg").
  const isThousands = /^[1-9]\d{0,2}(,\d{3})+$/.test(text);
  return Number(isThousands ? text.replace(/,/g, '') : text.replace(',', '.'));
}

/** Parses one size expression, e.g. "16 fl oz", "500g", "6 x 330 ml". */
function parseSizeSegment(segment) {
  const match = segment.match(/(?:(\d+)\s*[x×]\s*)?(\d+\/\d+|\d+(?:[.,]\d+)*)\s*([a-z][a-z. ]*)/);
  if (!match) return null;

  const [, multiplier, amount, unitText] = match;

  // The text after the number may have trailing words ("g e", "oz bag").
  // Try the first two words as a unit ("fl oz"), then the first word alone.
  const words = unitText.trim().split(/\s+/);
  const unit = normalizeUnit(words.slice(0, 2).join(' ')) ?? normalizeUnit(words[0]);
  // A label's "1 can" or "2 sticks" describes the container, not how much is
  // in it, so portion units are not a size.
  if (!unit || unitDimension(unit) === 'portion') return null;

  const quantity = parseNumber(amount) * (multiplier ? Number(multiplier) : 1);
  if (!Number.isFinite(quantity) || quantity <= 0) return null;

  return { quantity, unit };
}

/**
 * Extracts a package size from free text.
 *
 * Labels often state the size several ways: "16 fl oz/1 PT/473 mL",
 * "1 lb (454 g)". When more than one part parses, the metric one is preferred
 * because the application's base units are metric; otherwise the first wins.
 *
 *   parsePackageSize('10 oz/284 g')   -> { quantity: 284, unit: 'g' }
 *   parsePackageSize('33.8 FL OZ')    -> { quantity: 33.8, unit: 'fl oz' }
 *   parsePackageSize('6 x 330 ml')    -> { quantity: 1980, unit: 'ml' }
 *   parsePackageSize('1/2 gal')       -> { quantity: 0.5, unit: 'gal' }
 *
 * @param {unknown} text
 * @returns {{ quantity: number, unit: string } | null}
 */
export function parsePackageSize(text) {
  if (typeof text !== 'string') return null;

  // Split the alternatives apart on "/" and parentheses, but leave a "/" that
  // sits between two digits alone: that one is a fraction ("1/2 gal").
  const sizes = text
    .toLowerCase()
    .split(/(?<!\d)\/|\/(?!\d)|[()]/)
    .map(parseSizeSegment)
    .filter(Boolean);

  return sizes.find((size) => METRIC_UNITS.has(size.unit)) ?? sizes[0] ?? null;
}

// ---------------------------------------------------------------------------
// Records
// ---------------------------------------------------------------------------

/** Trims and collapses whitespace; empty or non-string values become null. */
function cleanText(value) {
  if (typeof value !== 'string') return null;
  const cleaned = value.replace(/\s+/g, ' ').trim();
  return cleaned === '' ? null : cleaned;
}

function cleanNumber(value, { min = -Infinity, max = Infinity } = {}) {
  if (value === null || value === undefined || value === '') return null;
  const number = Number(value);
  return Number.isFinite(number) && number >= min && number <= max ? number : null;
}

function cleanLocation(location) {
  if (!location || typeof location !== 'object') return null;
  const latitude = cleanNumber(location.latitude, { min: -90, max: 90 });
  const longitude = cleanNumber(location.longitude, { min: -180, max: 180 });
  if (latitude === null || longitude === null) return null;
  return { latitude, longitude, address: cleanText(location.address) };
}

/**
 * Validates and cleans one record from a provider adapter.
 *
 * A record is rejected (ok: false) only when it is unusable: no source, no
 * identifier, no name, or no valid observation time. Any other bad field is
 * set to null and reported in `issues`, so one malformed value does not cost
 * the whole record.
 *
 * @param {object} raw
 * @returns {{ ok: true, record: object, issues: string[] } | { ok: false, reason: string }}
 */
export function normalizeRecord(raw) {
  if (!raw || typeof raw !== 'object') return { ok: false, reason: 'not_an_object' };

  const source = cleanText(raw.source);
  if (!source) return { ok: false, reason: 'missing_source' };

  const externalId = cleanText(raw.externalId === undefined || raw.externalId === null ? null : String(raw.externalId));
  if (!externalId) return { ok: false, reason: 'missing_external_id' };

  const name = cleanText(raw.name);
  if (!name) return { ok: false, reason: 'missing_name' };

  const observedAtMs = Date.parse(raw.observedAt);
  if (Number.isNaN(observedAtMs)) return { ok: false, reason: 'invalid_observed_at' };

  const issues = [];
  const provided = (value) => value !== null && value !== undefined && value !== '';

  const gtin = normalizeGtin(raw.gtin);
  if (provided(raw.gtin) && gtin === null) issues.push('invalid_gtin');

  // Quantity and unit only mean something together.
  let packageQuantity = cleanNumber(raw.packageQuantity, { min: Number.MIN_VALUE });
  let packageUnit = normalizeUnit(raw.packageUnit);
  if (packageQuantity === null || packageUnit === null) {
    if (provided(raw.packageQuantity) || provided(raw.packageUnit)) issues.push('invalid_package_size');
    packageQuantity = null;
    packageUnit = null;
  }

  // Likewise a price needs a currency.
  let price = cleanNumber(raw.price, { min: 0 });
  let currency = cleanText(raw.currency)?.toUpperCase() ?? null;
  if (currency !== null && !/^[A-Z]{3}$/.test(currency)) currency = null;
  if (price === null || currency === null) {
    if (provided(raw.price)) issues.push('invalid_price');
    price = null;
    currency = null;
  }

  let availability = raw.availability ?? 'unknown';
  if (!AVAILABILITY_VALUES.includes(availability)) {
    issues.push('invalid_availability');
    availability = 'unknown';
  }

  const stockQuantity = cleanNumber(raw.stockQuantity, { min: 0 });
  if (provided(raw.stockQuantity) && (stockQuantity === null || !Number.isInteger(stockQuantity))) {
    issues.push('invalid_stock_quantity');
  }

  const storeLocation = cleanLocation(raw.storeLocation);
  if (provided(raw.storeLocation) && storeLocation === null) issues.push('invalid_store_location');

  return {
    ok: true,
    issues,
    record: {
      source,
      simulated: raw.simulated === true,
      externalId,
      gtin,
      name,
      brand: cleanText(raw.brand),
      description: cleanText(raw.description),
      category: cleanText(raw.category),
      packageQuantity,
      packageUnit,
      retailer: cleanText(raw.retailer),
      storeId: cleanText(raw.storeId === undefined || raw.storeId === null ? null : String(raw.storeId)),
      storeLocation,
      price,
      currency,
      availability,
      stockQuantity: Number.isInteger(stockQuantity) ? stockQuantity : null,
      observedAt: new Date(observedAtMs).toISOString(),
    },
  };
}

// ---------------------------------------------------------------------------
// Duplicates
// ---------------------------------------------------------------------------

/**
 * Identity of an observation: one product, at one store (or no store), from
 * one source. Two records with the same key describe the same thing.
 *
 * The product is identified by GTIN when there is one, so "041497083312" and
 * "0041497083312" from the same source are recognized as one product.
 * Records from different sources are deliberately never merged here: whether
 * two sources agree is a question for whoever reads the data, not something
 * to erase at ingestion time.
 */
export function recordKey(record) {
  const product = record.gtin ? `gtin:${record.gtin}` : `id:${record.externalId}`;
  return [record.source, product, record.storeId ?? ''].join('|');
}

/**
 * Removes duplicate observations, keeping the most recent one for each key
 * (the later one in the list when timestamps tie).
 *
 * @param {object[]} records normalized records
 * @returns {{ records: object[], duplicates: number }}
 */
export function dedupeRecords(records) {
  const newest = new Map();

  for (const record of records) {
    const key = recordKey(record);
    const existing = newest.get(key);
    if (!existing || Date.parse(record.observedAt) >= Date.parse(existing.observedAt)) {
      newest.set(key, record);
    }
  }

  return { records: [...newest.values()], duplicates: records.length - newest.size };
}
