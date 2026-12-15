import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { parseIngredientLine, parseRecipeText } from '../src/services/recipeParser.js';

/** Parses a line and returns only the named fields, for compact assertions. */
function parse(line, fields = ['quantity', 'unit', 'name']) {
  const parsed = parseIngredientLine(line);
  return parsed && Object.fromEntries(fields.map((field) => [field, parsed[field]]));
}

describe('parseIngredientLine: quantities', () => {
  test('integers and decimals', () => {
    assert.deepEqual(parse('2 cups flour'), { quantity: 2, unit: 'cup', name: 'flour' });
    assert.deepEqual(parse('1.5 cups flour'), { quantity: 1.5, unit: 'cup', name: 'flour' });
    assert.deepEqual(parse('.5 cup cream'), { quantity: 0.5, unit: 'cup', name: 'cream' });
  });

  test('fractions and mixed numbers', () => {
    assert.equal(parse('3/4 cup sugar').quantity, 0.75);
    assert.equal(parse('1 1/2 cups sugar').quantity, 1.5);
    assert.equal(parse('1-1/2 cups sugar').quantity, 1.5);
    assert.equal(parse('1 and 1/2 cups sugar').quantity, 1.5);
  });

  test('unicode fractions, alone and after a whole number', () => {
    assert.deepEqual(parse('½ cup whole milk'), { quantity: 0.5, unit: 'cup', name: 'whole milk' });
    assert.deepEqual(parse('1½ tsp salt'), { quantity: 1.5, unit: 'tsp', name: 'salt' });
    assert.equal(parse('2 ¾ cups flour').quantity, 2.75);
    assert.equal(parse('⅓ cup oil').quantity, 1 / 3);
  });

  test('ranges keep both ends', () => {
    const fields = ['quantity', 'quantityMax', 'unit', 'name'];
    assert.deepEqual(parse('2-3 cloves garlic', fields), { quantity: 2, quantityMax: 3, unit: 'clove', name: 'garlic' });
    assert.deepEqual(parse('1 to 2 tbsp olive oil', fields), { quantity: 1, quantityMax: 2, unit: 'tbsp', name: 'olive oil' });
    assert.deepEqual(parse('1 or 2 eggs', fields), { quantity: 1, quantityMax: 2, unit: null, name: 'eggs' });
    assert.deepEqual(parse('1/2-3/4 cup sugar', fields), { quantity: 0.5, quantityMax: 0.75, unit: 'cup', name: 'sugar' });
    assert.equal(parse('2 cups flour', fields).quantityMax, null);
  });

  test('words that begin like a range separator are not one', () => {
    assert.deepEqual(parse('2 tomatoes'), { quantity: 2, unit: null, name: 'tomatoes' });
    assert.deepEqual(parse('1 orange'), { quantity: 1, unit: null, name: 'orange' });
  });

  test('number words', () => {
    assert.deepEqual(parse('one onion'), { quantity: 1, unit: null, name: 'onion' });
    assert.deepEqual(parse('Two cups flour'), { quantity: 2, unit: 'cup', name: 'flour' });
    assert.deepEqual(parse('half an onion'), { quantity: 0.5, unit: null, name: 'onion' });
    assert.deepEqual(parse('a half cup milk'), { quantity: 0.5, unit: 'cup', name: 'milk' });
    assert.deepEqual(parse('a dozen eggs'), { quantity: 12, unit: null, name: 'eggs' });
    assert.deepEqual(parse('2 dozen eggs'), { quantity: 24, unit: null, name: 'eggs' });
  });

  test('approximation words are ignored', () => {
    assert.deepEqual(parse('about 2 cups flour'), { quantity: 2, unit: 'cup', name: 'flour' });
    assert.deepEqual(parse('approx. 500 g chicken'), { quantity: 500, unit: 'g', name: 'chicken' });
  });

  test('a zero denominator is not a quantity', () => {
    assert.equal(parse('1/0 cup sugar').quantity, null);
  });
});

