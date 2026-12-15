// Ingredient name normalization: turns the many ways a recipe can write an
// ingredient into one comparison key. Pure functions, no I/O.
//
//   'All-Purpose Flour'  -> 'all purpose flour'
//   'Chicken breasts'    -> 'chicken breast'
//   'Jalapeños'          -> 'jalapeno'
//
// The key is for comparing names, never for display. Both sides of every
// comparison go through this function, so its rough edges ("chives" becomes
// "chive") are harmless as long as it is consistent.

// Plurals the suffix rules below would get wrong.
const IRREGULAR_PLURALS = {
  leaves: 'leaf',
  loaves: 'loaf',
  halves: 'half',
  knives: 'knife',
  teeth: 'tooth',
  feet: 'foot',
};

// Words ending in "s" that are not plurals.
const NOT_PLURAL = new Set(['molasses', 'hummus', 'couscous', 'asparagus', 'citrus', 'swiss', 'schnapps']);

/** Singular form of one lower-case word. */
export function singularize(word) {
  if (Object.hasOwn(IRREGULAR_PLURALS, word)) return IRREGULAR_PLURALS[word];
  if (word.length <= 3 || NOT_PLURAL.has(word) || !word.endsWith('s')) return word;
  if (/(ss|us|is)$/.test(word)) return word; // grass, octopus, anis

  if (word.endsWith('ies') && word.length > 4) return `${word.slice(0, -3)}y`; // berries -> berry
  if (word.endsWith('oes')) return word.slice(0, -2); // tomatoes -> tomato
  if (/(ch|sh|x|z)es$/.test(word)) return word.slice(0, -2); // peaches -> peach
  return word.slice(0, -1); // eggs -> egg, cloves -> clove
}

/**
 * The comparison key for an ingredient name: lower case, accents removed,
 * punctuation and hyphens treated as spaces, each word singular.
 *
 * @param {unknown} name
 * @returns {string} '' when the input has no usable text
 */
export function normalizeIngredientName(name) {
  if (typeof name !== 'string') return '';

  return name
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '') // combining accents left behind by NFKD
    .toLowerCase()
    .replace(/['’]/g, '') // "baker's" -> "bakers"
    .replace(/[^a-z0-9%]+/g, ' ') // keep % so "2% milk" stays distinct
    .trim()
    .split(' ')
    .filter(Boolean)
    .map(singularize)
    .join(' ');
}
