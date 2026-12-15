import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { describeError } from '../utils/errors.js';

describe('describeError', () => {
  test('explains connection problems in plain words', () => {
    assert.match(describeError({ code: 'NETWORK_ERROR', message: 'Could not reach http://x' }).message, /could not reach the server/);
    assert.match(describeError({ code: 'TIMEOUT', message: 'x' }).message, /too long/);
  });

  test('explains the application errors it knows', () => {
    assert.match(describeError({ code: 'NO_INGREDIENTS_FOUND' }).message, /one ingredient on each line/);
    assert.match(describeError({ code: 'NO_MATCHABLE_INGREDIENTS' }).message, /nothing to search for/);
    assert.match(describeError({ code: 'NOT_FOUND' }).message, /could not be found/);
    assert.match(describeError({ code: 'ZIP_NOT_FOUND', message: 'ZIP code 00000 was not found.' }).message, /ZIP code was not found/);
    assert.match(describeError({ code: 'DATABASE_UNAVAILABLE' }).message, /could not reach its database/);
  });

  test('lists validation issues, naming the ingredient and field', () => {
    const error = {
      code: 'VALIDATION_ERROR',
      details: {
        issues: [
          { path: 'body.ingredients[2].unit', message: '"smidgen" is not a known unit.' },
          { path: 'body.ingredients[0].name', message: 'Is required.' },
          { path: 'body.ingredients[1]', message: 'Must be an object.' },
          { path: 'body.text', message: 'Must not be empty.' },
          { path: 'body.somethingElse', message: 'Is odd.' },
        ],
      },
    };

    assert.deepEqual(describeError(error), {
      message: 'Some of what was entered is not valid.',
      details: [
        'Ingredient 3, unit: "smidgen" is not a known unit.',
        'Ingredient 1, name: Is required.',
        'Ingredient 2: Must be an object.',
        'Recipe text: Must not be empty.',
        'Is odd.',
      ],
    });
  });

  test('a validation error without issues still has a message', () => {
    assert.deepEqual(describeError({ code: 'VALIDATION_ERROR' }), {
      message: 'Some of what was entered is not valid.',
      details: [],
    });
  });

  test('falls back to the error message, then to a generic one', () => {
    assert.equal(describeError({ code: 'INTERNAL_ERROR', message: 'An unexpected error occurred.' }).message, 'An unexpected error occurred.');
    assert.equal(describeError(new Error('boom')).message, 'boom');
    assert.equal(describeError(null).message, 'Something went wrong. Try again.');
    assert.deepEqual(describeError(undefined).details, []);
  });
});
