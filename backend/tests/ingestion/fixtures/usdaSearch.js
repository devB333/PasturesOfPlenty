// Test fixture: a USDA FoodData Central /foods/search response.
//
// The first four entries are real results captured from the live API on
// 2026-12-14, trimmed to the fields the adapter reads. The last entry is
// invented to exercise the non-US filter and is labeled as such.

export const usdaSearchResponse = {
  totalHits: 334,
  currentPage: 1,
  totalPages: 67,
  foods: [
    {
      fdcId: 1001,
      description: 'HEAVY WHIPPING CREAM',
      dataType: 'Branded',
      gtinUpc: '021130072057',
      brandOwner: 'Safeway, Inc.',
      brandName: 'LUCERNE',
      marketCountry: 'United States',
      foodCategory: 'Cream',
      packageWeight: '16 fl oz/1 PT/473 mL',
      servingSize: 15,
      servingSizeUnit: 'MLT',
    },
    {
      fdcId: 1002,
      description: 'ALL PURPOSE FLOUR',
      dataType: 'Branded',
      gtinUpc: '842798102302',
      brandOwner: 'Defense Commissary Agency',
      brandName: "FREEDOM'S CHOICE",
      marketCountry: 'United States',
      foodCategory: 'Flours & Corn Meal',
      packageWeight: '2 lbs/907.2 g',
      servingSize: 30,
      servingSizeUnit: 'g',
    },
    {
      // 13-digit barcode with a leading zero, and no brandName.
      fdcId: 1003,
      description: 'PARMESAN CHEESE',
      dataType: 'Branded',
      gtinUpc: '0078812364504',
      brandOwner: "Miller's Cheese Corp.",
      marketCountry: 'United States',
      foodCategory: 'Cheese',
      packageWeight: '8 oz',
      servingSize: 28,
      servingSizeUnit: 'GRM',
    },
    {
      // No package weight at all.
      fdcId: 1004,
      description: 'GARLIC',
      dataType: 'Branded',
      gtinUpc: '070969001462',
      brandOwner: 'Spice World, Inc.',
      brandName: 'SPICE WORLD',
      marketCountry: 'United States',
      foodCategory: 'Pre-Packaged Fruit & Vegetables',
      servingSize: 3,
      servingSizeUnit: 'g',
    },
    {
      // INVENTED entry: a product marketed outside the United States.
      fdcId: 1005,
      description: 'INVENTED IMPORT',
      dataType: 'Branded',
      gtinUpc: '5051379024765',
      brandOwner: 'Nobody Ltd.',
      marketCountry: 'New Zealand',
      foodCategory: 'Cheese',
      packageWeight: '250 g',
    },
  ],
};
