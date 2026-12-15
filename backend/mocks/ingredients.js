// ============================================================================
// MOCK DATA - generic recipe ingredients for development and testing only.
//
// An ingredient is what a recipe asks for ("whole milk"). It is NOT something
// you can buy: purchasable items live in products.js, and each product points
// at the one ingredient it satisfies.
//
// `aliases` are the other names a recipe may use for the same thing. Recipe
// text is matched against `name` and `aliases` only, as whole names. "milk"
// is deliberately not an alias of whole milk: a recipe that says "milk" has
// not said which, and the application does not guess.
//
// `conversions` holds what is needed to compare a recipe's units with a
// package's units when they measure different things:
//
//   gramsPerMl    density, for volume <-> weight   (1 cup flour ~ 140 g)
//   gramsPerUnit  weight of one piece, by unit     (1 clove garlic ~ 5 g);
//                 `each` is one whole item          (1 chicken breast ~ 225 g)
//
// The figures are APPROXIMATE kitchen values, good enough to decide between
// one package and two. They are not nutritional or scientific data. Where a
// figure varies in practice (a scooped cup of flour weighs more than a
// spooned one) the heavier value is used, so the shopper is not left short.
// ============================================================================

export const mockIngredients = [
  {
    id: 'ing-001',
    name: 'chicken breast',
    aliases: ['boneless skinless chicken breast', 'skinless chicken breast', 'chicken breast fillet'],
    category: 'meat',
    conversions: { gramsPerUnit: { each: 225 } },
  },
  {
    id: 'ing-002',
    name: 'fettuccine',
    aliases: ['fettuccini', 'fettucine', 'fettuccine pasta'],
    category: 'pasta',
    conversions: {},
  },
  {
    id: 'ing-003',
    name: 'heavy cream',
    aliases: ['heavy whipping cream', 'double cream', 'whipping cream'],
    category: 'dairy',
    conversions: { gramsPerMl: 1.01 },
  },
  {
    id: 'ing-004',
    name: 'garlic',
    aliases: ['garlic clove', 'fresh garlic'],
    category: 'produce',
    conversions: { gramsPerMl: 0.6, gramsPerUnit: { clove: 5, bulb: 50 } },
  },
  {
    id: 'ing-005',
    name: 'all-purpose flour',
    aliases: ['flour', 'plain flour', 'ap flour', 'white flour'],
    category: 'baking',
    conversions: { gramsPerMl: 0.59 },
  },
  {
    id: 'ing-006',
    name: 'whole milk',
    aliases: ['full-fat milk', 'full cream milk'],
    category: 'dairy',
    conversions: { gramsPerMl: 1.03 },
  },
  {
    id: 'ing-007',
    name: 'parmesan',
    aliases: ['parmesan cheese', 'parmigiano reggiano', 'parmigiano'],
    category: 'dairy',
    conversions: { gramsPerMl: 0.42 },
  },
  {
    id: 'ing-008',
    name: 'butter',
    aliases: ['unsalted butter', 'sweet cream butter'],
    category: 'dairy',
    conversions: { gramsPerMl: 0.96, gramsPerUnit: { stick: 113 } },
  },
  {
    id: 'ing-009',
    name: 'olive oil',
    aliases: ['extra virgin olive oil', 'extra-virgin olive oil', 'evoo'],
    category: 'oils',
    conversions: { gramsPerMl: 0.91 },
  },

  // The two "keyword trap" products need ingredients of their own to link to.
  {
    id: 'ing-010',
    name: 'garlic powder',
    aliases: ['powdered garlic', 'granulated garlic'],
    category: 'spices',
    conversions: { gramsPerMl: 0.65 },
  },
  {
    id: 'ing-011',
    name: 'reduced-fat milk',
    aliases: ['2% milk', '2% reduced fat milk', 'reduced fat 2% milk'],
    category: 'dairy',
    conversions: { gramsPerMl: 1.03 },
  },

  {
    id: 'ing-012',
    name: 'salt',
    aliases: ['table salt', 'kosher salt', 'sea salt', 'fine salt'],
    category: 'spices',
    conversions: { gramsPerMl: 1.2 },
  },
  {
    id: 'ing-013',
    name: 'black pepper',
    aliases: ['pepper', 'ground black pepper', 'ground pepper'],
    category: 'spices',
    conversions: { gramsPerMl: 0.47 },
  },
  {
    id: 'ing-014',
    name: 'egg',
    aliases: ['chicken egg', 'whole egg'],
    category: 'dairy',
    conversions: { gramsPerUnit: { each: 50 } },
  },
];
