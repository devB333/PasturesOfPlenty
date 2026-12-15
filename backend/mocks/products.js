// ============================================================================
// MOCK DATA - fictional purchasable products for development and testing only.
//
// Brands are invented and the UPCs are placeholders, not real GTINs.
//
// The set deliberately includes:
//   - several brands and package sizes for the same ingredient,
//   - mixed units (g / kg, ml / l) to exercise unit normalization,
//   - "keyword traps" (garlic powder, 2% milk) that share words with an
//     ingredient but are not valid substitutes for it.
//
// `ingredientId` is the product-to-ingredient link: the one ingredient this
// product satisfies. Every product has exactly one. It is the only thing that
// makes a product a match for a recipe line - names are never compared. So
// "Garlic Powder" is not offered for garlic because it links to the
// garlic powder ingredient, not because of how it is spelled.
//
// Which products count as the same ingredient is a data decision. Here jarred
// minced garlic is linked to garlic (an acceptable stand-in for cloves);
// linking it elsewhere would need no code change.
// ============================================================================

export const mockProducts = [
  // --- chicken breast ---
  {
    id: 'prod-001',
    ingredientId: 'ing-001',
    upc: '000000000001',
    name: 'Boneless Skinless Chicken Breast',
    brand: 'Mock Farms',
    description: 'Fresh boneless, skinless chicken breast.',
    category: 'meat',
    packageQuantity: 450,
    packageUnit: 'g',
  },
  {
    id: 'prod-002',
    ingredientId: 'ing-001',
    upc: '000000000002',
    name: 'Boneless Skinless Chicken Breast Family Pack',
    brand: 'Sample Poultry Co.',
    description: 'Family-size pack of boneless, skinless chicken breast.',
    category: 'meat',
    packageQuantity: 1,
    packageUnit: 'kg',
  },

  // --- fettuccine ---
  {
    id: 'prod-003',
    ingredientId: 'ing-002',
    upc: '000000000003',
    name: 'Fettuccine',
    brand: 'Pasta Placeholder',
    description: 'Dried durum wheat fettuccine.',
    category: 'pasta',
    packageQuantity: 454,
    packageUnit: 'g',
  },
  {
    id: 'prod-004',
    ingredientId: 'ing-002',
    upc: '000000000004',
    name: 'Bronze-Cut Fettuccine',
    brand: 'Demo Italia',
    description: 'Bronze-die extruded dried fettuccine.',
    category: 'pasta',
    packageQuantity: 500,
    packageUnit: 'g',
  },

  // --- heavy cream ---
  {
    id: 'prod-005',
    ingredientId: 'ing-003',
    upc: '000000000005',
    name: 'Heavy Whipping Cream',
    brand: 'Mock Dairy',
    description: 'Heavy whipping cream, 36% milkfat.',
    category: 'dairy',
    packageQuantity: 237,
    packageUnit: 'ml',
  },
  {
    id: 'prod-006',
    ingredientId: 'ing-003',
    upc: '000000000006',
    name: 'Heavy Whipping Cream',
    brand: 'Sample Creamery',
    description: 'Heavy whipping cream, 36% milkfat.',
    category: 'dairy',
    packageQuantity: 473,
    packageUnit: 'ml',
  },

  // --- garlic (and keyword traps) ---
  {
    id: 'prod-007',
    ingredientId: 'ing-004',
    upc: '000000000007',
    name: 'Garlic Bulb',
    brand: 'Mock Produce',
    description: 'One whole bulb of fresh garlic.',
    category: 'produce',
    packageQuantity: 1,
    packageUnit: 'bulb',
  },
  {
    id: 'prod-008',
    ingredientId: 'ing-004',
    upc: '000000000008',
    name: 'Minced Garlic in Water',
    brand: 'Demo Pantry',
    description: 'Jarred minced garlic.',
    category: 'condiments',
    packageQuantity: 128,
    packageUnit: 'g',
  },
  {
    id: 'prod-009',
    ingredientId: 'ing-010',
    upc: '000000000009',
    name: 'Garlic Powder',
    brand: 'Demo Pantry',
    description: 'Ground dehydrated garlic.',
    category: 'spices',
    packageQuantity: 85,
    packageUnit: 'g',
  },

  // --- all-purpose flour ---
  {
    id: 'prod-010',
    ingredientId: 'ing-005',
    upc: '000000000010',
    name: 'All-Purpose Flour',
    brand: 'Mock Mills',
    description: 'Unbleached all-purpose wheat flour.',
    category: 'baking',
    packageQuantity: 500,
    packageUnit: 'g',
  },
  {
    id: 'prod-011',
    ingredientId: 'ing-005',
    upc: '000000000011',
    name: 'All-Purpose Flour',
    brand: 'Sample Baking Co.',
    description: 'Unbleached all-purpose wheat flour.',
    category: 'baking',
    packageQuantity: 2.27,
    packageUnit: 'kg',
  },

  // --- milk (and keyword trap) ---
  {
    id: 'prod-012',
    ingredientId: 'ing-006',
    upc: '000000000012',
    name: 'Whole Milk',
    brand: 'Mock Dairy',
    description: 'Vitamin D whole milk.',
    category: 'dairy',
    packageQuantity: 946,
    packageUnit: 'ml',
  },
  {
    id: 'prod-013',
    ingredientId: 'ing-006',
    upc: '000000000013',
    name: 'Whole Milk',
    brand: 'Sample Creamery',
    description: 'Vitamin D whole milk.',
    category: 'dairy',
    packageQuantity: 3.78,
    packageUnit: 'l',
  },
  {
    id: 'prod-014',
    ingredientId: 'ing-011',
    upc: '000000000014',
    name: '2% Reduced Fat Milk',
    brand: 'Mock Dairy',
    description: 'Reduced fat milk, 2% milkfat.',
    category: 'dairy',
    packageQuantity: 946,
    packageUnit: 'ml',
  },

  // --- other pantry items ---
  {
    id: 'prod-015',
    ingredientId: 'ing-007',
    upc: '000000000015',
    name: 'Grated Parmesan Cheese',
    brand: 'Demo Italia',
    description: 'Grated aged parmesan.',
    category: 'dairy',
    packageQuantity: 227,
    packageUnit: 'g',
  },
  {
    id: 'prod-016',
    ingredientId: 'ing-008',
    upc: '000000000016',
    name: 'Unsalted Butter',
    brand: 'Mock Dairy',
    description: 'Unsalted sweet cream butter, four sticks.',
    category: 'dairy',
    packageQuantity: 454,
    packageUnit: 'g',
  },
  {
    id: 'prod-017',
    ingredientId: 'ing-009',
    upc: '000000000017',
    name: 'Extra Virgin Olive Oil',
    brand: 'Demo Italia',
    description: 'Cold-pressed extra virgin olive oil.',
    category: 'oils',
    packageQuantity: 500,
    packageUnit: 'ml',
  },

  // --- seasonings and eggs (not stocked by any mock store yet) ---
  {
    id: 'prod-018',
    ingredientId: 'ing-012',
    upc: '000000000018',
    name: 'Iodized Table Salt',
    brand: 'Demo Pantry',
    description: 'Fine iodized table salt.',
    category: 'spices',
    packageQuantity: 737,
    packageUnit: 'g',
  },
  {
    id: 'prod-019',
    ingredientId: 'ing-013',
    upc: '000000000019',
    name: 'Ground Black Pepper',
    brand: 'Demo Pantry',
    description: 'Ground black pepper.',
    category: 'spices',
    packageQuantity: 85,
    packageUnit: 'g',
  },
  {
    id: 'prod-020',
    ingredientId: 'ing-014',
    upc: '000000000020',
    name: 'Large Eggs, One Dozen',
    brand: 'Mock Farms',
    description: 'One dozen large grade A eggs.',
    category: 'dairy',
    packageQuantity: 12,
    packageUnit: 'each',
  },
];