describe('parseIngredientLine: unspecified quantities', () => {
  const fields = ['quantity', 'unit', 'name', 'preparation'];

  test('"to taste" and similar leave the quantity null and are kept as a note', () => {
    assert.deepEqual(parse('salt to taste', fields), { quantity: null, unit: null, name: 'salt', preparation: 'to taste' });
    assert.deepEqual(parse('Salt, to taste', fields), { quantity: null, unit: null, name: 'salt', preparation: 'to taste' });
    assert.deepEqual(parse('olive oil for drizzling', fields), {
      quantity: null, unit: null, name: 'olive oil', preparation: 'for drizzling',
    });
    assert.deepEqual(parse('flour as needed', fields), { quantity: null, unit: null, name: 'flour', preparation: 'as needed' });
  });

  test('a bare name has no quantity', () => {
    assert.deepEqual(parse('butter', fields), { quantity: null, unit: null, name: 'butter', preparation: null });
  });

  test('vague amounts are a note, not a number', () => {
    assert.deepEqual(parse('a few sprigs thyme', fields), { quantity: null, unit: 'sprig', name: 'thyme', preparation: 'a few' });
    assert.deepEqual(parse('a handful of spinach', fields), {
      quantity: null, unit: null, name: 'spinach', preparation: 'a handful of',
    });
  });

  test('"plus more" keeps the stated quantity', () => {
    assert.deepEqual(parse('2 tbsp olive oil, plus more for drizzling', fields), {
      quantity: 2, unit: 'tbsp', name: 'olive oil', preparation: 'plus more for drizzling',
    });
    assert.deepEqual(parse('1 cup flour plus extra for dusting', fields), {
      quantity: 1, unit: 'cup', name: 'flour', preparation: 'plus extra for dusting',
    });
  });
});

describe('parseIngredientLine: units', () => {
  test('recipe measures in every common spelling', () => {
    assert.equal(parse('1 teaspoon salt').unit, 'tsp');
    assert.equal(parse('1 tsp. salt').unit, 'tsp');
    assert.equal(parse('2 Tablespoons butter').unit, 'tbsp');
    assert.equal(parse('2 tbsp butter').unit, 'tbsp');
    assert.equal(parse('2 cups milk').unit, 'cup');
    assert.equal(parse('1 lb chicken').unit, 'lb');
    assert.equal(parse('8 ounces cream cheese').unit, 'oz');
    assert.deepEqual(parse('2 fl. oz. olive oil'), { quantity: 2, unit: 'fl oz', name: 'olive oil' });
  });

  test('T is a tablespoon and t is a teaspoon', () => {
    assert.equal(parse('2 T butter').unit, 'tbsp');
    assert.equal(parse('2 t vanilla').unit, 'tsp');
    assert.equal(parse('2 c flour').unit, 'cup');
  });

  test('a unit attached to its number', () => {
    assert.deepEqual(parse('500g fettuccine'), { quantity: 500, unit: 'g', name: 'fettuccine' });
    assert.deepEqual(parse('250ml heavy cream'), { quantity: 250, unit: 'ml', name: 'heavy cream' });
  });

  test('"of" after the unit is dropped', () => {
    assert.deepEqual(parse('2 cups of heavy cream'), { quantity: 2, unit: 'cup', name: 'heavy cream' });
    assert.deepEqual(parse('a pinch of salt'), { quantity: 1, unit: 'pinch', name: 'salt' });
  });

  test('a unit with no number means one of it', () => {
    assert.deepEqual(parse('Pinch of salt'), { quantity: 1, unit: 'pinch', name: 'salt' });
    assert.deepEqual(parse('stick of butter'), { quantity: 1, unit: 'stick', name: 'butter' });
  });

  test('produce and portion units', () => {
    assert.deepEqual(parse('3 cloves garlic'), { quantity: 3, unit: 'clove', name: 'garlic' });
    assert.deepEqual(parse('1 bulb garlic'), { quantity: 1, unit: 'bulb', name: 'garlic' });
    assert.deepEqual(parse('1 head garlic'), { quantity: 1, unit: 'bulb', name: 'garlic' });
    assert.deepEqual(parse('1 stick butter'), { quantity: 1, unit: 'stick', name: 'butter' });
    assert.deepEqual(parse('2 sprigs rosemary'), { quantity: 2, unit: 'sprig', name: 'rosemary' });
  });

  test('a portion unit written after the name', () => {
    assert.deepEqual(parse('3 garlic cloves'), { quantity: 3, unit: 'clove', name: 'garlic' });
    assert.deepEqual(parse('2 celery stalks'), { quantity: 2, unit: 'stalk', name: 'celery' });
  });

  test('no unit means a count of whole items', () => {
    assert.deepEqual(parse('2 eggs'), { quantity: 2, unit: null, name: 'eggs' });
    assert.deepEqual(parse('2 chicken breasts'), { quantity: 2, unit: null, name: 'chicken breasts' });
  });

  test('a unit word with nothing after it is the ingredient itself', () => {
    assert.deepEqual(parse('4 cloves'), { quantity: 4, unit: null, name: 'cloves' });
  });

  test('measure modifiers before a unit become a note', () => {
    const fields = ['quantity', 'unit', 'name', 'preparation'];
    assert.deepEqual(parse('1 heaping tbsp sugar', fields), { quantity: 1, unit: 'tbsp', name: 'sugar', preparation: 'heaping' });
    assert.deepEqual(parse('2 large cloves garlic', fields), { quantity: 2, unit: 'clove', name: 'garlic', preparation: 'large' });
  });

  test('a size word before a name stays in the name for the resolver to judge', () => {
    assert.deepEqual(parse('2 large eggs'), { quantity: 2, unit: null, name: 'large eggs' });
  });

  test('a container size is multiplied out', () => {
    assert.deepEqual(parse('1 (14.5 oz) can diced tomatoes'), { quantity: 14.5, unit: 'oz', name: 'diced tomatoes' });
    assert.deepEqual(parse('2 (8-ounce) packages cream cheese'), { quantity: 16, unit: 'oz', name: 'cream cheese' });
    assert.deepEqual(parse('2 8-ounce packages cream cheese'), { quantity: 16, unit: 'oz', name: 'cream cheese' });
    assert.deepEqual(parse('2 14 oz cans coconut milk'), { quantity: 28, unit: 'oz', name: 'coconut milk' });
    assert.deepEqual(parse('2 cans (15 oz each) black beans'), { quantity: 30, unit: 'oz', name: 'black beans' });
    assert.deepEqual(parse('1 can (14 oz) coconut milk'), { quantity: 14, unit: 'oz', name: 'coconut milk' });
  });

  test('a parenthesis that is not a size is only a remark', () => {
    const fields = ['quantity', 'unit', 'name', 'preparation'];
    assert.deepEqual(parse('1/2 cup (1 stick) butter', fields), { quantity: 0.5, unit: 'cup', name: 'butter', preparation: '1 stick' });
    assert.deepEqual(parse('1 can (drained) chickpeas', fields), { quantity: 1, unit: 'can', name: 'chickpeas', preparation: 'drained' });
    assert.deepEqual(parse('2 (6 oz) salmon fillets', fields), { quantity: 12, unit: 'oz', name: 'salmon fillets', preparation: null });
  });
});

