import { normalizeUnit } from '../utils/units.js';
import { isPlainObject, optionalPositiveNumber, optionalString, requiredString } from './common.js';

export const RECIPE_LIMITS = {
  titleLength: 200,
  textLength: 20000,
  ingredientCount: 200,
  nameLength: 200,
  preparationLength: 300,
  rawLength: 500,
  idLength: 100,
};

/** One structured ingredient line: the ParsedIngredient shape from services/recipeParser.js. */
function ingredientLine(item, path, issues) {
  if (!isPlainObject(item)) {
    issues.push({ path, message: 'Must be an object.' });
    return null;
  }
  const at = (field) => `${path}.${field}`;

  const name = requiredString(item, 'name', { max: RECIPE_LIMITS.nameLength }, issues, at('name'));

  const quantity = optionalPositiveNumber(item, 'quantity', issues, at('quantity'));
  let quantityMax = optionalPositiveNumber(item, 'quantityMax', issues, at('quantityMax'));
  if (quantityMax !== null && (quantity === null || quantityMax <= quantity)) {
    issues.push({ path: at('quantityMax'), message: 'Must be greater than quantity, which must also be given.' });
    quantityMax = null;
  }

  // Any spelling the unit table knows is accepted and stored in canonical form.
  const unitText = optionalString(item, 'unit', { max: 30 }, issues, at('unit'));
  const unit = unitText === null ? null : normalizeUnit(unitText);
  if (unitText !== null && unit === null) {
    issues.push({ path: at('unit'), message: `"${unitText}" is not a known unit.` });
  }

  if (item.optional !== undefined && typeof item.optional !== 'boolean') {
    issues.push({ path: at('optional'), message: 'Must be true or false.' });
  }

  return {
    raw: optionalString(item, 'raw', { max: RECIPE_LIMITS.rawLength }, issues, at('raw')),
    quantity,
    quantityMax,
    unit,
    name: name?.toLowerCase() ?? null,
    preparation: optionalString(item, 'preparation', { max: RECIPE_LIMITS.preparationLength }, issues, at('preparation')),
    optional: item.optional === true,
    // Set when the user has chosen the catalog ingredient for this line.
    ingredientId: optionalString(item, 'ingredientId', { max: RECIPE_LIMITS.idLength }, issues, at('ingredientId')),
  };
}

/** The `ingredients` array of a request: 1 to 200 structured lines. */
function ingredientLines(value, issues) {
  if (!Array.isArray(value)) {
    issues.push({ path: 'ingredients', message: 'Must be an array.' });
    return null;
  }
  if (value.length === 0 || value.length > RECIPE_LIMITS.ingredientCount) {
    issues.push({ path: 'ingredients', message: `Must contain 1 to ${RECIPE_LIMITS.ingredientCount} items.` });
    return null;
  }
  return value.map((item, index) => ingredientLine(item, `ingredients[${index}]`, issues));
}

/**
 * Body of POST /api/recipes:
 *
 *   { "title"?: string, "text": string }               free text, parsed by the server
 *   { "title"?: string, "ingredients": [ {...}, ... ] } already-structured lines
 *
 * Exactly one of `text` and `ingredients` must be given.
 */
export function createRecipeBody(body) {
  const issues = [];
  if (!isPlainObject(body)) {
    return { value: null, issues: [{ path: '', message: 'Must be a JSON object.' }] };
  }

  const title = optionalString(body, 'title', { max: RECIPE_LIMITS.titleLength }, issues);

  const hasText = body.text !== undefined && body.text !== null;
  const hasIngredients = body.ingredients !== undefined && body.ingredients !== null;
  if (hasText === hasIngredients) {
    issues.push({ path: '', message: 'Provide exactly one of "text" or "ingredients".' });
    return { value: null, issues };
  }

  let text = null;
  let ingredients = null;

  if (hasText) {
    // Not trimmed through optionalString: the text is kept as pasted.
    if (typeof body.text !== 'string') issues.push({ path: 'text', message: 'Must be a string.' });
    else if (body.text.trim() === '') issues.push({ path: 'text', message: 'Must not be empty.' });
    else if (body.text.length > RECIPE_LIMITS.textLength) {
      issues.push({ path: 'text', message: `Must be at most ${RECIPE_LIMITS.textLength} characters.` });
    } else text = body.text;
  } else {
    ingredients = ingredientLines(body.ingredients, issues);
  }

  return { value: { title, text, ingredients }, issues };
}

/**
 * Body of PUT /api/recipes/:id:
 *
 *   { "title"?: string, "ingredients": [ {...}, ... ] }
 *
 * `ingredients` replaces the recipe's lines entirely. Without `title` the
 * existing title is kept.
 */
export function updateRecipeBody(body) {
  const issues = [];
  if (!isPlainObject(body)) {
    return { value: null, issues: [{ path: '', message: 'Must be a JSON object.' }] };
  }

  const title = optionalString(body, 'title', { max: RECIPE_LIMITS.titleLength }, issues);
  const ingredients = ingredientLines(body.ingredients, issues);

  return { value: { title, ingredients }, issues };
}
