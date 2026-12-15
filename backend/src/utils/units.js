// Measurement units: one canonical spelling per unit, and conversion between
// units of the same dimension. Pure functions, no I/O.
//
// Used by the ingestion pipeline (package sizes) and by recipe parsing.
//
// There are four dimensions:
//
//   mass     g, kg, oz, lb ...            convertible to one another
//   volume   ml, l, cup, tbsp, tsp ...    convertible to one another
//   count    each                         "3 eggs"
//   portion  clove, bulb, stick, can ...  a piece or container of something
//
// Portion units have no fixed size: a clove of garlic and a stick of butter
// mean nothing without the ingredient. They convert only to themselves here.
// Relating them (or a volume) to a weight needs per-ingredient data; see
// utils/packageQuantity.js.

// Each canonical unit maps to its dimension and, where one exists, how many
// base units it equals. Base units: gram (mass), millilitre (volume), each
// (count). Volume units are US customary (a US cup and fluid ounce, not the
// imperial or metric ones).
const UNITS = {
  mg: { dimension: 'mass', toBase: 0.001 },
  g: { dimension: 'mass', toBase: 1 },
  kg: { dimension: 'mass', toBase: 1000 },
  oz: { dimension: 'mass', toBase: 28.349523125 },
  lb: { dimension: 'mass', toBase: 453.59237 },

  ml: { dimension: 'volume', toBase: 1 },
  cl: { dimension: 'volume', toBase: 10 },
  dl: { dimension: 'volume', toBase: 100 },
  l: { dimension: 'volume', toBase: 1000 },
  'fl oz': { dimension: 'volume', toBase: 29.5735295625 },
  pt: { dimension: 'volume', toBase: 473.176473 },
  qt: { dimension: 'volume', toBase: 946.352946 },
  gal: { dimension: 'volume', toBase: 3785.411784 },

  // Recipe measures. A pinch and a dash have no legal definition; these are
  // the conventional kitchen values (1/16 and 1/8 teaspoon).
  tsp: { dimension: 'volume', toBase: 4.92892159375 },
  tbsp: { dimension: 'volume', toBase: 14.78676478125 },
  cup: { dimension: 'volume', toBase: 236.5882365 },
  pinch: { dimension: 'volume', toBase: 0.30805759961 },
  dash: { dimension: 'volume', toBase: 0.61611519922 },

  each: { dimension: 'count', toBase: 1 },

  // Portion units: no toBase, because their size depends on the ingredient.
  clove: { dimension: 'portion' },
  bulb: { dimension: 'portion' },
  stick: { dimension: 'portion' },
  sprig: { dimension: 'portion' },
  stalk: { dimension: 'portion' },
  slice: { dimension: 'portion' },
  bunch: { dimension: 'portion' },
  can: { dimension: 'portion' },
  jar: { dimension: 'portion' },
  package: { dimension: 'portion' },
};

const BASE_UNIT = { mass: 'g', volume: 'ml', count: 'each' };

// Every accepted spelling, lower-case with periods removed, mapped to its
// canonical unit.
const ALIASES = {
  mg: ['mg', 'milligram', 'milligrams'],
  g: ['g', 'gr', 'gm', 'gram', 'grams', 'gramme', 'grammes'],
  kg: ['kg', 'kgs', 'kilo', 'kilos', 'kilogram', 'kilograms'],
  oz: ['oz', 'ozs', 'ounce', 'ounces', 'onz'],
  lb: ['lb', 'lbs', 'pound', 'pounds'],
  ml: ['ml', 'mls', 'milliliter', 'milliliters', 'millilitre', 'millilitres'],
  cl: ['cl', 'centiliter', 'centiliters', 'centilitre', 'centilitres'],
  dl: ['dl', 'deciliter', 'deciliters', 'decilitre', 'decilitres'],
  l: ['l', 'lt', 'ltr', 'liter', 'liters', 'litre', 'litres'],
  'fl oz': ['fl oz', 'floz', 'fl ozs', 'fluid ounce', 'fluid ounces', 'oz fl'],
  pt: ['pt', 'pts', 'pint', 'pints'],
  qt: ['qt', 'qts', 'quart', 'quarts'],
  gal: ['gal', 'gals', 'gallon', 'gallons'],
  tsp: ['tsp', 'tsps', 'teaspoon', 'teaspoons'],
  tbsp: ['tbsp', 'tbsps', 'tbs', 'tbl', 'tablespoon', 'tablespoons'],
  cup: ['cup', 'cups'],
  pinch: ['pinch', 'pinches'],
  dash: ['dash', 'dashes'],
  clove: ['clove', 'cloves'],
  bulb: ['bulb', 'bulbs', 'head', 'heads'],
  stick: ['stick', 'sticks'],
  sprig: ['sprig', 'sprigs'],
  stalk: ['stalk', 'stalks'],
  slice: ['slice', 'slices'],
  bunch: ['bunch', 'bunches'],
  can: ['can', 'cans', 'tin', 'tins'],
  jar: ['jar', 'jars'],
  package: ['package', 'packages', 'pkg', 'pkgs', 'packet', 'packets'],
  each: ['each', 'ea', 'ct', 'count', 'pc', 'pcs', 'piece', 'pieces', 'unit', 'units'],
};

const ALIAS_TO_UNIT = new Map(
  Object.entries(ALIASES).flatMap(([unit, spellings]) => spellings.map((spelling) => [spelling, unit])),
);

/**
 * Converts any accepted spelling to the canonical unit.
 * normalizeUnit('Ounces') -> 'oz', normalizeUnit('FL. OZ.') -> 'fl oz'
 *
 * @param {unknown} raw
 * @returns {string | null} canonical unit, or null if unrecognized
 */
export function normalizeUnit(raw) {
  if (typeof raw !== 'string') return null;
  const cleaned = raw.toLowerCase().replace(/\./g, '').replace(/\s+/g, ' ').trim();
  return ALIAS_TO_UNIT.get(cleaned) ?? null;
}

/** 'mass' | 'volume' | 'count' | 'portion', or null if the unit is not canonical. */
export function unitDimension(unit) {
  return UNITS[unit]?.dimension ?? null;
}

/**
 * Converts a quantity between two canonical units.
 * Returns null when either unit is unknown or the units cannot be related
 * without knowing the ingredient: grams cannot become millilitres without a
 * density, and cloves cannot become bulbs without knowing what they are
 * cloves of.
 *
 * @returns {number | null}
 */
export function convertQuantity(quantity, fromUnit, toUnit) {
  const from = UNITS[fromUnit];
  const to = UNITS[toUnit];
  if (!from || !to || !Number.isFinite(quantity)) return null;
  if (fromUnit === toUnit) return quantity;
  if (from.dimension !== to.dimension || from.toBase === undefined || to.toBase === undefined) return null;
  return (quantity * from.toBase) / to.toBase;
}

/**
 * Expresses a quantity in its dimension's base unit (g, ml, or each).
 * toBaseUnit(2, 'lb') -> { quantity: 907.18474, unit: 'g' }
 *
 * A portion unit is its own base: toBaseUnit(3, 'clove') -> { quantity: 3, unit: 'clove' }
 *
 * @returns {{ quantity: number, unit: string } | null}
 */
export function toBaseUnit(quantity, unit) {
  const info = UNITS[unit];
  if (!info || !Number.isFinite(quantity)) return null;
  if (info.toBase === undefined) return { quantity, unit };
  return { quantity: quantity * info.toBase, unit: BASE_UNIT[info.dimension] };
}
