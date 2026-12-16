import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { startTestServer } from './helpers/testServer.js';

const ALFREDO = `Chicken Alfredo

Ingredients:
- 1 lb fettuccine
- 2 boneless skinless chicken breasts
- 2 cups heavy cream
- 2-3 cloves garlic, minced
- 1 1/2 cups grated Parmesan
- 1 stick butter
- 1 cup milk
- Salt and freshly ground black pepper, to taste
- 2 tbsp chopped parsley (optional)

Instructions:
1. Boil the pasta until al dente.
2. Simmer the cream with the garlic.`;

describe('recipe endpoints', () => {
  let server;

  const post = async (body, raw = false) => {
    const res = await fetch(`${server.baseUrl}/api/recipes`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: raw ? body : JSON.stringify(body),
    });
    return { status: res.status, body: await res.json() };
  };
  const get = async (path) => {
    const res = await fetch(`${server.baseUrl}${path}`);
    return { status: res.status, body: await res.json() };
  };
  const issuePaths = (response) => response.body.error.details.issues.map((issue) => issue.path);

  before(async () => {
    server = await startTestServer();
  });
  after(async () => {
    await server.close();
  });

  describe('POST /api/recipes with text', () => {
    let recipe;
    const line = (name) => recipe.ingredients.find((item) => item.name === name);

    before(async () => {
      const response = await post({ text: ALFREDO });
      assert.equal(response.status, 201);
      assert.equal(response.body.success, true);
      recipe = response.body.data;
    });

    test('stores the recipe with an id, a timestamp, and the original text', () => {
      assert.equal(typeof recipe.id, 'string');
      assert.ok(!Number.isNaN(Date.parse(recipe.createdAt)));
      assert.equal(recipe.source, 'text');
      assert.equal(recipe.text, ALFREDO);
    });

    test('takes the title from the line above the ingredients heading', () => {
      assert.equal(recipe.title, 'Chicken Alfredo');
    });

    test('parses the ingredient list and nothing from the instructions', () => {
      assert.deepEqual(recipe.ingredients.map((item) => item.name), [
        'fettuccine',
        'boneless skinless chicken breasts',
        'heavy cream',
        'garlic',
        'grated parmesan',
        'butter',
        'milk',
        'salt',
        'black pepper',
        'chopped parsley',
      ]);
      assert.deepEqual(recipe.skippedLines, []);
    });

    test('each line carries its parsed fields', () => {
      const garlic = line('garlic');

      assert.equal(garlic.raw, '- 2-3 cloves garlic, minced');
      assert.equal(garlic.quantity, 2);
      assert.equal(garlic.quantityMax, 3);
      assert.equal(garlic.unit, 'clove');
      assert.equal(garlic.preparation, 'minced');
      assert.equal(garlic.optional, false);
      assert.equal(line('chopped parsley').optional, true);
    });

    test('resolves lines to catalog ingredients', () => {
      assert.deepEqual(line('fettuccine').ingredient, { id: 'ing-002', name: 'fettuccine', category: 'pasta' });
      assert.equal(line('fettuccine').matchStatus, 'matched');
      assert.equal(line('fettuccine').matchMethod, 'exact');
      assert.equal(line('boneless skinless chicken breasts').ingredient.name, 'chicken breast');
      assert.equal(line('grated parmesan').ingredient.name, 'parmesan');
      assert.equal(line('grated parmesan').matchMethod, 'descriptor_removed');
    });

    test('splits "salt and ... pepper" into two resolved lines', () => {
      assert.equal(line('salt').ingredient.name, 'salt');
      assert.equal(line('black pepper').ingredient.name, 'black pepper');
      assert.equal(line('salt').quantity, null);
      assert.equal(line('salt').preparation, 'to taste');
      assert.equal(line('black pepper').preparation, 'freshly ground, to taste');
      assert.equal(line('salt').raw, line('black pepper').raw);
    });

    test('does not guess: "milk" is unmatched and offers suggestions', () => {
      const milk = line('milk');

      assert.equal(milk.matchStatus, 'unmatched');
      assert.equal(milk.matchMethod, null);
      assert.equal(milk.ingredient, null);
      assert.deepEqual(milk.products, []);
      assert.deepEqual(milk.suggestions.map((item) => item.name), ['reduced-fat milk', 'whole milk']);
    });

    test('an ingredient the catalog lacks is unmatched with no products', () => {
      assert.equal(line('chopped parsley').matchStatus, 'unmatched');
      assert.deepEqual(line('chopped parsley').products, []);
    });

    test('lists candidate products with package counts', () => {
      const purchases = (name) =>
        Object.fromEntries(line(name).products.map((product) => [product.id, product.purchase.packages]));

      // 2 cups of cream is 473 ml: two 237 ml cartons or one 473 ml carton.
      assert.deepEqual(purchases('heavy cream'), { 'prod-005': 2, 'prod-006': 1 });
      // 1 lb of pasta fits a 454 g or 500 g package.
      assert.deepEqual(purchases('fettuccine'), { 'prod-003': 1, 'prod-004': 1 });
      assert.deepEqual(purchases('butter'), { 'prod-016': 1 });
    });

    test('shops for the upper end of a range', () => {
      const bulb = line('garlic').products.find((product) => product.id === 'prod-007');
      // 3 cloves, not 2: 0.3 of a bulb.
      assert.deepEqual(bulb.purchase.required, { quantity: 0.3, unit: 'bulb' });
    });

    test('garlic offers no garlic powder', () => {
      assert.ok(line('garlic').products.every((product) => !/powder/i.test(product.name)));
    });

    test('an unspecified quantity is an estimated single package', () => {
      const [salt] = line('salt').products;
      assert.deepEqual(salt.purchase, { packages: 1, estimated: true, basis: 'quantity_unspecified', required: null });
    });

    test('summarizes how many lines matched', () => {
      assert.deepEqual(recipe.summary, { ingredientCount: 10, matchedCount: 8, unmatchedCount: 2 });
    });
  });

  describe('POST /api/recipes: titles and skipped lines', () => {
    test('an explicit title wins over an inferred one', async () => {
      const { body } = await post({ title: '  Weeknight Pasta ', text: ALFREDO });
      assert.equal(body.data.title, 'Weeknight Pasta');
    });

    test('a bare list gets a placeholder title', async () => {
      const { body } = await post({ text: '2 cups flour\n1 tsp salt' });
      assert.equal(body.data.title, 'Untitled recipe');
    });

    test('skipped lines are reported with line numbers and reasons', async () => {
      const { body } = await post({ text: 'For the dough:\n2 cups flour\nto taste' });

      assert.deepEqual(body.data.ingredients.map((item) => item.name), ['flour']);
      assert.deepEqual(body.data.skippedLines, [
        { line: 1, text: 'For the dough:', reason: 'heading' },
        { line: 3, text: 'to taste', reason: 'unreadable' },
      ]);
    });

    test('a compound line is left whole unless every part is a known ingredient', async () => {
      const { body } = await post({ text: 'macaroni and cheese\nsalt and vinegar' });
      assert.deepEqual(body.data.ingredients.map((item) => item.name), ['macaroni and cheese', 'salt and vinegar']);
    });

    test('text with no ingredients at all is a 422', async () => {
      const response = await post({ text: 'Ingredients:\n\nInstructions:\nBoil water.' });

      assert.equal(response.status, 422);
      assert.equal(response.body.success, false);
      assert.equal(response.body.error.code, 'NO_INGREDIENTS_FOUND');
      assert.deepEqual(response.body.error.details.skippedLines, []);
    });
  });

  describe('POST /api/recipes with structured ingredients', () => {
    test('accepts the parser\'s own output shape', async () => {
      const response = await post({
        title: 'From an extractor',
        ingredients: [
          { raw: '2 Cups flour', name: 'Flour', quantity: 2, unit: 'Cups', preparation: 'sifted' },
          { name: 'eggs', quantity: 2 },
          { name: 'salt' },
        ],
      });

      assert.equal(response.status, 201);
      const { data } = response.body;
      assert.equal(data.source, 'structured');
      assert.equal(data.text, null);
      assert.deepEqual(data.skippedLines, []);

      const [flour, eggs, salt] = data.ingredients;
      assert.deepEqual(
        { raw: flour.raw, name: flour.name, quantity: flour.quantity, quantityMax: flour.quantityMax, unit: flour.unit },
        { raw: '2 Cups flour', name: 'flour', quantity: 2, quantityMax: null, unit: 'cup' },
      );
      assert.equal(flour.preparation, 'sifted');
      assert.equal(flour.optional, false);
      assert.equal(flour.ingredient.name, 'all-purpose flour');
      assert.equal(eggs.raw, null);
      assert.equal(eggs.unit, null);
      assert.equal(eggs.ingredient.name, 'egg');
      assert.equal(salt.quantity, null);
    });

    test('an explicit ingredientId overrides name resolution', async () => {
      const { body } = await post({ ingredients: [{ name: 'milk', quantity: 1, unit: 'cup', ingredientId: 'ing-006' }] });
      const [milk] = body.data.ingredients;

      assert.equal(milk.matchStatus, 'matched');
      assert.equal(milk.matchMethod, 'selected');
      assert.equal(milk.ingredient.name, 'whole milk');
      assert.ok(milk.products.length > 0);
    });

    test('an unknown ingredientId is a validation error naming the line', async () => {
      const response = await post({ ingredients: [{ name: 'salt' }, { name: 'milk', ingredientId: 'ing-999' }] });

      assert.equal(response.status, 400);
      assert.equal(response.body.error.code, 'VALIDATION_ERROR');
      assert.deepEqual(issuePaths(response), ['body.ingredients[1].ingredientId']);
    });
  });

  describe('POST /api/recipes: validation', () => {
    test('requires exactly one of text and ingredients', async () => {
      for (const body of [{}, { title: 'x' }, { text: '2 eggs', ingredients: [{ name: 'egg' }] }, { text: null }]) {
        const response = await post(body);
        assert.equal(response.status, 400, JSON.stringify(body));
        assert.equal(response.body.error.code, 'VALIDATION_ERROR');
        assert.deepEqual(issuePaths(response), ['body']);
      }
    });

    test('rejects a body that is not a JSON object', async () => {
      for (const raw of ['[]', '"2 eggs"', '42']) {
        const response = await post(raw, true);
        assert.equal(response.status, 400, raw);
      }
    });

    test('rejects text of the wrong type, empty, or too long', async () => {
      assert.deepEqual(issuePaths(await post({ text: 42 })), ['body.text']);
      assert.deepEqual(issuePaths(await post({ text: '   \n ' })), ['body.text']);
      assert.deepEqual(issuePaths(await post({ text: 'a'.repeat(20001) })), ['body.text']);
    });

    test('rejects a bad title', async () => {
      assert.deepEqual(issuePaths(await post({ title: 5, text: '2 eggs' })), ['body.title']);
      assert.deepEqual(issuePaths(await post({ title: 'a'.repeat(201), text: '2 eggs' })), ['body.title']);
    });

    test('rejects ingredients that are not a non-empty array of reasonable size', async () => {
      assert.deepEqual(issuePaths(await post({ ingredients: 'eggs' })), ['body.ingredients']);
      assert.deepEqual(issuePaths(await post({ ingredients: [] })), ['body.ingredients']);
      const tooMany = Array.from({ length: 201 }, () => ({ name: 'egg' }));
      assert.deepEqual(issuePaths(await post({ ingredients: tooMany })), ['body.ingredients']);
    });

    test('reports every problem in every line at once', async () => {
      const response = await post({
        ingredients: [
          { name: '  ', quantity: -1, unit: 'smidgen', optional: 'yes' },
          'eggs',
          { name: 'flour', quantity: 2, quantityMax: 1 },
          { name: 'salt', quantityMax: 3 },
          { name: 7, quantity: '2', preparation: 'x'.repeat(301) },
        ],
      });

      assert.equal(response.status, 400);
      assert.deepEqual(issuePaths(response), [
        'body.ingredients[0].name',
        'body.ingredients[0].quantity',
        'body.ingredients[0].unit',
        'body.ingredients[0].optional',
        'body.ingredients[1]',
        'body.ingredients[2].quantityMax',
        'body.ingredients[3].quantityMax',
        'body.ingredients[4].name',
        'body.ingredients[4].quantity',
        'body.ingredients[4].preparation',
      ]);
      const unitIssue = response.body.error.details.issues.find((issue) => issue.path.endsWith('.unit'));
      assert.match(unitIssue.message, /smidgen/);
    });

    test('nothing is stored when validation fails', async () => {
      const failed = await post({ ingredients: [{ name: '' }] });
      assert.equal(failed.status, 400);
      assert.equal('data' in failed.body, false);
    });
  });

  describe('GET /api/recipes', () => {
    test('lists recipes newest first, as summaries without their lines', async () => {
      const fresh = await startTestServer();
      try {
        const postTo = (body) =>
          fetch(`${fresh.baseUrl}/api/recipes`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(body),
          }).then((res) => res.json());

        const empty = await (await fetch(`${fresh.baseUrl}/api/recipes`)).json();
        assert.deepEqual(empty, { success: true, data: [] });

        const first = await postTo({ title: 'First', text: '2 eggs' });
        const second = await postTo({ title: 'Second', text: '1 cup flour\n1 tsp salt' });
        const list = await (await fetch(`${fresh.baseUrl}/api/recipes`)).json();

        assert.deepEqual(list.data, [
          { id: second.data.id, title: 'Second', createdAt: second.data.createdAt, updatedAt: null, ingredientCount: 2 },
          { id: first.data.id, title: 'First', createdAt: first.data.createdAt, updatedAt: null, ingredientCount: 1 },
        ]);
      } finally {
        await fresh.close();
      }
    });
  });

  describe('PUT /api/recipes/:id', () => {
    const put = async (id, body) => {
      const res = await fetch(`${server.baseUrl}/api/recipes/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      return { status: res.status, body: await res.json() };
    };
    const create = async () => (await post({ title: 'Pancakes', text: 'For the batter:\n2 cups flour\n1 cup milk\n2 eggs' })).body.data;

    test('replaces the ingredient lines and re-matches them', async () => {
      const recipe = await create();
      const response = await put(recipe.id, {
        ingredients: [
          { name: 'flour', quantity: 3, unit: 'cup' },
          { name: 'whole milk', quantity: 1, unit: 'cup' },
          { name: 'butter', quantity: 2, unit: 'tbsp', preparation: 'melted' },
        ],
      });

      assert.equal(response.status, 200);
      const { data } = response.body;
      assert.equal(data.id, recipe.id);
      assert.deepEqual(data.ingredients.map((line) => [line.name, line.quantity, line.matchStatus]), [
        ['flour', 3, 'matched'],
        ['whole milk', 1, 'matched'],
        ['butter', 2, 'matched'],
      ]);
      assert.deepEqual(data.summary, { ingredientCount: 3, matchedCount: 3, unmatchedCount: 0 });
    });

    test('keeps the id, creation time, title, original text, and skipped lines', async () => {
      const recipe = await create();
      const { data } = (await put(recipe.id, { ingredients: [{ name: 'eggs', quantity: 2 }] })).body;

      assert.equal(data.createdAt, recipe.createdAt);
      assert.equal(data.title, 'Pancakes');
      assert.equal(data.text, recipe.text);
      assert.equal(data.source, 'text');
      assert.deepEqual(data.skippedLines, recipe.skippedLines);
      assert.equal(recipe.updatedAt, null);
      assert.ok(!Number.isNaN(Date.parse(data.updatedAt)));
    });

    test('changes the title when one is given', async () => {
      const recipe = await create();
      const { data } = (await put(recipe.id, { title: ' Better Pancakes ', ingredients: [{ name: 'eggs' }] })).body;

      assert.equal(data.title, 'Better Pancakes');
    });

    test('a chosen ingredientId settles an unmatched line', async () => {
      const recipe = await create();
      assert.equal(recipe.ingredients.find((line) => line.name === 'milk').matchStatus, 'unmatched');

      const { data } = (await put(recipe.id, { ingredients: [{ name: 'milk', quantity: 1, unit: 'cup', ingredientId: 'ing-006' }] })).body;

      assert.equal(data.ingredients[0].matchStatus, 'matched');
      assert.equal(data.ingredients[0].matchMethod, 'selected');
      assert.equal(data.ingredients[0].ingredient.name, 'whole milk');
    });

    test('the change is what later reads and matches see', async () => {
      const recipe = await create();
      await put(recipe.id, { ingredients: [{ name: 'salt' }] });

      const fetched = await get(`/api/recipes/${recipe.id}`);
      assert.deepEqual(fetched.body.data.ingredients.map((line) => line.name), ['salt']);

      const list = await get('/api/recipes');
      const entry = list.body.data.find((item) => item.id === recipe.id);
      assert.equal(entry.ingredientCount, 1);
      assert.ok(entry.updatedAt);
    });

    test('an unknown recipe is a 404, and nothing is created', async () => {
      const response = await put('no-such-recipe', { ingredients: [{ name: 'salt' }] });

      assert.equal(response.status, 404);
      assert.equal(response.body.error.code, 'NOT_FOUND');
    });

    test('validates the lines like POST does, and leaves the recipe untouched on failure', async () => {
      const recipe = await create();

      assert.deepEqual(issuePaths(await put(recipe.id, {})), ['body.ingredients']);
      assert.deepEqual(issuePaths(await put(recipe.id, { ingredients: [] })), ['body.ingredients']);
      assert.deepEqual(issuePaths(await put(recipe.id, { ingredients: [{ name: '', unit: 'smidgen' }] })), [
        'body.ingredients[0].name',
        'body.ingredients[0].unit',
      ]);
      assert.deepEqual(issuePaths(await put(recipe.id, { ingredients: [{ name: 'milk', ingredientId: 'ing-999' }] })), [
        'body.ingredients[0].ingredientId',
      ]);
      assert.deepEqual(issuePaths(await put(recipe.id, { title: 5, ingredients: [{ name: 'salt' }] })), ['body.title']);

      const fetched = await get(`/api/recipes/${recipe.id}`);
      assert.deepEqual(fetched.body.data, recipe);
    });

    test('text is not accepted: an edit is always structured', async () => {
      const recipe = await create();
      assert.deepEqual(issuePaths(await put(recipe.id, { text: '2 eggs' })), ['body.ingredients']);
    });
  });

  describe('DELETE /api/recipes/:id', () => {
    const remove = async (id) => {
      const res = await fetch(`${server.baseUrl}/api/recipes/${id}`, { method: 'DELETE' });
      return { status: res.status, body: await res.json() };
    };

    test('deletes that recipe and no other', async () => {
      const doomed = (await post({ title: 'Doomed', text: '2 eggs' })).body.data;
      const kept = (await post({ title: 'Kept', text: '2 eggs' })).body.data;

      const response = await remove(doomed.id);

      assert.equal(response.status, 200);
      assert.deepEqual(response.body, { success: true, data: { id: doomed.id } });
      assert.equal((await get(`/api/recipes/${doomed.id}`)).status, 404);
      const ids = (await get('/api/recipes')).body.data.map((recipe) => recipe.id);
      assert.ok(!ids.includes(doomed.id));
      assert.ok(ids.includes(kept.id));
    });

    test('an unknown or already deleted recipe is a 404', async () => {
      const recipe = (await post({ text: '2 eggs' })).body.data;
      await remove(recipe.id);

      for (const id of [recipe.id, 'no-such-recipe']) {
        const response = await remove(id);
        assert.equal(response.status, 404);
        assert.equal(response.body.error.code, 'NOT_FOUND');
      }
    });
  });

  describe('GET /api/recipes/:id', () => {
    test('returns the recipe exactly as it was returned on creation', async () => {
      const created = await post({ text: ALFREDO });
      const fetched = await get(`/api/recipes/${created.body.data.id}`);

      assert.equal(fetched.status, 200);
      assert.deepEqual(fetched.body.data, created.body.data);
    });

    test('an unknown id is a 404 in the error envelope', async () => {
      const { status, body } = await get('/api/recipes/no-such-recipe');

      assert.equal(status, 404);
      assert.equal(body.success, false);
      assert.equal(body.error.code, 'NOT_FOUND');
    });
  });
});
