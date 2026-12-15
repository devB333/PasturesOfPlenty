// Word lists shared by the recipe parser and the ingredient resolver.

// Participles that describe what the cook does to an ingredient.
//
// Deliberately absent: "ground" and "dried". Ground beef, ground cinnamon, and
// dried oregano are different products from beef, cinnamon sticks, and fresh
// oregano, so those words are part of the ingredient's identity.
export const PREPARATION_WORDS = new Set([
  'beaten', 'blanched', 'chilled', 'chopped', 'cooked', 'cooled', 'cored', 'crumbled', 'crushed',
  'cubed', 'deveined', 'diced', 'divided', 'drained', 'grated', 'halved', 'julienned', 'mashed',
  'melted', 'minced', 'packed', 'peeled', 'pitted', 'quartered', 'rinsed', 'seeded', 'shredded',
  'shelled', 'sifted', 'sliced', 'softened', 'thawed', 'toasted', 'trimmed', 'whisked', 'zested',
]);

// Adverbs that introduce a preparation: "finely chopped", "freshly ground".
export const PREPARATION_ADVERBS = new Set([
  'coarsely', 'finely', 'freshly', 'lightly', 'roughly', 'thickly', 'thinly', 'very', 'well',
]);

// Words in front of a name that describe the item without changing what it is.
export const DESCRIPTOR_WORDS = new Set(['small', 'medium', 'large', 'big', 'jumbo', 'fresh', 'ripe', 'organic']);
