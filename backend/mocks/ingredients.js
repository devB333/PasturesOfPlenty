// ============================================================================
// MOCK DATA - generic recipe ingredients for development and testing only.
//
// An ingredient is what a recipe asks for ("whole milk"). It is NOT something
// you can buy: purchasable items live in products.js, and each product points
// at the one ingredient it satisfies.
//
// Only the ids and the choice of names are mock. Each ingredient's aliases,
// category, and unit conversions come from the reference table in
// src/reference/ingredientReference.js, which the MySQL repositories use too.
// ============================================================================

import { describeIngredient } from '../src/reference/ingredientReference.js';

const NAMES = [
  ['ing-001', 'chicken breast'],
  ['ing-002', 'fettuccine'],
  ['ing-003', 'heavy cream'],
  ['ing-004', 'garlic'],
  ['ing-005', 'all-purpose flour'],
  ['ing-006', 'whole milk'],
  ['ing-007', 'parmesan'],
  ['ing-008', 'butter'],
  ['ing-009', 'olive oil'],
  // The two "keyword trap" products need ingredients of their own to link to.
  ['ing-010', 'garlic powder'],
  ['ing-011', 'reduced-fat milk'],
  ['ing-012', 'salt'],
  ['ing-013', 'black pepper'],
  ['ing-014', 'egg'],
];

export const mockIngredients = NAMES.map(([id, name]) => ({ id, name, ...describeIngredient(name) }));
