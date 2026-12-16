-- Seed data for grocery_db. Run schema.sql first, on an empty database.
--
-- This is MOCK DATA: the retailers, stores, brands, barcodes, prices, and stock are
-- invented. The stores are placed around Columbus, Ohio (ZIP 43215).
--
-- Recipes and RecipeIngredients are left empty: the application fills them.
--
-- Inventory.last_checked is set relative to the moment this file is run, so the
-- prices show the same mix of ages whenever the database is set up.

SET NAMES utf8mb4;

START TRANSACTION;

-- Ingredients: 14 rows
INSERT INTO `Ingredients` (`ingredient_id`, `name`, `description`) VALUES
  (1, 'chicken breast', NULL),
  (2, 'fettuccine', NULL),
  (3, 'heavy cream', NULL),
  (4, 'garlic', NULL),
  (5, 'all-purpose flour', NULL),
  (6, 'whole milk', NULL),
  (7, 'parmesan', NULL),
  (8, 'butter', NULL),
  (9, 'olive oil', NULL),
  (10, 'garlic powder', NULL),
  (11, 'reduced-fat milk', NULL),
  (12, 'salt', NULL),
  (13, 'black pepper', NULL),
  (14, 'egg', NULL);

-- Products: 20 rows
INSERT INTO `Products` (`product_id`, `gtin`, `name`, `brand`, `description`, `package_quantity`, `package_unit`, `image_url`) VALUES
  (1, '000000000001', 'Boneless Skinless Chicken Breast', 'Mock Farms', 'Fresh boneless, skinless chicken breast.', 450, 'g', NULL),
  (2, '000000000002', 'Boneless Skinless Chicken Breast Family Pack', 'Sample Poultry Co.', 'Family-size pack of boneless, skinless chicken breast.', 1, 'kg', NULL),
  (3, '000000000003', 'Fettuccine', 'Pasta Placeholder', 'Dried durum wheat fettuccine.', 454, 'g', NULL),
  (4, '000000000004', 'Bronze-Cut Fettuccine', 'Demo Italia', 'Bronze-die extruded dried fettuccine.', 500, 'g', NULL),
  (5, '000000000005', 'Heavy Whipping Cream', 'Mock Dairy', 'Heavy whipping cream, 36% milkfat.', 237, 'ml', NULL),
  (6, '000000000006', 'Heavy Whipping Cream', 'Sample Creamery', 'Heavy whipping cream, 36% milkfat.', 473, 'ml', NULL),
  (7, '000000000007', 'Garlic Bulb', 'Mock Produce', 'One whole bulb of fresh garlic.', 1, 'bulb', NULL),
  (8, '000000000008', 'Minced Garlic in Water', 'Demo Pantry', 'Jarred minced garlic.', 128, 'g', NULL),
  (9, '000000000009', 'Garlic Powder', 'Demo Pantry', 'Ground dehydrated garlic.', 85, 'g', NULL),
  (10, '000000000010', 'All-Purpose Flour', 'Mock Mills', 'Unbleached all-purpose wheat flour.', 500, 'g', NULL),
  (11, '000000000011', 'All-Purpose Flour', 'Sample Baking Co.', 'Unbleached all-purpose wheat flour.', 2.27, 'kg', NULL),
  (12, '000000000012', 'Whole Milk', 'Mock Dairy', 'Vitamin D whole milk.', 946, 'ml', NULL),
  (13, '000000000013', 'Whole Milk', 'Sample Creamery', 'Vitamin D whole milk.', 3.78, 'l', NULL),
  (14, '000000000014', '2% Reduced Fat Milk', 'Mock Dairy', 'Reduced fat milk, 2% milkfat.', 946, 'ml', NULL),
  (15, '000000000015', 'Grated Parmesan Cheese', 'Demo Italia', 'Grated aged parmesan.', 227, 'g', NULL),
  (16, '000000000016', 'Unsalted Butter', 'Mock Dairy', 'Unsalted sweet cream butter, four sticks.', 454, 'g', NULL),
  (17, '000000000017', 'Extra Virgin Olive Oil', 'Demo Italia', 'Cold-pressed extra virgin olive oil.', 500, 'ml', NULL),
  (18, '000000000018', 'Iodized Table Salt', 'Demo Pantry', 'Fine iodized table salt.', 737, 'g', NULL),
  (19, '000000000019', 'Ground Black Pepper', 'Demo Pantry', 'Ground black pepper.', 85, 'g', NULL),
  (20, '000000000020', 'Large Eggs, One Dozen', 'Mock Farms', 'One dozen large grade A eggs.', 12, 'each', NULL);

