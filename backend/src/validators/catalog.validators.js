import { isPlainObject, optionalString } from './common.js';

const MAX_FILTER_LENGTH = 100;

/** Builds a query validator that accepts the named optional text filters and drops everything else. */
function textFilters(fields) {
  return (query) => {
    const issues = [];
    const source = isPlainObject(query) ? query : {};
    const value = {};

    for (const field of fields) {
      // A repeated parameter (?q=a&q=b) arrives as an array and is rejected.
      const text = optionalString(source, field, { max: MAX_FILTER_LENGTH }, issues);
      if (text !== null) value[field] = text;
    }
    return { value, issues };
  };
}

/** Query of GET /api/products: ?ingredientId=&category=&q= (all optional). */
export const listProductsQuery = textFilters(['ingredientId', 'category', 'q']);

/** Query of GET /api/ingredients: ?category=&q= (both optional). */
export const listIngredientsQuery = textFilters(['category', 'q']);
