// The editable copy of a recipe's ingredient lines used on the Recipe screen.
// Pure functions: each returns new data and never changes its input.
//
// A draft line holds the fields the user can edit, plus `match`: what is
// currently known about which catalog ingredient the line is.
//
//   match.status   'matched'    the server matched it
//                  'unmatched'  the server could not; `suggestions` may help
//                  'ambiguous'  several ingredients share the name
//                  'chosen'     the user picked a suggestion; not saved yet
//                  'pending'    the name was typed or changed; the server
//                               will match it when the recipe is saved

let nextKey = 1;
/** A unique key for a draft line, for React lists. */
const newKey = () => `line-${nextKey++}`;

/** Draft lines for a recipe as returned by the API. */
export function toDraftLines(ingredients) {
  return ingredients.map((line) => ({
    key: newKey(),
    raw: line.raw ?? null,
    quantity: line.quantity,
    quantityMax: line.quantityMax,
    unit: line.unit,
    name: line.name,
    preparation: line.preparation,
    optional: line.optional,
    // Sent back only when the user chose the ingredient; otherwise the server
    // matches by name, as it did the first time.
    ingredientId: line.matchMethod === 'selected' ? (line.ingredient?.id ?? null) : null,
    match: {
      status: line.matchStatus,
      ingredient: line.ingredient,
      suggestions: line.suggestions ?? [],
      productCount: line.products?.length ?? 0,
    },
  }));
}

/** A new, empty line for "Add ingredient". */
export function emptyDraftLine() {
  return {
    key: newKey(),
    raw: null,
    quantity: null,
    quantityMax: null,
    unit: null,
    name: '',
    preparation: null,
    optional: false,
    ingredientId: null,
    match: { status: 'pending', ingredient: null, suggestions: [], productCount: 0 },
  };
}

const sameName = (a, b) => a.trim().toLowerCase() === b.trim().toLowerCase();

/**
 * Applies edited fields to a line. If the name changed, what was known about
 * its match no longer applies: the choice is dropped and the line waits for
 * the server.
 */
export function applyEdit(line, fields) {
  const edited = { ...line, ...fields, name: fields.name.trim(), preparation: fields.preparation?.trim() || null };

  if (sameName(line.name, edited.name)) return edited;
  return {
    ...edited,
    raw: null,
    ingredientId: null,
    match: { status: 'pending', ingredient: null, suggestions: [], productCount: 0 },
  };
}

/** Records that the user picked `ingredient` (an { id, name } suggestion) for a line. */
export function chooseIngredient(line, ingredient) {
  return {
    ...line,
    ingredientId: ingredient.id,
    match: { status: 'chosen', ingredient, suggestions: line.match.suggestions, productCount: 0 },
  };
}

/** The lines in the shape PUT /api/recipes/:id expects. */
export function toRequestLines(lines) {
  return lines.map(({ raw, quantity, quantityMax, unit, name, preparation, optional, ingredientId }) => ({
    raw,
    quantity,
    quantityMax,
    unit,
    name,
    preparation,
    optional,
    ingredientId,
  }));
}

/** Counts for the summary line above the list. */
export function summarize(lines) {
  const count = (status) => lines.filter((line) => line.match.status === status).length;
  return {
    total: lines.length,
    matched: count('matched') + count('chosen'),
    needAttention: count('unmatched') + count('ambiguous'),
    pending: count('pending'),
  };
}
