// Builds one store's basket for a recipe: for each ingredient the recipe
// needs, the product to buy there, how many packages, and what it costs.
// Pure functions, no I/O.
//
// Input, per ingredient (a "need"):
//
//   { ingredient, lines, optional, products }
//
// where `products` are the ingredient's linked products, each with its
// `purchase` (packages needed); see services/productMatching.service.js.
//
// Rules:
//
//   - A product can be bought only if the store lists it, marks it available,
//     has a usable price, and - when a stock count is reported - has at least
//     the packages needed. An unreported count (null) is not treated as zero.
//   - Among the products that can be bought, a calculated package count beats
//     an estimated one; then the lowest cost for the line wins.
//   - Optional ingredients never count for or against a store. They are
//     listed separately and left out of the total, so a store is not made to
//     look more expensive for stocking the garnish.
//   - Stale data still counts. A four-day-old observation that the store sells
//     pasta is far more likely right than wrong, so it is used, and labeled.

import { classifyFreshness, worstFreshness } from '../utils/freshness.js';

/** Money is summed in whole cents so totals do not pick up floating-point error. */
const toCents = (amount) => Math.round(amount * 100);
const fromCents = (cents) => cents / 100;

const ingredientSummary = ({ id, name, category }) => ({ id, name, category });
const lineSummary = ({ raw, name, quantity, quantityMax, unit, preparation }) => ({
  raw,
  name,
  quantity,
  quantityMax,
  unit,
  preparation,
});

/** The newest record per product, in case a store has several observations of one. */
function latestByProduct(inventory) {
  const latest = new Map();
  for (const record of inventory) {
    const existing = latest.get(record.productId);
    if (!existing || String(record.observedAt ?? '') > String(existing.observedAt ?? '')) {
      latest.set(record.productId, record);
    }
  }
  return latest;
}

/**
 * Picks what to buy for one need, or says why nothing can be.
 * @returns {{ offer: object } | { reason: 'not_carried' | 'out_of_stock' | 'insufficient_stock' }}
 */
function chooseOffer(need, records) {
  const offers = [];
  let listed = false;
  let insufficient = false;

  for (const product of need.products) {
    const record = records.get(product.id);
    if (!record) continue;
    listed = true;

    if (!record.available || !(record.price > 0)) continue;
    if (record.stockQuantity !== null && record.stockQuantity !== undefined && record.stockQuantity < product.purchase.packages) {
      insufficient = true;
      continue;
    }
    offers.push({ product, record, cents: toCents(record.price) * product.purchase.packages });
  }

  if (offers.length === 0) {
    return { reason: !listed ? 'not_carried' : insufficient ? 'insufficient_stock' : 'out_of_stock' };
  }

  offers.sort(
    (a, b) =>
      Number(a.product.purchase.estimated) - Number(b.product.purchase.estimated) ||
      a.cents - b.cents ||
      a.product.purchase.packages - b.product.purchase.packages ||
      a.product.id.localeCompare(b.product.id),
  );
  return { offer: offers[0] };
}

/**
 * @param {{
 *   needs: Array<{ ingredient: object, lines: object[], optional: boolean, products: object[] }>,
 *   inventory: object[],   the store's inventory records
 *   freshness?: { now?: Date, freshHours?: number, staleHours?: number },
 * }} input
 *
 * @returns {{
 *   items: object[],          what to buy for the required ingredients
 *   missing: object[],        required ingredients this store cannot supply, with the reason
 *   optionalItems: object[],  optional ingredients this store has
 *   coverage: { covered: number, required: number, percent: number },
 *   complete: boolean,        every required ingredient is covered
 *   total: number,            cost of `items`
 *   optionalTotal: number,    cost of `optionalItems`, not included in `total`
 *   currency: string,
 *   totalIsEstimate: boolean, at least one package count in `items` is an estimate
 *   freshness: { status: string, oldestObservedAt: string | null, counts: object },
 * }}
 */
export function buildBasket({ needs, inventory, freshness = {} }) {
  const records = latestByProduct(inventory);

  const items = [];
  const optionalItems = [];
  const missing = [];

  for (const need of needs) {
    const choice = chooseOffer(need, records);

    if (!choice.offer) {
      if (!need.optional) {
        missing.push({
          ingredient: ingredientSummary(need.ingredient),
          lines: need.lines.map(lineSummary),
          reason: choice.reason,
        });
      }
      continue;
    }

    const { product, record, cents } = choice.offer;
    const { purchase, ...productFields } = product;

    (need.optional ? optionalItems : items).push({
      ingredient: ingredientSummary(need.ingredient),
      lines: need.lines.map(lineSummary),
      optional: need.optional,
      product: productFields,
      packages: purchase.packages,
      estimated: purchase.estimated,
      basis: purchase.basis,
      required: purchase.required,
      unitPrice: record.price,
      lineTotal: fromCents(cents),
      currency: record.currency ?? 'USD',
      stockQuantity: record.stockQuantity ?? null,
      // 'in_stock' | 'low_stock' | 'unknown' when the data source records it
      // (the database does); null when it only says available or not.
      availability: record.availability ?? null,
      observedAt: record.observedAt ?? null,
      ...classifyFreshness(record.observedAt, freshness),
      // 'mock' or 'simulated' until real inventory exists; always passed through.
      source: record.source ?? null,
    });
  }

  const requiredCount = needs.filter((need) => !need.optional).length;
  const sum = (list) => fromCents(list.reduce((cents, item) => cents + toCents(item.lineTotal), 0));

  const counts = { fresh: 0, aging: 0, stale: 0, unknown: 0 };
  for (const item of items) counts[item.freshness] += 1;
  const observed = items.map((item) => item.observedAt).filter(Boolean).sort();

  return {
    items,
    missing,
    optionalItems,
    coverage: {
      covered: items.length,
      required: requiredCount,
      percent: requiredCount === 0 ? 0 : Math.round((items.length / requiredCount) * 100),
    },
    complete: requiredCount > 0 && items.length === requiredCount,
    total: sum(items),
    optionalTotal: sum(optionalItems),
    currency: items[0]?.currency ?? optionalItems[0]?.currency ?? 'USD',
    totalIsEstimate: items.some((item) => item.estimated),
    freshness: {
      status: worstFreshness(items.map((item) => item.freshness)),
      oldestObservedAt: observed[0] ?? null,
      counts,
    },
  };
}
