import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { toId, toKey } from '../src/repositories/mysql/db.js';
import { createRepositories } from '../src/repositories/index.js';
import { describeIngredient, REFERENCE_INGREDIENT_NAMES } from '../src/reference/ingredientReference.js';

// These need no database: they cover the parts of the MySQL layer that are
// plain logic. The tests that talk to a server are in tests/mysql/.

describe('database keys', () => {
  test('an id that is a whole positive number becomes its key', () => {
    assert.equal(toKey('1'), 1);
    assert.equal(toKey('2147483647'), 2147483647);
    assert.equal(toId(42), '42');
  });

  test('anything else is not a key, so it is never sent to the database', () => {
    for (const id of ['abc', '12abc', '0', '012', '-1', '1.5', ' 1', '1 ', '', '2147483648', '99999999999', '1e3']) {
      assert.equal(toKey(id), null, `id "${id}"`);
    }
    for (const id of [1, null, undefined, {}, ['1']]) assert.equal(toKey(id), null);
  });
});

describe('createRepositories', () => {
  test('serves mock data unless the configuration says mysql', () => {
    assert.equal(createRepositories().kind, 'mock');
    assert.equal(createRepositories({ dataSource: 'mock', database: null }).kind, 'mock');
  });
});

describe('ingredient reference table', () => {
  test('finds an entry whatever the capitalization or plural', () => {
    assert.deepEqual(describeIngredient('Whole Milk'), describeIngredient('whole milk'));
    assert.deepEqual(describeIngredient('Eggs').conversions, { gramsPerUnit: { each: 50 } });
    assert.equal(describeIngredient('ALL-PURPOSE FLOUR').category, 'baking');
  });

  test('an unknown name gets an empty entry', () => {
    assert.deepEqual(describeIngredient('saffron'), { aliases: [], category: null, conversions: {} });
  });

  test('returns a copy, so a caller cannot change the table', () => {
    describeIngredient('garlic').aliases.push('changed');
    describeIngredient('garlic').conversions.gramsPerUnit.clove = 999;
    assert.ok(!describeIngredient('garlic').aliases.includes('changed'));
    assert.equal(describeIngredient('garlic').conversions.gramsPerUnit.clove, 5);
  });

  test('no name or alias is claimed by two entries', () => {
    const owners = new Map();
    for (const name of REFERENCE_INGREDIENT_NAMES) {
      for (const key of [name, ...describeIngredient(name).aliases]) {
        assert.ok(!owners.has(key), `"${key}" is listed for both ${owners.get(key)} and ${name}`);
        owners.set(key, name);
      }
    }
  });
});
