// Turns a failed request into something to show the user. Pure functions.

/** "body.ingredients[2].unit" -> "Ingredient 3, unit"; "body.text" -> "Recipe text". */
function describePath(path) {
  const line = path.match(/^body\.ingredients\[(\d+)\](?:\.(\w+))?$/);
  if (line) {
    const field = { name: 'name', quantity: 'amount', quantityMax: 'amount', unit: 'unit', preparation: 'notes' }[line[2]];
    return `Ingredient ${Number(line[1]) + 1}${field ? `, ${field}` : ''}`;
  }
  return { 'body.text': 'Recipe text', 'body.title': 'Title', 'body.ingredients': 'Ingredients' }[path] ?? null;
}

const MESSAGES = {
  NETWORK_ERROR: 'The app could not reach the server. Check that the backend is running and try again.',
  TIMEOUT: 'The server took too long to answer. Try again.',
  NO_INGREDIENTS_FOUND: 'No ingredients could be read from that text. Put one ingredient on each line, like "2 cups flour".',
  NO_MATCHABLE_INGREDIENTS:
    "None of this recipe's ingredients are in the catalog yet, so there is nothing to search for. Edit the recipe and pick an ingredient for each line.",
  ZIP_NOT_FOUND: 'That ZIP code was not found. Check the number, or try a neighboring ZIP code.',
  DATABASE_UNAVAILABLE: 'The server could not reach its database. Check that the database is running and try again.',
  NOT_FOUND: 'That could not be found. It may have been removed, or the server may have restarted.',
};

/**
 * @param {unknown} error Usually an ApiError from services/api.js.
 * @returns {{ message: string, details: string[] }}
 *   `details` lists individual problems (validation issues), possibly empty.
 */
export function describeError(error) {
  const code = error?.code;

  if (code === 'VALIDATION_ERROR') {
    const issues = Array.isArray(error.details?.issues) ? error.details.issues : [];
    return {
      message: 'Some of what was entered is not valid.',
      details: issues.map((issue) => {
        const where = describePath(issue.path);
        return where ? `${where}: ${issue.message}` : issue.message;
      }),
    };
  }

  return { message: MESSAGES[code] ?? error?.message ?? 'Something went wrong. Try again.', details: [] };
}