describe('parseIngredientLine: preparation notes', () => {
  const fields = ['name', 'preparation'];

  test('text after a comma', () => {
    assert.deepEqual(parse('1 onion, finely chopped', fields), { name: 'onion', preparation: 'finely chopped' });
    assert.deepEqual(parse('2 cloves garlic, peeled and minced', fields), { name: 'garlic', preparation: 'peeled and minced' });
  });

  test('participles trailing the name without a comma', () => {
    assert.deepEqual(parse('1 onion finely chopped', fields), { name: 'onion', preparation: 'finely chopped' });
    assert.deepEqual(parse('2 eggs beaten', fields), { name: 'eggs', preparation: 'beaten' });
    assert.deepEqual(parse('3 garlic cloves minced', fields), { name: 'garlic', preparation: 'minced' });
    assert.deepEqual(parse('1 cup butter melted and cooled', fields), { name: 'butter', preparation: 'melted and cooled' });
  });

  test('an adverb and participle before the name', () => {
    assert.deepEqual(parse('2 tbsp finely chopped parsley', fields), { name: 'parsley', preparation: 'finely chopped' });
    assert.deepEqual(parse('1 tsp freshly ground black pepper', fields), { name: 'black pepper', preparation: 'freshly ground' });
  });

  test('a bare participle before the name is left in the name', () => {
    // "crushed tomatoes" and "ground beef" are products in their own right;
    // only the catalog can tell them from "chopped onion".
    assert.equal(parse('1 can crushed tomatoes').name, 'crushed tomatoes');
    assert.equal(parse('1 lb ground beef').name, 'ground beef');
    assert.equal(parse('1 cup chopped onion').name, 'chopped onion');
  });

  test('parenthetical remarks', () => {
    assert.deepEqual(parse('1 cup butter (2 sticks), softened', fields), { name: 'butter', preparation: '2 sticks, softened' });
    assert.deepEqual(parse('200 g (7 oz) parmesan', fields), { name: 'parmesan', preparation: '7 oz' });
  });

  test('none', () => {
    assert.equal(parse('2 cups flour', fields).preparation, null);
  });
});

describe('parseIngredientLine: optional items', () => {
  const fields = ['quantity', 'unit', 'name', 'preparation', 'optional'];

  test('marked in parentheses, after a comma, or as a prefix', () => {
    assert.deepEqual(parse('2 tbsp parsley (optional)', fields), {
      quantity: 2, unit: 'tbsp', name: 'parsley', preparation: null, optional: true,
    });
    assert.deepEqual(parse('2 tbsp parsley, chopped, optional', fields), {
      quantity: 2, unit: 'tbsp', name: 'parsley', preparation: 'chopped', optional: true,
    });
    assert.deepEqual(parse('Optional: 1 tsp vanilla', fields), {
      quantity: 1, unit: 'tsp', name: 'vanilla', preparation: null, optional: true,
    });
    assert.equal(parse('red pepper flakes, if desired', fields).optional, true);
  });

  test('everything else is required', () => {
    assert.equal(parse('2 cups flour', fields).optional, false);
  });
});

