import { HttpError, notFound, validationError } from '../utils/httpError.js';
import { parseIngredientLine, parseRecipeText } from './recipeParser.js';
import { createIngredientResolver } from './ingredientResolver.js';

const DEFAULT_TITLE = 'Untitled recipe';

const ingredientSummary = ({ id, name, category }) => ({ id, name, category });

/**
 * The amount to shop for. For a range ("2-3 cloves") that is the upper end,
 * so the shopper is not left short.
 */
export const shoppingAmount = (line) => ({ quantity: line.quantityMax ?? line.quantity, unit: line.unit });

/**
 * Creates, reads, edits, and deletes recipes.
 *
 * A recipe is stored as its parsed ingredient lines plus, for each line, the
 * id of the catalog ingredient it resolved to. The candidate products are
 * NOT stored: they are looked up each time the recipe is read, so a recipe
 * always reflects the current catalog.
 *
 * @param {{ repositories: object, productMatchingService: object }} deps
 */
export function createRecipeService({ repositories, productMatchingService }) {
  /**
   * "Salt and pepper to taste" names two ingredients on one line. When a line
   * has no quantity and does not resolve as a whole, it is split on "and",
   * but only if every part resolves by itself - otherwise it is left alone
   * ("macaroni and cheese" stays one unmatched line).
   */
  function splitCompoundLine(line, resolver) {
    const parts = line.name.split(/\s+(?:and|&)\s+/);
    if (line.quantity !== null || parts.length < 2) return null;

    const lines = [];
    for (const part of parts) {
      const parsed = parseIngredientLine(part);
      if (!parsed || resolver.resolve(parsed.name).status !== 'matched') return null;
      lines.push({
        ...line,
        name: parsed.name,
        preparation: [parsed.preparation, line.preparation].filter(Boolean).join(', ') || null,
      });
    }
    return lines;
  }

  /** Attaches `ingredientId` and `matchMethod` to parsed lines. */
  function resolveLines(lines, resolver) {
    return lines.flatMap((line) => {
      if (line.ingredientId) return [{ ...line, matchMethod: 'selected' }];

      const resolved = resolver.resolve(line.name);
      if (resolved.status !== 'matched') {
        const split = splitCompoundLine(line, resolver);
        if (split) return resolveLines(split, resolver);
      }
      return [{ ...line, ingredientId: resolved.ingredient?.id ?? null, matchMethod: resolved.method }];
    });
  }

  /**
   * Each stored line paired with the catalog ingredient it resolves to today.
   *
   * The stored link wins. If the ingredient has since left the catalog, or
   * the line never resolved, the name is tried against the catalog as it is
   * now.
   *
   * @returns {Promise<Array<{ line: object, resolved: { status, ingredient, method, suggestions } }>>}
   *   `resolved.ingredient` is the full catalog ingredient, or null.
   */
  async function resolveStoredLines(recipe) {
    const catalog = await repositories.ingredients.findAll();
    const byId = new Map(catalog.map((ingredient) => [ingredient.id, ingredient]));
    const resolver = createIngredientResolver(catalog);

    return recipe.ingredients.map(({ ingredientId, matchMethod, ...line }) => {
      const stored = ingredientId ? byId.get(ingredientId) : undefined;
      const resolved = stored
        ? { status: 'matched', ingredient: stored, method: matchMethod, suggestions: [] }
        : resolver.resolve(line.name);
      return { line, resolved };
    });
  }

  /** A structured line may name its ingredient outright (the user picked one); the id must exist. */
  function assertKnownIngredientIds(lines, catalog) {
    const known = new Set(catalog.map((ingredient) => ingredient.id));
    const issues = lines.flatMap((line, index) =>
      line.ingredientId && !known.has(line.ingredientId)
        ? [{ path: `body.ingredients[${index}].ingredientId`, message: 'No ingredient with this id.' }]
        : [],
    );
    if (issues.length > 0) throw validationError(issues);
  }

  async function findRecipe(id) {
    const recipe = await repositories.recipes.findById(id);
    if (!recipe) throw notFound(`No recipe with id "${id}".`);
    return recipe;
  }

  /** The stored recipe, with each line's ingredient and candidate products filled in. */
  async function describe(recipe) {
    const ingredients = await Promise.all(
      (await resolveStoredLines(recipe)).map(async ({ line, resolved }) => ({
        ...line,
        matchStatus: resolved.status,
        matchMethod: resolved.method,
        ingredient: resolved.ingredient ? ingredientSummary(resolved.ingredient) : null,
        suggestions: resolved.suggestions,
        products: resolved.ingredient
          ? await productMatchingService.findProductsFor(resolved.ingredient, shoppingAmount(line))
          : [],
      })),
    );

    const matched = ingredients.filter((line) => line.matchStatus === 'matched').length;
    return {
      id: recipe.id,
      title: recipe.title,
      createdAt: recipe.createdAt,
      updatedAt: recipe.updatedAt ?? null,
      source: recipe.source,
      text: recipe.text,
      ingredients,
      skippedLines: recipe.skippedLines,
      summary: {
        ingredientCount: ingredients.length,
        matchedCount: matched,
        unmatchedCount: ingredients.length - matched,
      },
    };
  }

  return {
    /**
     * Creates a recipe from free text OR from already-structured ingredient
     * lines (exactly one of the two; the request validator guarantees it).
     *
     * Structured lines are the same shape the parser produces, so anything
     * that can produce that shape - the app after the user edits a line, or
     * later an OCR or AI extractor - enters here without touching the parser.
     *
     * @param {{ title: string | null, text: string | null, ingredients: object[] | null }} input
     */
    async createRecipe({ title, text, ingredients }) {
      const catalog = await repositories.ingredients.findAll();
      const resolver = createIngredientResolver(catalog);

      let lines;
      let skippedLines = [];
      let inferredTitle = null;

      if (text !== null) {
        const parsed = parseRecipeText(text);
        ({ ingredients: lines, skipped: skippedLines, title: inferredTitle } = parsed);
        if (lines.length === 0) {
          throw new HttpError(422, 'NO_INGREDIENTS_FOUND', 'No ingredients could be read from the recipe text.', {
            skippedLines,
          });
        }
      } else {
        assertKnownIngredientIds(ingredients, catalog);
        lines = ingredients;
      }

      const recipe = await repositories.recipes.create({
        title: title ?? inferredTitle ?? DEFAULT_TITLE,
        source: text !== null ? 'text' : 'structured',
        text,
        ingredients: resolveLines(lines, resolver),
        skippedLines,
      });
      return describe(recipe);
    },

    async getRecipe(id) {
      return describe(await findRecipe(id));
    },

    /** Every stored recipe, newest first, without its ingredient lines. */
    async listRecipes() {
      const recipes = await repositories.recipes.findAll();
      return recipes.map((recipe) => ({
        id: recipe.id,
        title: recipe.title,
        createdAt: recipe.createdAt,
        updatedAt: recipe.updatedAt ?? null,
        ingredientCount: recipe.ingredients.length,
      }));
    },

    /**
     * Replaces a recipe's ingredient lines (and, if given, its title) with
     * the user's edited version. Every line is resolved afresh, so renaming
     * a line re-matches it. The original text and skipped lines are kept as
     * a record of where the recipe came from.
     *
     * @param {string} id
     * @param {{ title: string | null, ingredients: object[] }} changes
     */
    async updateRecipe(id, { title, ingredients }) {
      const existing = await findRecipe(id);
      const catalog = await repositories.ingredients.findAll();
      assertKnownIngredientIds(ingredients, catalog);

      const updated = await repositories.recipes.update(id, {
        title: title ?? existing.title,
        ingredients: resolveLines(ingredients, createIngredientResolver(catalog)),
      });
      return describe(updated);
    },

    /** Deletes a recipe for good; there is no undo. */
    async deleteRecipe(id) {
      if (!(await repositories.recipes.remove(id))) throw notFound(`No recipe with id "${id}".`);
      return { id };
    },

    /**
     * A stored recipe with each line resolved against the current catalog,
     * for services that go on to shop for it (store matching).
     *
     * @returns {Promise<{ recipe: object, lines: Array<{ line: object, resolved: object }> }>}
     */
    async getResolvedRecipe(id) {
      const recipe = await findRecipe(id);
      return { recipe, lines: await resolveStoredLines(recipe) };
    },
  };
}
