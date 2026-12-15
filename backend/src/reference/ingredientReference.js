// What the application knows about an ingredient beyond its name: the other
// names a recipe may use for it, its category, and the figures needed to
// compare a recipe's units with a package's units.
//
// This is reference data kept in code, looked up by ingredient name. It is
// here because the database's Ingredients table holds a name and a
// description only; an ingredient the table lists but this file does not is
// still usable, it just has no aliases and no unit conversions.
//
// `aliases` are the other names a recipe may use for the same thing. Recipe
// text is matched against the name and aliases only, as whole names. "milk"
// is deliberately not an alias of whole milk: a recipe that says "milk" has
// not said which, and the application does not guess.
//
// `conversions` holds what is needed when a recipe and a package measure
// different things:
//
//   gramsPerMl    density, for volume <-> weight   (1 cup flour ~ 140 g)
//   gramsPerUnit  weight of one piece, by unit     (1 clove garlic ~ 5 g);
//                 `each` is one whole item          (1 chicken breast ~ 225 g)
//
// The figures are APPROXIMATE kitchen values, good enough to decide between
// one package and two. They are not nutritional or scientific data. Where a
// figure varies in practice (a scooped cup of flour weighs more than a
// spooned one) the heavier value is used, so the shopper is not left short.

import { normalizeIngredientName } from '../utils/ingredientNames.js';

const INGREDIENT_REFERENCE = {
  'chicken breast': {
    aliases: ['boneless skinless chicken breast', 'skinless chicken breast', 'chicken breast fillet'],
    category: 'meat',
    conversions: { gramsPerUnit: { each: 225 } },
  },
  'fettuccine': {
    aliases: ['fettuccini', 'fettucine', 'fettuccine pasta'],
    category: 'pasta',
    conversions: {},
  },
  'heavy cream': {
    aliases: ['heavy whipping cream', 'double cream', 'whipping cream'],
    category: 'dairy',
    conversions: { gramsPerMl: 1.01 },
  },
  'garlic': {
    aliases: ['garlic clove', 'fresh garlic'],
    category: 'produce',
    conversions: { gramsPerMl: 0.6, gramsPerUnit: { clove: 5, bulb: 50 } },
  },
  'all-purpose flour': {
    aliases: ['flour', 'plain flour', 'ap flour', 'white flour'],
    category: 'baking',
    conversions: { gramsPerMl: 0.59 },
  },
  'whole milk': {
    aliases: ['full-fat milk', 'full cream milk'],
    category: 'dairy',
    conversions: { gramsPerMl: 1.03 },
  },
  'parmesan': {
    aliases: ['parmesan cheese', 'parmigiano reggiano', 'parmigiano'],
    category: 'dairy',
    conversions: { gramsPerMl: 0.42 },
  },
  'butter': {
    aliases: ['unsalted butter', 'sweet cream butter'],
    category: 'dairy',
    conversions: { gramsPerMl: 0.96, gramsPerUnit: { stick: 113 } },
  },
  'olive oil': {
    aliases: ['extra virgin olive oil', 'extra-virgin olive oil', 'evoo'],
    category: 'oils',
    conversions: { gramsPerMl: 0.91 },
  },
  'garlic powder': {
    aliases: ['powdered garlic', 'granulated garlic'],
    category: 'spices',
    conversions: { gramsPerMl: 0.65 },
  },
  'reduced-fat milk': {
    aliases: ['2% milk', '2% reduced fat milk', 'reduced fat 2% milk'],
    category: 'dairy',
    conversions: { gramsPerMl: 1.03 },
  },
  'salt': {
    aliases: ['table salt', 'kosher salt', 'sea salt', 'fine salt'],
    category: 'spices',
    conversions: { gramsPerMl: 1.2 },
  },
  'black pepper': {
    aliases: ['pepper', 'ground black pepper', 'ground pepper'],
    category: 'spices',
    conversions: { gramsPerMl: 0.47 },
  },
  'egg': {
    aliases: ['chicken egg', 'whole egg'],
    category: 'dairy',
    conversions: { gramsPerUnit: { each: 50 } },
  },
};

const byNormalizedName = new Map(
  Object.entries(INGREDIENT_REFERENCE).map(([name, entry]) => [normalizeIngredientName(name), entry]),
);

/** Every ingredient name this file has an entry for. */
export const REFERENCE_INGREDIENT_NAMES = Object.freeze(Object.keys(INGREDIENT_REFERENCE));

/**
 * The reference entry for an ingredient name, compared in normalized form
 * (case, accents, hyphens, plurals), so "Whole Milk" finds "whole milk".
 * An unknown name gets an empty entry, never an error.
 *
 * @param {string} name
 * @returns {{ aliases: string[], category: string | null, conversions: object }} a fresh copy
 */
export function describeIngredient(name) {
  const entry = byNormalizedName.get(normalizeIngredientName(name));
  return entry ? structuredClone(entry) : { aliases: [], category: null, conversions: {} };
}
