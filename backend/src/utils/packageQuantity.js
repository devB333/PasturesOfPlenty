// How many packages of a product a recipe line needs. Pure functions, no I/O.
//
//   750 g needed, 500 g package                    -> 2 packages
//   2 cups flour needed, 500 g package             -> 1 package (via density)
//   3 cloves garlic needed, 1 bulb package         -> 1 package (via piece weights)
//
// Conversions that cross dimensions need facts about the ingredient. They are
// supplied as a `conversions` object:
//
//   {
//     gramsPerMl: 0.53,                      density; relates volume to mass
//     gramsPerUnit: { clove: 5, bulb: 50 },  weight of one piece, per unit;
//   }                                        `each` is one whole item ("2 eggs")
//
// Both fields are optional. Without the one a conversion needs, the result is
// an estimate of one package, flagged as such - never a silent guess.

import { convertQuantity, unitDimension } from './units.js';

// The rule: the shopper must end up with at least what the recipe needs.
// Amounts do not have to be exact, but they must never fall short, so package
// counts always round up.
//
// The one allowance is for how labels are printed. A quart carton holds
// 4 cups (946.35 ml) but is labeled "946 ml"; a gallon (3.785 l) is labeled
// "3.78 l". Those are the same amount written with fewer digits, not a
// shortfall. A difference of up to half a percent of a package is treated as
// that kind of rounding. Anything larger is a real shortfall and costs
// another package: a 450 g pack does not cover a recipe's pound (453.6 g).
export const LABEL_ROUNDING_TOLERANCE = 0.005;

const isPositive = (value) => Number.isFinite(value) && value > 0;

function toGrams(quantity, unit, conversions) {
  const dimension = unitDimension(unit);
  if (dimension === 'mass') return convertQuantity(quantity, unit, 'g');
  if (dimension === 'volume') {
    const density = conversions?.gramsPerMl;
    return isPositive(density) ? convertQuantity(quantity, unit, 'ml') * density : null;
  }
  const gramsPerUnit = conversions?.gramsPerUnit?.[unit];
  return isPositive(gramsPerUnit) ? quantity * gramsPerUnit : null;
}

function fromGrams(grams, unit, conversions) {
  const dimension = unitDimension(unit);
  if (dimension === 'mass') return convertQuantity(grams, 'g', unit);
  if (dimension === 'volume') {
    const density = conversions?.gramsPerMl;
    return isPositive(density) ? convertQuantity(grams / density, 'ml', unit) : null;
  }
  const gramsPerUnit = conversions?.gramsPerUnit?.[unit];
  return isPositive(gramsPerUnit) ? grams / gramsPerUnit : null;
}

/**
 * Converts a quantity between any two canonical units, using the
 * ingredient's conversion data when the units are of different dimensions.
 * Grams are the common ground: 3 cloves -> 15 g -> 0.3 bulb.
 *
 * @returns {number | null} null when the units cannot be related
 */
export function convertForIngredient(quantity, fromUnit, toUnit, conversions) {
  if (!Number.isFinite(quantity) || unitDimension(fromUnit) === null || unitDimension(toUnit) === null) return null;

  const direct = convertQuantity(quantity, fromUnit, toUnit);
  if (direct !== null) return direct;

  const grams = toGrams(quantity, fromUnit, conversions);
  return grams === null ? null : fromGrams(grams, toUnit, conversions);
}

// Four significant figures: enough to read, without float noise (453.59237 -> 453.6).
const roundForDisplay = (value) => Number(value.toPrecision(4));

/**
 * Number of packages of a product needed to cover one or more recipe lines
 * for the same ingredient. Their amounts are added together before rounding
 * up, so "2 tbsp butter" for the sauce and "1 stick butter" for the pasta
 * come to one package, not two.
 *
 * @param {Array<{ quantity: number | null, unit: string | null }>} needs
 *        A null quantity means "unspecified" (salt to taste). A null unit
 *        means a count of whole items (2 eggs), the same as `each`.
 * @param {{ packageQuantity: number | null, packageUnit: string | null }} product
 * @param {object} [conversions] The ingredient's conversion data, see above.
 *
 * @returns {{
 *   packages: number,
 *   estimated: boolean,
 *   basis: 'calculated' | 'quantity_unspecified' | 'package_size_unknown' | 'units_not_convertible',
 *   required: { quantity: number, unit: string } | null,
 * }}
 *   `required` is the total needed, in the package's unit, rounded for
 *   display; it covers only the lines that could be calculated.
 *
 *   `estimated` is true when at least one line could not be calculated, and
 *   `basis` then says why. `packages` is what the calculable lines need, and
 *   never less than 1.
 */
export function calculatePackagesForAll(needs, product, conversions) {
  if (!isPositive(product?.packageQuantity) || unitDimension(product.packageUnit) === null) {
    return { packages: 1, estimated: true, basis: 'package_size_unknown', required: null };
  }

  let total = 0;
  let problem = null;
  for (const need of needs) {
    const required = isPositive(need?.quantity)
      ? convertForIngredient(need.quantity, need.unit ?? 'each', product.packageUnit, conversions)
      : null;
    if (required !== null) total += required;
    else problem ??= isPositive(need?.quantity) ? 'units_not_convertible' : 'quantity_unspecified';
  }

  const ratio = total / product.packageQuantity;
  return {
    packages: Math.max(1, Math.ceil(ratio - LABEL_ROUNDING_TOLERANCE)),
    estimated: problem !== null || needs.length === 0,
    basis: problem ?? (needs.length === 0 ? 'quantity_unspecified' : 'calculated'),
    required: total > 0 ? { quantity: roundForDisplay(total), unit: product.packageUnit } : null,
  };
}

/** Number of packages needed to cover a single recipe line. See calculatePackagesForAll(). */
export function calculatePackages(needed, product, conversions) {
  return calculatePackagesForAll([needed], product, conversions);
}
