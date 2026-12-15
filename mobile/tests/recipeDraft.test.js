import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import {
  applyEdit,
  chooseIngredient,
  emptyDraftLine,
  summarize,
  toDraftLines,
  toRequestLines,
} from '../utils/recipeDraft.js';

// Ingredient lines as GET /api/recipes/:id returns them.
const fromApi = [
  {
    raw: '2 cups flour',
    quantity: 2,
    quantityMax: null,
    unit: 'cup',
    name: 'flour',
    preparation: 'sifted',
    optional: false,
    matchStatus: 'matched',
    matchMethod: 'exact',
    ingredient: { id: 'ing-005', name: 'all-purpose flour', category: 'baking' },
    suggestions: [],
    products: [{ id: 'p1' }, { id: 'p2' }],
  },
  {
    raw: '1 cup milk',
    quantity: 1,
    quantityMax: null,
    unit: 'cup',
    name: 'milk',
    preparation: null,
    optional: false,
    matchStatus: 'unmatched',
    matchMethod: null,
    ingredient: null,
    suggestions: [{ id: 'ing-006', name: 'whole milk' }],
    products: [],
  },
  {
    raw: null,
    quantity: 2,
    quantityMax: null,
    unit: null,
    name: 'eggs',
    preparation: null,
    optional: true,
    matchStatus: 'matched',
    matchMethod: 'selected',
    ingredient: { id: 'ing-014', name: 'egg', category: 'dairy' },
    suggestions: [],
    products: [{ id: 'p3' }],
  },
];

describe('toDraftLines', () => {
  const [flour, milk, eggs] = toDraftLines(fromApi);

  test('copies the editable fields', () => {
    assert.equal(flour.name, 'flour');
    assert.equal(flour.quantity, 2);
    assert.equal(flour.unit, 'cup');
    assert.equal(flour.preparation, 'sifted');
    assert.equal(eggs.optional, true);
  });

  test('records what the server matched', () => {
    assert.deepEqual(flour.match, {
      status: 'matched',
      ingredient: { id: 'ing-005', name: 'all-purpose flour', category: 'baking' },
      suggestions: [],
      productCount: 2,
    });
    assert.equal(milk.match.status, 'unmatched');
    assert.deepEqual(milk.match.suggestions, [{ id: 'ing-006', name: 'whole milk' }]);
  });

  test('keeps the ingredient id only where the user chose it', () => {
    assert.equal(flour.ingredientId, null); // matched by name; let the server do that again
    assert.equal(milk.ingredientId, null);
    assert.equal(eggs.ingredientId, 'ing-014');
  });

  test('gives every line a different key', () => {
    const keys = [flour, milk, eggs, emptyDraftLine()].map((line) => line.key);
    assert.equal(new Set(keys).size, 4);
  });
});

describe('editing', () => {
  const [flour, milk] = toDraftLines(fromApi);
  const fields = (line, changes) => ({
    quantity: line.quantity,
    quantityMax: line.quantityMax,
    unit: line.unit,
    name: line.name,
    preparation: line.preparation,
    optional: line.optional,
    ...changes,
  });

  test('changing the amount keeps the match', () => {
    const edited = applyEdit(flour, fields(flour, { quantity: 3, unit: 'g' }));

    assert.equal(edited.quantity, 3);
    assert.equal(edited.unit, 'g');
    assert.equal(edited.match.status, 'matched');
    assert.equal(edited.key, flour.key);
  });

  test('changing only the capitalization or spacing of the name keeps the match', () => {
    assert.equal(applyEdit(flour, fields(flour, { name: '  Flour ' })).match.status, 'matched');
  });

  test('changing the name drops the match, the choice, and the original text', () => {
    const chosen = chooseIngredient(milk, { id: 'ing-006', name: 'whole milk' });
    const edited = applyEdit(chosen, fields(chosen, { name: 'oat milk' }));

    assert.equal(edited.name, 'oat milk');
    assert.equal(edited.ingredientId, null);
    assert.equal(edited.raw, null);
    assert.deepEqual(edited.match, { status: 'pending', ingredient: null, suggestions: [], productCount: 0 });
  });

  test('names and notes are trimmed; empty notes become null', () => {
    const edited = applyEdit(flour, fields(flour, { name: ' bread flour ', preparation: '   ' }));

    assert.equal(edited.name, 'bread flour');
    assert.equal(edited.preparation, null);
  });

  test('does not change the line it was given', () => {
    const before = structuredClone(flour);
    applyEdit(flour, fields(flour, { name: 'sugar', quantity: 9 }));
    chooseIngredient(flour, { id: 'x', name: 'x' });

    assert.deepEqual(flour, before);
  });

  test('choosing a suggestion records the ingredient and keeps the suggestions', () => {
    const chosen = chooseIngredient(milk, { id: 'ing-006', name: 'whole milk' });

    assert.equal(chosen.ingredientId, 'ing-006');
    assert.equal(chosen.match.status, 'chosen');
    assert.deepEqual(chosen.match.ingredient, { id: 'ing-006', name: 'whole milk' });
    assert.deepEqual(chosen.match.suggestions, milk.match.suggestions);
  });

  test('a new line is empty and waits for the server', () => {
    const line = emptyDraftLine();

    assert.equal(line.name, '');
    assert.equal(line.quantity, null);
    assert.equal(line.match.status, 'pending');
  });
});

describe('toRequestLines', () => {
  test('sends only the fields the API accepts', () => {
    const [flour] = toRequestLines(toDraftLines(fromApi));

    assert.deepEqual(flour, {
      raw: '2 cups flour',
      quantity: 2,
      quantityMax: null,
      unit: 'cup',
      name: 'flour',
      preparation: 'sifted',
      optional: false,
      ingredientId: null,
    });
  });

  test('includes a chosen ingredient', () => {
    const [, milk] = toDraftLines(fromApi);
    const [sent] = toRequestLines([chooseIngredient(milk, { id: 'ing-006', name: 'whole milk' })]);

    assert.equal(sent.ingredientId, 'ing-006');
  });
});

describe('summarize', () => {
  test('counts lines by what is known about them', () => {
    const [flour, milk, eggs] = toDraftLines(fromApi);

    assert.deepEqual(summarize([flour, milk, eggs]), { total: 3, matched: 2, needAttention: 1, pending: 0 });
    assert.deepEqual(summarize([flour, chooseIngredient(milk, { id: 'ing-006', name: 'whole milk' }), emptyDraftLine()]), {
      total: 3,
      matched: 2,
      needAttention: 0,
      pending: 1,
    });
    assert.deepEqual(summarize([]), { total: 0, matched: 0, needAttention: 0, pending: 0 });
  });
});
