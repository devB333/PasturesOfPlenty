// Deterministic recipe parser: turns pasted recipe text into structured
// ingredient lines. Pure functions, no I/O, no catalog knowledge.
//
//   '1 1/2 cups all-purpose flour, sifted'
//     -> { quantity: 1.5, unit: 'cup', name: 'all-purpose flour', preparation: 'sifted', ... }
//
// THE BOUNDARY. Everything downstream (ingredient resolution, product
// matching, package counts) consumes only the ParsedIngredient shape below.
// This parser is one producer of that shape. An OCR pipeline or an
// AI-assisted extractor can be another: it returns the same objects and
// nothing downstream changes. `POST /api/recipes` already accepts the shape
// directly, as `ingredients`, for exactly that reason.
//
// ParsedIngredient:
//
//   raw          string | null   the line as written (null for structured input)
//   quantity     number | null   null = unspecified ("salt to taste")
//   quantityMax  number | null   upper end of a range ("2-3 cloves"), else null
//   unit         string | null   canonical unit from utils/units.js;
//                                null = a count of whole items ("2 eggs")
//   name         string          the ingredient, lower case ("all-purpose flour")
//   preparation  string | null   everything else: "finely chopped", "to taste"
//   optional     boolean
//
// What the parser deliberately does not do: decide what the ingredient *is*.
// It does not know that "chopped onion" is an onion while "crushed tomatoes"
// is a product in its own right, so a participle in front of the name stays
// in the name. The ingredient resolver settles that against the catalog.

import { normalizeUnit, unitDimension } from '../utils/units.js';
import { PREPARATION_ADVERBS, PREPARATION_WORDS } from '../utils/recipeVocabulary.js';

const UNICODE_FRACTIONS = {
  '½': '1/2', '⅓': '1/3', '⅔': '2/3', '¼': '1/4', '¾': '3/4',
  '⅕': '1/5', '⅖': '2/5', '⅗': '3/5', '⅘': '4/5', '⅙': '1/6',
  '⅚': '5/6', '⅛': '1/8', '⅜': '3/8', '⅝': '5/8', '⅞': '7/8',
};

const NUMBER_WORDS = {
  a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6,
  seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, half: 0.5,
};

// Phrases that stand where a quantity would but do not state one.
const VAGUE_QUANTITY = /^(a few|a couple(?: of)?|a handful(?: of)?|some|several)\b\s*/i;

// Words that describe how a measure is filled or how big a piece is. They are
// only consumed when a unit follows ("1 heaping tbsp", "2 large cloves").
const MEASURE_MODIFIERS = new Set([
  'heaping', 'heaped', 'scant', 'level', 'rounded', 'generous', 'packed',
  'small', 'medium', 'large', 'big',
]);

// Phrases at the end of a line that say how the ingredient is used, not what it is.
const TRAILING_PHRASE =
  /[\s,]*\b(to taste|as needed|as required|if needed|at room temperature|for (?:serving|garnish|garnishing|dusting|greasing|frying|drizzling|brushing|sprinkling|the pan)|plus (?:more|extra)\b.*)$/i;

// Recipe shorthand that depends on case: T = tablespoon, t = teaspoon.
const CASE_SENSITIVE_UNITS = { T: 'tbsp', t: 'tsp', c: 'cup', C: 'cup' };

const BULLET = /^(?:[-*+•·▪◦‣●○□☐]+|\[[ xX]?\]|\d{1,2}[.)](?=\s))\s*/;

const SECTION_START = /^ingredients?$/i;
const SECTION_END = /^(instructions?|directions?|method|steps?|preparation|procedure|how to make(?: it)?)$/i;

// Lines longer than this are prose (a pasted instruction paragraph), not an ingredient.
const MAX_LINE_LENGTH = 200;

