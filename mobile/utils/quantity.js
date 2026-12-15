// Reading and writing ingredient amounts as people type them. Pure functions.
//
//   parseAmountInput('1 1/2')  -> { quantity: 1.5, quantityMax: null }
//   formatQuantity(1.5)        -> '1 1/2'
//
// The backend has its own, fuller parser for whole recipe lines. This one
// only handles the amount box in the ingredient editor.

const UNICODE_FRACTIONS = { '½': '1/2', '⅓': '1/3', '⅔': '2/3', '¼': '1/4', '¾': '3/4', '⅛': '1/8', '⅜': '3/8', '⅝': '5/8', '⅞': '7/8' };

/** One number: "2", "1.5", ".5", "3/4", or "1 1/2". Returns NaN if it is none of those. */
function parseNumber(text) {
  const value = text.trim();
  let match;

  if ((match = value.match(/^(\d+)\s+(\d+)\/(\d+)$/))) return Number(match[1]) + Number(match[2]) / Number(match[3]);
  if ((match = value.match(/^(\d+)\/(\d+)$/))) return Number(match[1]) / Number(match[2]);
  if (/^(\d+\.?\d*|\.\d+)$/.test(value)) return Number(value);
  return Number.NaN;
}

/**
 * Reads the amount box: a number, a fraction, a mixed number, or a range
 * ("2-3", "2 to 3"). An empty box means "no amount" (salt to taste).
 *
 * @param {string} text
 * @returns {{ quantity: number | null, quantityMax: number | null } | { error: string }}
 */
export function parseAmountInput(text) {
  const cleaned = String(text ?? '')
    .replace(/[½⅓⅔¼¾⅛⅜⅝⅞]/g, (char) => ` ${UNICODE_FRACTIONS[char]}`)
    .replace(/[‒-—]/g, '-')
    .replace(/\s+/g, ' ')
    .trim();

  if (cleaned === '') return { quantity: null, quantityMax: null };

  const range = cleaned.split(/\s*(?:-|\bto\b)\s*/i);
  const numbers = range.map(parseNumber);
  const valid = numbers.every((number) => Number.isFinite(number) && number > 0);

  if (!valid || numbers.length > 2) {
    return { error: 'Enter an amount like 2, 1.5, 3/4, 1 1/2, or 2-3. Leave it empty for "to taste".' };
  }
  if (numbers.length === 2 && numbers[1] <= numbers[0]) {
    return { error: 'In a range, the second number must be larger than the first.' };
  }
  return { quantity: numbers[0], quantityMax: numbers[1] ?? null };
}

// Fractions cooks actually use. A value within TOLERANCE of one is shown as it.
const FRACTIONS = [
  [1 / 8, '1/8'], [1 / 4, '1/4'], [1 / 3, '1/3'], [3 / 8, '3/8'], [1 / 2, '1/2'],
  [5 / 8, '5/8'], [2 / 3, '2/3'], [3 / 4, '3/4'], [7 / 8, '7/8'],
];
const TOLERANCE = 0.01;

/**
 * A number the way a recipe writes it: 1.5 -> "1 1/2", 0.333 -> "1/3",
 * 2 -> "2". Values that are no common fraction keep up to two decimals.
 */
export function formatQuantity(value) {
  if (!Number.isFinite(value)) return '';

  const whole = Math.floor(value + TOLERANCE);
  const rest = value - whole;
  if (Math.abs(rest) < TOLERANCE) return String(whole);

  const fraction = FRACTIONS.find(([amount]) => Math.abs(amount - rest) < TOLERANCE);
  if (fraction) return whole === 0 ? fraction[1] : `${whole} ${fraction[1]}`;

  return String(Number(value.toFixed(2)));
}

// Units offered in the editor, in the order shown. `null` is a plain count ("2 eggs").
export const UNIT_OPTIONS = [null, 'tsp', 'tbsp', 'cup', 'oz', 'lb', 'g', 'kg', 'ml', 'l', 'fl oz', 'clove', 'stick', 'can', 'pinch'];

// Units written out as words take a plural; abbreviations do not.
const PLURALS = {
  cup: 'cups', clove: 'cloves', bulb: 'bulbs', stick: 'sticks', sprig: 'sprigs', stalk: 'stalks',
  slice: 'slices', bunch: 'bunches', can: 'cans', jar: 'jars', package: 'packages', pinch: 'pinches', dash: 'dashes',
};

/** The unit as shown after a quantity: unitLabel('cup', 2) -> 'cups'. A count has no label. */
export function unitLabel(unit, quantity = 1) {
  if (!unit || unit === 'each') return '';
  return quantity > 1 && PLURALS[unit] ? PLURALS[unit] : unit;
}

/**
 * The amount of an ingredient line as text: "1 1/2 cups", "2-3 cloves", "2".
 * Empty when the line has no quantity.
 *
 * @param {{ quantity: number | null, quantityMax?: number | null, unit?: string | null }} line
 */
export function formatAmount({ quantity, quantityMax = null, unit = null }) {
  if (quantity === null || quantity === undefined) return unitLabel(unit);

  const amount = quantityMax ? `${formatQuantity(quantity)}-${formatQuantity(quantityMax)}` : formatQuantity(quantity);
  return [amount, unitLabel(unit, quantityMax ?? quantity)].filter(Boolean).join(' ');
}