describe('parseIngredientLine: line handling', () => {
  test('bullets, checkboxes, and list numbers are removed', () => {
    for (const line of ['- 2 cups flour', '* 2 cups flour', '• 2 cups flour', '[ ] 2 cups flour', '1. 2 cups flour', '3) 2 cups flour']) {
      assert.deepEqual(parse(line), { quantity: 2, unit: 'cup', name: 'flour' }, line);
    }
  });

  test('a list number is not mistaken for a decimal quantity', () => {
    assert.equal(parse('1.5 cups flour').quantity, 1.5);
  });

  test('the original line is kept as `raw`', () => {
    assert.equal(parseIngredientLine('  -  2   cups Flour, sifted ').raw, '- 2 cups Flour, sifted');
  });

  test('names are lower-cased and keep accents and hyphens', () => {
    assert.equal(parse('2 cups All-Purpose Flour').name, 'all-purpose flour');
    assert.equal(parse('1 Jalapeño, seeded').name, 'jalapeño');
  });

  test('returns null when there is no ingredient name', () => {
    assert.equal(parseIngredientLine(''), null);
    assert.equal(parseIngredientLine('   '), null);
    assert.equal(parseIngredientLine('---'), null);
    assert.equal(parseIngredientLine('to taste'), null);
    assert.equal(parseIngredientLine('2'), null);
  });

  test('words that are also JavaScript object properties are plain names', () => {
    assert.deepEqual(parse('constructor'), { quantity: null, unit: null, name: 'constructor' });
    assert.deepEqual(parse('2 toString'), { quantity: 2, unit: null, name: 'tostring' });
  });
});

describe('parseRecipeText', () => {
  test('parses a bare list, one ingredient per line, skipping blank lines', () => {
    const result = parseRecipeText('2 cups flour\n\n1 tsp salt\r\n3 eggs\n');

    assert.deepEqual(result.ingredients.map((line) => line.name), ['flour', 'salt', 'eggs']);
    assert.equal(result.title, null);
    assert.deepEqual(result.skipped, []);
  });

  test('starts after an "Ingredients" heading and takes the first line above it as the title', () => {
    const result = parseRecipeText('# Chicken Alfredo\nServes 4\n\n**Ingredients**\n- 2 cups heavy cream\n- 1 cup parmesan');

    assert.equal(result.title, 'Chicken Alfredo');
    assert.deepEqual(result.ingredients.map((line) => line.name), ['heavy cream', 'parmesan']);
  });

  test('stops at the instructions', () => {
    for (const heading of ['Instructions', 'Directions:', 'METHOD', '## Steps']) {
      const result = parseRecipeText(`2 cups flour\n1 tsp salt\n\n${heading}\n1. Mix the flour and salt.\n2. Bake.`);
      assert.deepEqual(result.ingredients.map((line) => line.name), ['flour', 'salt'], heading);
    }
  });

  test('sub-headings are skipped and reported', () => {
    const result = parseRecipeText('For the sauce:\n2 cups heavy cream\nFor the pasta:\n1 lb fettuccine');

    assert.deepEqual(result.ingredients.map((line) => line.name), ['heavy cream', 'fettuccine']);
    assert.deepEqual(result.skipped, [
      { line: 1, text: 'For the sauce:', reason: 'heading' },
      { line: 3, text: 'For the pasta:', reason: 'heading' },
    ]);
  });

  test('a line ending in a colon that starts with a quantity is an ingredient', () => {
    const result = parseRecipeText('2 cups flour:');
    assert.equal(result.ingredients.length, 1);
  });

  test('prose and unreadable lines are skipped and reported with their line numbers', () => {
    const prose = `Mix ${'everything together very thoroughly and '.repeat(6)}serve.`;
    const result = parseRecipeText(`2 cups flour\n${prose}\nto taste\n---\n1 tsp salt`);

    assert.deepEqual(result.ingredients.map((line) => line.name), ['flour', 'salt']);
    assert.deepEqual(result.skipped.map(({ line, reason }) => ({ line, reason })), [
      { line: 2, reason: 'too_long' },
      { line: 3, reason: 'unreadable' },
    ]);
  });

  test('empty and non-string input yield nothing', () => {
    assert.deepEqual(parseRecipeText(''), { title: null, ingredients: [], skipped: [] });
    assert.deepEqual(parseRecipeText(null), { title: null, ingredients: [], skipped: [] });
  });
});