/** Unicode fractions, dashes, and whitespace reduced to plain ASCII forms. */
function cleanLine(line) {
  return String(line)
    .replace(/[½⅓⅔¼¾⅕⅖⅗⅘⅙⅚⅛⅜⅝⅞]/g, (char) => ` ${UNICODE_FRACTIONS[char]}`)
    .replace(/⁄/g, '/') // fraction slash
    .replace(/[‒–—]/g, '-') // figure, en, and em dashes
    .replace(/[   \t]/g, ' ')
    .replace(/[*_#`]+/g, (run) => (run === '*' ? run : ' ')) // markdown emphasis and headings
    .replace(/\s+/g, ' ')
    .trim()
    .replace(BULLET, '')
    .trim();
}

// A mixed number ("1 1/2", "1-1/2", "1 and 1/2"), a fraction, or a decimal.
const NUMBER = /^(?:(\d+)(?:\s+and\s+|\s+|-)(\d+)\/(\d+)|(\d+)\/(\d+)|(\d*\.\d+|\d+))/;

/** Reads a number from the start of `text`. */
function readNumber(text) {
  const match = text.match(NUMBER);
  if (!match) return null;

  const [all, whole, mixedTop, mixedBottom, top, bottom, plain] = match;
  let value;
  if (whole !== undefined) value = Number(whole) + Number(mixedTop) / Number(mixedBottom);
  else if (top !== undefined) value = Number(top) / Number(bottom);
  else value = Number(plain);

  if (!Number.isFinite(value)) return null; // a zero denominator
  return { value, rest: text.slice(all.length) };
}

/** Reads a number written as a word: "a", "two", "half a", "a dozen". */
function readNumberWord(text) {
  const match = text.match(/^([a-z]+)\b\s*/i);
  const word = match?.[1].toLowerCase();
  if (!match || !Object.hasOwn(NUMBER_WORDS, word)) return null;

  let value = NUMBER_WORDS[word];
  let rest = text.slice(match[0].length);

  if (word === 'half') {
    rest = rest.replace(/^(?:an?|of)\b\s*/i, ''); // "half a cup", "half an onion"
  } else if (word === 'a' || word === 'an') {
    // "a" is only a quantity in front of something countable. "a half cup"
    // and "a dozen eggs" are handled here; plain "a pinch of salt" is 1 pinch.
    const half = rest.match(/^half\b\s*/i);
    if (half) {
      value = 0.5;
      rest = rest.slice(half[0].length);
    }
  }
  return { value, rest };
}

/**
 * Reads the quantity at the start of a line.
 * @returns {{ quantity: number | null, quantityMax: number | null, rest: string, vague: string | null }}
 */
function readQuantity(text) {
  let rest = text.replace(/^(?:about|approximately|approx\.?|around|roughly|~)\s*/i, '');

  const vague = rest.match(VAGUE_QUANTITY);
  if (vague) {
    return { quantity: null, quantityMax: null, rest: rest.slice(vague[0].length), vague: vague[1].toLowerCase() };
  }

  const first = readNumber(rest) ?? readNumberWord(rest);
  if (!first) return { quantity: null, quantityMax: null, rest, vague: null };

  let quantity = first.value;
  let quantityMax = null;
  rest = first.rest;

  // A range: "2-3", "2 to 3", "1 or 2".
  const separator = rest.match(/^\s*(?:-|to\b|or\b)\s*/i);
  if (separator) {
    const second = readNumber(rest.slice(separator[0].length));
    if (second && second.value > quantity) {
      quantityMax = second.value;
      rest = second.rest;
    }
  }

  // "2 dozen eggs", "a dozen eggs".
  const dozen = rest.match(/^\s*dozen\b/i);
  if (dozen) {
    quantity *= 12;
    if (quantityMax !== null) quantityMax *= 12;
    rest = rest.slice(dozen[0].length);
  }

  return { quantity, quantityMax, rest: rest.trimStart(), vague: null };
}

/**
 * Reads a unit from the start of `text`: one or two words, with or without a
 * trailing period. Returns null when the next word is not a unit.
 */
function readUnit(text) {
  const words = text.split(' ');
  const strip = (word) => word.replace(/[.,]+$/, '');

  const first = strip(words[0] ?? '');
  if (Object.hasOwn(CASE_SENSITIVE_UNITS, first)) {
    return { unit: CASE_SENSITIVE_UNITS[first], rest: words.slice(1).join(' ') };
  }

  for (const count of [2, 1]) {
    if (words.length < count) continue;
    const candidate = words.slice(0, count).map(strip).join(' ');
    const unit = normalizeUnit(candidate);
    if (unit) return { unit, rest: words.slice(count).join(' ') };
  }
  return null;
}

/**
 * Reads a package size that sits between a count and its container:
 * "1 (14.5 oz) can ...", "2 8-ounce packages ...", "2 14 oz cans ...".
 * Also used for a size that follows the container: "2 cans (15 oz each) ...".
 *
 * Without parentheses or a hyphen the size must be followed by a container,
 * otherwise "2 3 oz ..." would be ambiguous.
 */
function readContainerSize(text) {
  const isSize = (unit) => ['mass', 'volume'].includes(unitDimension(unit));

  const parenthesized = text.match(/^\(\s*(?:about\s+)?([^()]+?)\s*\)\s*/i);
  if (parenthesized) {
    const number = readNumber(parenthesized[1].replace(/\s+each$/i, ''));
    const unit = number && readUnit(number.rest.replace(/^[-\s]+/, ''));
    if (!unit || unit.rest.trim() !== '' || !isSize(unit.unit)) return null;
    return { quantity: number.value, unit: unit.unit, rest: text.slice(parenthesized[0].length) };
  }

  const number = readNumber(text);
  if (!number) return null;
  const hyphenated = number.rest.startsWith('-');
  const unit = readUnit(number.rest.replace(/^[-\s]+/, ''));
  if (!unit || !isSize(unit.unit)) return null;

  const container = readUnit(unit.rest);
  const hasContainer = container !== null && unitDimension(container.unit) === 'portion';
  if (!hyphenated && !hasContainer) return null;

  return { quantity: number.value, unit: unit.unit, rest: unit.rest };
}

/** Removes every "(...)" from `text`, returning the contents separately. */
function extractParentheticals(text) {
  const contents = [];
  const without = text.replace(/\(([^()]*)\)/g, (_, inner) => {
    if (inner.trim()) contents.push(inner.trim());
    return ' ';
  });
  return { text: without.replace(/\s+/g, ' ').trim(), contents };
}

/**
 * Parses one ingredient line.
 *
 * @param {string} line
 * @returns {object | null} A ParsedIngredient, or null when no ingredient
 *   name could be found in the line.
 */
export function parseIngredientLine(line) {
  const raw = String(line).replace(/\s+/g, ' ').trim();
  let text = cleanLine(raw);
  if (!text) return null;

  const notes = [];
  let optional = false;

  // "optional" can appear anywhere: "(optional)", ", optional", "Optional: ...".
  const withoutOptional = text
    .replace(/\(\s*(?:optional|if desired)\s*\)/gi, ' ')
    .replace(/(^|[\s,])(?:optional|if desired)\b:?/gi, '$1');
  if (withoutOptional !== text) {
    optional = true;
    text = withoutOptional.replace(/\s+/g, ' ').replace(/\s+,/g, ',').trim().replace(/^,\s*|,$/g, '');
  }

  // --- quantity -----------------------------------------------------------
  const read = readQuantity(text);
  let { quantity, quantityMax } = read;
  text = read.rest;
  if (read.vague) notes.push(read.vague);

  // --- unit ---------------------------------------------------------------
  let unit = null;
  let unitText = null; // the unit as written, in case it turns out to be the name

  const size = quantity !== null ? readContainerSize(text) : null;
  if (size) {
    // "2 (8 oz) packages cream cheese" is 16 oz of cream cheese.
    text = size.rest;
    const container = readUnit(text);
    if (container && ['portion', 'count'].includes(unitDimension(container.unit))) text = container.rest;
    quantity *= size.quantity;
    if (quantityMax !== null) quantityMax *= size.quantity;
    unit = size.unit;
  } else {
    const words = text.split(' ');
    const modifier = words[0]?.toLowerCase();
    if (MEASURE_MODIFIERS.has(modifier) && readUnit(words.slice(1).join(' '))) {
      notes.push(modifier);
      text = words.slice(1).join(' ');
    }
    // A number glued to its unit ("500g") arrives here as "g ...".
    const found = readUnit(text);
    if (found && (quantity !== null || read.vague)) {
      unit = found.unit;
      unitText = text.slice(0, text.length - found.rest.length).trim();
      text = found.rest;

      // The size can also follow the container: "2 cans (15 oz each) beans".
      const sizeAfter = quantity !== null && unitDimension(unit) === 'portion' && text.startsWith('(')
        ? readContainerSize(text)
        : null;
      if (sizeAfter) {
        quantity *= sizeAfter.quantity;
        if (quantityMax !== null) quantityMax *= sizeAfter.quantity;
        unit = sizeAfter.unit;
        unitText = null;
        text = sizeAfter.rest;
      }
    } else if (found && /^of\s/i.test(found.rest)) {
      // "Pinch of salt", "stick of butter": no number, so one is meant.
      quantity = 1;
      unit = found.unit;
      text = found.rest;
    }
  }
  text = text.replace(/^of\s+/i, '');

  // --- name and preparation -------------------------------------------------
  const parentheticals = extractParentheticals(text);
  text = parentheticals.text;

  // The name ends at the first comma, semicolon, or spaced dash.
  const split = text.match(/^(.*?)\s*(?:[,;]|\s-\s)\s*(.*)$/);
  let name = split ? split[1] : text;
  const afterName = split ? split[2] : '';

  const trailing = [];
  for (let phrase = name.match(TRAILING_PHRASE); phrase; phrase = name.match(TRAILING_PHRASE)) {
    trailing.unshift(phrase[1].toLowerCase());
    name = name.slice(0, phrase.index);
  }

  let words = name.toLowerCase().split(' ').filter(Boolean);

  // "finely chopped parsley": an adverb marks what follows as preparation.
  const leading = [];
  while (words.length > 2 && PREPARATION_ADVERBS.has(words[0])) {
    const adverbs = [];
    while (PREPARATION_ADVERBS.has(words[adverbs.length])) adverbs.push(words[adverbs.length]);
    const participle = words[adverbs.length];
    const isPreparation = PREPARATION_WORDS.has(participle) || participle === 'ground';
    if (!isPreparation || words.length <= adverbs.length + 1) break;
    leading.push([...adverbs, participle].join(' '));
    words = words.slice(adverbs.length + 1);
  }

  // "2 eggs beaten", "1 onion finely chopped".
  const after = [];
  while (words.length > 1 && PREPARATION_WORDS.has(words.at(-1))) {
    let phrase = words.pop();
    while (words.length > 1 && PREPARATION_ADVERBS.has(words.at(-1))) phrase = `${words.pop()} ${phrase}`;
    // "butter melted and cooled"
    if (words.length > 2 && words.at(-1) === 'and' && PREPARATION_WORDS.has(words.at(-2))) {
      phrase = `${words.pop()} ${phrase}`;
    }
    after.unshift(phrase);
  }

  // "3 garlic cloves", "2 celery stalks": the unit follows the name.
  if (unit === null && quantity !== null && words.length > 1) {
    const last = normalizeUnit(words.at(-1));
    if (last && unitDimension(last) === 'portion') {
      unit = last;
      words.pop();
    }
  }

  name = words.join(' ').replace(/^[^\p{L}\p{N}%]+|[^\p{L}\p{N}%]+$/gu, '');

  // "4 cloves": the word read as a unit was the ingredient itself.
  if (!name && unitText) {
    name = unitText.toLowerCase().replace(/[.,]+$/, '');
    unit = null;
  }
  if (!name) return null;

  notes.push(...leading, after.join(' '), ...parentheticals.contents, ...trailing);
  notes.push(afterName.replace(/^[\s,;]+|[\s,;.]+$/g, ''));

  return {
    raw,
    quantity,
    quantityMax,
    unit,
    name,
    preparation: notes.filter(Boolean).join(', ') || null,
    optional,
  };
}

/** A line with its decoration removed, for recognizing headings. */
const headingText = (line) => cleanLine(line).replace(/[*:]+/g, ' ').replace(/\s+/g, ' ').trim();

/**
 * Parses pasted recipe text, one ingredient per line.
 *
 * Handles the usual shapes of a pasted recipe:
 *   - a bare ingredient list;
 *   - a title, then an "Ingredients" heading, then the list: parsing starts
 *     after the heading and the first line above it is offered as the title;
 *   - a list followed by "Instructions" / "Directions" / "Method": parsing
 *     stops there;
 *   - sub-headings such as "For the sauce:", which are skipped.
 *
 * @param {string} text
 * @returns {{
 *   title: string | null,
 *   ingredients: object[],
 *   skipped: Array<{ line: number, text: string, reason: 'heading' | 'too_long' | 'unreadable' }>,
 * }}
 *   `title` is null unless the text had an "Ingredients" heading with a line
 *   above it. `skipped` lists every non-blank line inside the ingredient
 *   section that did not become an ingredient, with its 1-based line number.
 */
export function parseRecipeText(text) {
  const lines = String(text ?? '').split(/\r\n|\r|\n/);

  const start = lines.findIndex((line) => SECTION_START.test(headingText(line)));
  const title = start > 0 ? (lines.slice(0, start).map(headingText).find(Boolean) ?? null) : null;

  const ingredients = [];
  const skipped = [];

  for (let index = start + 1; index < lines.length; index += 1) {
    const original = lines[index].trim();
    if (!original) continue;

    const heading = headingText(original);
    if (SECTION_END.test(heading)) break;

    const skip = (reason) => skipped.push({ line: index + 1, text: original, reason });

    if (!/[\p{L}\p{N}]/u.test(heading)) continue; // only decoration, e.g. "---"
    if (/:\s*\**$/.test(original) && !/^\W*\d/.test(original)) skip('heading');
    else if (original.length > MAX_LINE_LENGTH) skip('too_long');
    else {
      const parsed = parseIngredientLine(original);
      if (parsed) ingredients.push(parsed);
      else skip('unreadable');
    }
  }

  return { title, ingredients, skipped };
}