-- ProductIngredients: 20 rows
INSERT INTO `ProductIngredients` (`product_id`, `ingredient_id`) VALUES
  (1, 1),
  (2, 1),
  (3, 2),
  (4, 2),
  (5, 3),
  (6, 3),
  (7, 4),
  (8, 4),
  (9, 10),
  (10, 5),
  (11, 5),
  (12, 6),
  (13, 6),
  (14, 11),
  (15, 7),
  (16, 8),
  (17, 9),
  (18, 12),
  (19, 13),
  (20, 14);

-- Retailers: 4 rows
INSERT INTO `Retailers` (`retialer_id`, `name`, `website`) VALUES
  (1, 'Mock Mart', NULL),
  (2, 'Sample Foods', NULL),
  (3, 'Demo Grocer', NULL),
  (4, 'Placeholder Pantry', NULL);

-- Stores: 5 rows
INSERT INTO `Stores` (`store_id`, `retailer_id`, `adress`, `city`, `state`, `postal_code`, `latitude`, `longitude`) VALUES
  (1, 1, '100 Example Ave', 'Mockville', 'OH', NULL, 39.965, -83.001),
  (2, 2, '2200 Placeholder Rd', 'Mockville', 'OH', NULL, 40.015, -83.012),
  (3, 3, '45 Fixture Blvd', 'Mockville', 'OH', NULL, 39.955, -82.93),
  (4, 4, '780 Sample St', 'Mockville', 'OH', NULL, 39.89, -82.995),
  (5, 1, '9000 Distant Pkwy', 'Farfield', 'OH', NULL, 40.25, -83.15);

