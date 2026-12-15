// Resolves the name written in a recipe ("Chicken breasts") to an ingredient
// in the catalog. This is the first of the two matching steps:
//
//   recipe text --(names and aliases)--> ingredient --(link)--> products
//
// Rules:
//
//   1. A name matches only as a whole, against an ingredient's name or one of
//      its aliases, after normalization (case, accents, hyphens, plurals).
//      Sharing a word is not a match: "garlic powder" does not resolve to
//      garlic, and "milk" does not resolve to whole milk.
//   2. If the whole name is unknown, descriptive words in front of it are
//      removed one at a time and the rest is tried again: "large eggs" ->
//      "eggs", "chopped onion" -> "onion". The catalog is always asked first,
//      so "crushed tomatoes" stays a separate ingredient wherever the catalog
//      lists it as one.
//   3. Nothing else. A name that still does not resolve is reported as
//      unmatched, with look-alike ingredients offered as suggestions for a
//      person to choose from. Suggestions are never used automatically.

import { normalizeIngredientName } from '../utils/ingredientNames.js';
import { DESCRIPTOR_WORDS, PREPARATION_WORDS } from '../utils/recipeVocabulary.js';

const MAX_SUGGESTIONS = 3;
const IGNORED_IN_SUGGESTIONS = new Set(['and', 'or', 'of', 'the', 'with', 'in']);

const isRemovable = (word) => PREPARATION_WORDS.has(word) || DESCRIPTOR_WORDS.has(word);
const summary = ({ id, name }) => ({ id, name });

/**
 * @param {Array<{ id: string, name: string, aliases?: string[] }>} ingredients
 */
export function createIngredientResolver(ingredients) {
  // Normalized name or alias -> every ingredient that claims it. More than one
  // means the catalog itself is ambiguous about that name.
  const byKey = new Map();
  // Per ingredient, the word sets of its names, for suggestions.
  const wordSets = [];

  for (const ingredient of ingredients) {
    const keys = new Set([ingredient.name, ...(ingredient.aliases ?? [])].map(normalizeIngredientName));
    keys.delete('');

    for (const key of keys) {
      const owners = byKey.get(key) ?? [];
      owners.push(ingredient);
      byKey.set(key, owners);
    }
    wordSets.push({ ingredient, names: [...keys].map((key) => new Set(key.split(' '))) });
  }

  /** Ingredients that share words with the name, best overlap first. */
  function suggest(name) {
    const words = new Set(
      normalizeIngredientName(name)
        .split(' ')
        .filter((word) => word && !IGNORED_IN_SUGGESTIONS.has(word)),
    );
    if (words.size === 0) return [];

    return wordSets
      .map(({ ingredient, names }) => {
        // Jaccard similarity against the ingredient's closest name.
        const score = Math.max(
          ...names.map((nameWords) => {
            const shared = [...words].filter((word) => nameWords.has(word)).length;
            return shared / (words.size + nameWords.size - shared);
          }),
        );
        return { ingredient, score };
      })
      .filter(({ score }) => score > 0)
      .sort((a, b) => b.score - a.score || a.ingredient.name.localeCompare(b.ingredient.name))
      .slice(0, MAX_SUGGESTIONS)
      .map(({ ingredient }) => summary(ingredient));
  }

  return {
    /**
     * @param {string} name An ingredient name as written in a recipe.
     * @returns {{
     *   status: 'matched' | 'ambiguous' | 'unmatched',
     *   ingredient: object | null,
     *   method: 'exact' | 'descriptor_removed' | null,
     *   suggestions: Array<{ id: string, name: string }>,
     * }}
     *   `ambiguous` means more than one ingredient lists the name; they are
     *   returned as the suggestions and none is chosen.
     */
    resolve(name) {
      const words = normalizeIngredientName(name).split(' ').filter(Boolean);
      let removed = 0;

      while (words.length > 0) {
        const owners = byKey.get(words.join(' '));
        if (owners?.length === 1) {
          return {
            status: 'matched',
            ingredient: owners[0],
            method: removed === 0 ? 'exact' : 'descriptor_removed',
            suggestions: [],
          };
        }
        if (owners) {
          return { status: 'ambiguous', ingredient: null, method: null, suggestions: owners.map(summary) };
        }
        if (words.length === 1 || !isRemovable(words[0])) break;
        words.shift();
        removed += 1;
      }

      return { status: 'unmatched', ingredient: null, method: null, suggestions: suggest(name) };
    },
  };
}
