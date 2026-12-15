// Turning API values into the words and numbers shown on screen. Pure functions.

import { formatQuantity, unitLabel } from './quantity.js';

/** formatMoney(31.4) -> '$31.40' */
export function formatMoney(amount, currency = 'USD') {
  if (!Number.isFinite(amount)) return '';
  const fixed = amount.toFixed(2);
  return currency === 'USD' ? `$${fixed}` : `${fixed} ${currency}`;
}

/** formatDistance(0.29) -> '0.3 mi'; anything under a tenth of a mile is 'under 0.1 mi'. */
export function formatDistance(miles) {
  if (!Number.isFinite(miles)) return '';
  if (miles < 0.1) return 'under 0.1 mi';
  return `${miles < 10 ? miles.toFixed(1) : Math.round(miles)} mi`;
}

/** formatPackageSize(454, 'g') -> '454 g'; (1, 'bulb') -> '1 bulb'; (12, 'each') -> '12 count' */
export function formatPackageSize(quantity, unit) {
  if (!Number.isFinite(quantity) || !unit) return 'size not listed';
  if (unit === 'each') return `${formatQuantity(quantity)} count`;
  return `${formatQuantity(quantity)} ${unitLabel(unit, quantity)}`;
}

/** How long ago, from an age in hours: '2 hours ago', '4 days ago'. */
export function formatAge(ageHours) {
  if (!Number.isFinite(ageHours)) return 'at an unknown time';
  if (ageHours < 1) return 'less than an hour ago';
  if (ageHours < 48) {
    const hours = Math.round(ageHours);
    return `${hours} ${hours === 1 ? 'hour' : 'hours'} ago`;
  }
  return `${Math.round(ageHours / 24)} days ago`;
}

/** A short date for lists: 'Dec 15, 2026'. Empty for an unreadable timestamp. */
export function formatDate(iso) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

/** 'ingredient' or 'ingredients', and so on: plural(2, 'store') -> '2 stores'. */
export function plural(count, word, pluralWord = `${word}s`) {
  return `${count} ${count === 1 ? word : pluralWord}`;
}

/**
 * How to present the age of price data.
 * @param {'fresh' | 'aging' | 'stale' | 'unknown'} status
 * @param {number | null} [ageHours]
 * @returns {{ label: string, tone: 'success' | 'neutral' | 'warning' }}
 */
export function describeFreshness(status, ageHours = null) {
  const checked = `Prices checked ${formatAge(ageHours)}`;
  switch (status) {
    case 'fresh':
      return { label: checked, tone: 'success' };
    case 'aging':
      return { label: checked, tone: 'neutral' };
    case 'stale':
      return { label: `${checked} - may be out of date`, tone: 'warning' };
    default:
      return { label: 'Price age unknown', tone: 'warning' };
  }
}

/** Hours between a timestamp and now; null if the timestamp is unreadable. */
export function hoursSince(iso, now = new Date()) {
  const time = Date.parse(iso);
  return Number.isNaN(time) ? null : Math.max(0, (now.getTime() - time) / 3600000);
}

const MISSING_REASONS = {
  not_carried: 'Not carried here',
  out_of_stock: 'Out of stock',
  insufficient_stock: 'Not enough in stock',
};

/** Why a store cannot supply an ingredient, in words. */
export function missingReasonLabel(reason) {
  return MISSING_REASONS[reason] ?? 'Unavailable';
}

const ESTIMATE_REASONS = {
  quantity_unspecified: 'The recipe gives no amount, so one package is assumed.',
  units_not_convertible: "The recipe's amount can't be compared with this package size, so one package is assumed.",
  package_size_unknown: "This product's package size isn't listed, so one package is assumed.",
};

/** Why a package count is an estimate, in words; null when it was calculated. */
export function estimateReasonLabel(basis) {
  return ESTIMATE_REASONS[basis] ?? null;
}

/**
 * Stock as words: null -> 'In stock', 12 -> '12 in stock'.
 *
 * `availability` is what the store's data says about the product, when it
 * says anything: 'unknown' means the price is listed but nobody confirmed the
 * product is on the shelf, and that is said instead of "In stock".
 */
export function stockLabel(stockQuantity, availability = null) {
  if (availability === 'unknown') return 'Stock not confirmed';
  const counted = Number.isFinite(stockQuantity);
  if (availability === 'low_stock') return counted ? `${stockQuantity} in stock (low)` : 'Low stock';
  return counted ? `${stockQuantity} in stock` : 'In stock';
}

/** 'Has everything' or 'Missing 2 of 8', from a result's coverage. */
export function coverageLabel({ covered, required }) {
  return covered >= required ? 'Has everything' : `Missing ${required - covered} of ${required}`;
}