-- Inventory: 75 rows
INSERT INTO `Inventory` (`product_id`, `price`, `availability`, `stock_quantity`, `last_checked`, `source`, `store_id`) VALUES
  (1, 6.49, 'in_stock', 14, UTC_TIMESTAMP() - INTERVAL 0 MINUTE, 'mock', 1),
  (2, 12.99, 'in_stock', 6, UTC_TIMESTAMP() - INTERVAL 0 MINUTE, 'mock', 1),
  (3, 2.29, 'in_stock', NULL, UTC_TIMESTAMP() - INTERVAL 0 MINUTE, 'mock', 1),
  (4, 3.49, 'in_stock', NULL, UTC_TIMESTAMP() - INTERVAL 0 MINUTE, 'mock', 1),
  (5, 3.29, 'in_stock', 20, UTC_TIMESTAMP() - INTERVAL 0 MINUTE, 'mock', 1),
  (6, 5.49, 'in_stock', NULL, UTC_TIMESTAMP() - INTERVAL 0 MINUTE, 'mock', 1),
  (7, 0.89, 'in_stock', NULL, UTC_TIMESTAMP() - INTERVAL 0 MINUTE, 'mock', 1),
  (8, 3.99, 'in_stock', NULL, UTC_TIMESTAMP() - INTERVAL 0 MINUTE, 'mock', 1),
  (9, 2.99, 'in_stock', NULL, UTC_TIMESTAMP() - INTERVAL 0 MINUTE, 'mock', 1),
  (10, 1.99, 'in_stock', NULL, UTC_TIMESTAMP() - INTERVAL 0 MINUTE, 'mock', 1),
  (11, 5.99, 'in_stock', NULL, UTC_TIMESTAMP() - INTERVAL 0 MINUTE, 'mock', 1),
  (12, 2.49, 'in_stock', NULL, UTC_TIMESTAMP() - INTERVAL 0 MINUTE, 'mock', 1),
  (13, 4.99, 'in_stock', NULL, UTC_TIMESTAMP() - INTERVAL 0 MINUTE, 'mock', 1),
  (14, 2.49, 'in_stock', NULL, UTC_TIMESTAMP() - INTERVAL 0 MINUTE, 'mock', 1),
  (15, 4.99, 'in_stock', NULL, UTC_TIMESTAMP() - INTERVAL 0 MINUTE, 'mock', 1),
  (16, 5.29, 'in_stock', NULL, UTC_TIMESTAMP() - INTERVAL 0 MINUTE, 'mock', 1),
  (17, 8.99, 'in_stock', NULL, UTC_TIMESTAMP() - INTERVAL 0 MINUTE, 'mock', 1),
  (18, 1.49, 'in_stock', NULL, UTC_TIMESTAMP() - INTERVAL 0 MINUTE, 'mock', 1),
  (19, 4.49, 'in_stock', NULL, UTC_TIMESTAMP() - INTERVAL 0 MINUTE, 'mock', 1),
  (20, 3.99, 'in_stock', 24, UTC_TIMESTAMP() - INTERVAL 0 MINUTE, 'mock', 1),
  (1, 5.79, 'in_stock', NULL, UTC_TIMESTAMP() - INTERVAL 180 MINUTE, 'mock', 2),
  (2, 11.49, 'in_stock', NULL, UTC_TIMESTAMP() - INTERVAL 180 MINUTE, 'mock', 2),
  (3, 1.89, 'in_stock', NULL, UTC_TIMESTAMP() - INTERVAL 180 MINUTE, 'mock', 2),
  (4, 2.99, 'in_stock', NULL, UTC_TIMESTAMP() - INTERVAL 180 MINUTE, 'mock', 2),
  (7, 0.79, 'out_of_stock', 0, UTC_TIMESTAMP() - INTERVAL 180 MINUTE, 'mock', 2),
  (8, 3.49, 'in_stock', NULL, UTC_TIMESTAMP() - INTERVAL 180 MINUTE, 'mock', 2),
  (9, 2.49, 'in_stock', NULL, UTC_TIMESTAMP() - INTERVAL 180 MINUTE, 'mock', 2),
  (10, 1.69, 'in_stock', NULL, UTC_TIMESTAMP() - INTERVAL 180 MINUTE, 'mock', 2),
  (11, 4.99, 'in_stock', NULL, UTC_TIMESTAMP() - INTERVAL 180 MINUTE, 'mock', 2),
  (12, 2.19, 'in_stock', NULL, UTC_TIMESTAMP() - INTERVAL 180 MINUTE, 'mock', 2),
  (13, 4.49, 'in_stock', NULL, UTC_TIMESTAMP() - INTERVAL 180 MINUTE, 'mock', 2),
  (14, 2.19, 'in_stock', NULL, UTC_TIMESTAMP() - INTERVAL 180 MINUTE, 'mock', 2),
  (15, 4.49, 'in_stock', NULL, UTC_TIMESTAMP() - INTERVAL 180 MINUTE, 'mock', 2),
  (16, 4.79, 'in_stock', NULL, UTC_TIMESTAMP() - INTERVAL 180 MINUTE, 'mock', 2),
  (17, 7.99, 'in_stock', NULL, UTC_TIMESTAMP() - INTERVAL 180 MINUTE, 'mock', 2),
  (18, 1.19, 'in_stock', NULL, UTC_TIMESTAMP() - INTERVAL 180 MINUTE, 'mock', 2),
  (19, 3.99, 'in_stock', NULL, UTC_TIMESTAMP() - INTERVAL 180 MINUTE, 'mock', 2),
  (20, 3.49, 'in_stock', NULL, UTC_TIMESTAMP() - INTERVAL 180 MINUTE, 'mock', 2),
  (1, 5.99, 'in_stock', NULL, UTC_TIMESTAMP() - INTERVAL 5640 MINUTE, 'mock', 3),
  (3, 1.99, 'in_stock', NULL, UTC_TIMESTAMP() - INTERVAL 5640 MINUTE, 'mock', 3),
  (5, 2.99, 'in_stock', NULL, UTC_TIMESTAMP() - INTERVAL 5640 MINUTE, 'mock', 3),
  (6, 4.99, 'in_stock', NULL, UTC_TIMESTAMP() - INTERVAL 5640 MINUTE, 'mock', 3),
  (7, 0.69, 'in_stock', NULL, UTC_TIMESTAMP() - INTERVAL 5640 MINUTE, 'mock', 3),
  (10, 1.79, 'in_stock', NULL, UTC_TIMESTAMP() - INTERVAL 5640 MINUTE, 'mock', 3),
  (12, 2.29, 'in_stock', NULL, UTC_TIMESTAMP() - INTERVAL 5640 MINUTE, 'mock', 3),
  (15, 4.69, 'in_stock', NULL, UTC_TIMESTAMP() - INTERVAL 5640 MINUTE, 'mock', 3),
  (16, 4.99, 'in_stock', NULL, UTC_TIMESTAMP() - INTERVAL 5640 MINUTE, 'mock', 3),
  (17, 8.49, 'in_stock', NULL, UTC_TIMESTAMP() - INTERVAL 5640 MINUTE, 'mock', 3),
  (18, 1.29, 'in_stock', NULL, UTC_TIMESTAMP() - INTERVAL 5640 MINUTE, 'mock', 3),
  (19, 4.19, 'in_stock', NULL, UTC_TIMESTAMP() - INTERVAL 5640 MINUTE, 'mock', 3),
  (3, 2.09, 'in_stock', NULL, UTC_TIMESTAMP() - INTERVAL 360 MINUTE, 'mock', 4),
  (4, 3.19, 'in_stock', NULL, UTC_TIMESTAMP() - INTERVAL 360 MINUTE, 'mock', 4),
  (8, 3.79, 'in_stock', NULL, UTC_TIMESTAMP() - INTERVAL 360 MINUTE, 'mock', 4),
  (9, 2.79, 'in_stock', NULL, UTC_TIMESTAMP() - INTERVAL 360 MINUTE, 'mock', 4),
  (10, 1.89, 'in_stock', NULL, UTC_TIMESTAMP() - INTERVAL 360 MINUTE, 'mock', 4),
  (11, 5.49, 'in_stock', NULL, UTC_TIMESTAMP() - INTERVAL 360 MINUTE, 'mock', 4),
  (17, 8.29, 'in_stock', NULL, UTC_TIMESTAMP() - INTERVAL 360 MINUTE, 'mock', 4),
  (18, 1.39, 'in_stock', NULL, UTC_TIMESTAMP() - INTERVAL 360 MINUTE, 'mock', 4),
  (19, 4.29, 'in_stock', NULL, UTC_TIMESTAMP() - INTERVAL 360 MINUTE, 'mock', 4),
  (1, 5.29, 'in_stock', 30, UTC_TIMESTAMP() - INTERVAL 60 MINUTE, 'mock', 5),
  (2, 10.49, 'in_stock', NULL, UTC_TIMESTAMP() - INTERVAL 60 MINUTE, 'mock', 5),
  (3, 1.59, 'in_stock', NULL, UTC_TIMESTAMP() - INTERVAL 60 MINUTE, 'mock', 5),
  (5, 2.69, 'in_stock', NULL, UTC_TIMESTAMP() - INTERVAL 60 MINUTE, 'mock', 5),
  (6, 4.49, 'in_stock', NULL, UTC_TIMESTAMP() - INTERVAL 60 MINUTE, 'mock', 5),
  (7, 0.59, 'in_stock', NULL, UTC_TIMESTAMP() - INTERVAL 60 MINUTE, 'mock', 5),
  (10, 1.49, 'in_stock', NULL, UTC_TIMESTAMP() - INTERVAL 60 MINUTE, 'mock', 5),
  (11, 4.49, 'in_stock', NULL, UTC_TIMESTAMP() - INTERVAL 60 MINUTE, 'mock', 5),
  (12, 1.99, 'in_stock', NULL, UTC_TIMESTAMP() - INTERVAL 60 MINUTE, 'mock', 5),
  (13, 3.99, 'in_stock', NULL, UTC_TIMESTAMP() - INTERVAL 60 MINUTE, 'mock', 5),
  (15, 3.99, 'in_stock', NULL, UTC_TIMESTAMP() - INTERVAL 60 MINUTE, 'mock', 5),
  (16, 4.29, 'in_stock', NULL, UTC_TIMESTAMP() - INTERVAL 60 MINUTE, 'mock', 5),
  (17, 6.99, 'in_stock', NULL, UTC_TIMESTAMP() - INTERVAL 60 MINUTE, 'mock', 5),
  (18, 0.99, 'in_stock', NULL, UTC_TIMESTAMP() - INTERVAL 60 MINUTE, 'mock', 5),
  (19, 3.49, 'in_stock', NULL, UTC_TIMESTAMP() - INTERVAL 60 MINUTE, 'mock', 5),
  (20, 2.99, 'in_stock', NULL, UTC_TIMESTAMP() - INTERVAL 60 MINUTE, 'mock', 5);

COMMIT;
