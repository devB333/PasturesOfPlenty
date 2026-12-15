-- grocery_db.Ingredients definition

CREATE TABLE `Ingredients` (
  `ingredient_id` int NOT NULL AUTO_INCREMENT,
  `name` varchar(150) NOT NULL,
  `description` text,
  PRIMARY KEY (`ingredient_id`),
  UNIQUE KEY `Ingredients_UNIQUE` (`name`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;


-- grocery_db.Products definition

CREATE TABLE `Products` (
  `product_id` int NOT NULL AUTO_INCREMENT,
  `gtin` varchar(14) NOT NULL,
  `name` varchar(255) NOT NULL,
  `brand` varchar(100) DEFAULT NULL,
  `description` text,
  `package_quantity` decimal(10,3) DEFAULT NULL,
  `package_unit` varchar(20) DEFAULT NULL,
  `image_url` varchar(2048) DEFAULT NULL,
  PRIMARY KEY (`product_id`),
  UNIQUE KEY `Products_UNIQUE` (`gtin`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;


-- grocery_db.Recipes definition

CREATE TABLE `Recipes` (
  `recipe_id` int NOT NULL AUTO_INCREMENT,
  `name` varchar(255) NOT NULL,
  `descriptoin` text,
  `instructions` text,
  `servings` int DEFAULT NULL,
  `created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`recipe_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;


-- grocery_db.Retailers definition

CREATE TABLE `Retailers` (
  `retialer_id` int NOT NULL AUTO_INCREMENT,
  `name` varchar(100) NOT NULL,
  `website` varchar(255) DEFAULT NULL,
  PRIMARY KEY (`retialer_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;


-- grocery_db.ProductIngredients definition

CREATE TABLE `ProductIngredients` (
  `product_id` int NOT NULL,
  `ingredient_id` int NOT NULL,
  PRIMARY KEY (`product_id`,`ingredient_id`),
  KEY `ProductIngredients_Ingredients_FK` (`ingredient_id`),
  CONSTRAINT `ProductIngredients_Ingredients_FK` FOREIGN KEY (`ingredient_id`) REFERENCES `Ingredients` (`ingredient_id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `ProductIngredients_Products_FK` FOREIGN KEY (`product_id`) REFERENCES `Products` (`product_id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;


-- grocery_db.RecipeIngredients definition

CREATE TABLE `RecipeIngredients` (
  `recipe_ingredient_id` int NOT NULL AUTO_INCREMENT,
  `recipe_id` int NOT NULL,
  `ingredient_id` int NOT NULL,
  `quantity` decimal(10,3) DEFAULT NULL,
  `unit` varchar(20) DEFAULT NULL,
  `preparation_notes` varchar(255) DEFAULT NULL,
  `is_optional` tinyint(1) NOT NULL,
  PRIMARY KEY (`recipe_ingredient_id`),
  KEY `RecipeIngredients_Recipes_FK` (`recipe_id`),
  KEY `RecipeIngredients_Ingredients_FK` (`ingredient_id`),
  CONSTRAINT `RecipeIngredients_Ingredients_FK` FOREIGN KEY (`ingredient_id`) REFERENCES `Ingredients` (`ingredient_id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `RecipeIngredients_Recipes_FK` FOREIGN KEY (`recipe_id`) REFERENCES `Recipes` (`recipe_id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;


-- grocery_db.Stores definition

CREATE TABLE `Stores` (
  `store_id` int NOT NULL AUTO_INCREMENT,
  `retailer_id` int NOT NULL,
  `adress` varchar(255) NOT NULL,
  `city` varchar(100) NOT NULL,
  `state` varchar(100) NOT NULL,
  `postal_code` varchar(10) DEFAULT NULL,
  `latitude` double NOT NULL,
  `longitude` double NOT NULL,
  PRIMARY KEY (`store_id`),
  KEY `Stores_Retailers_FK` (`retailer_id`),
  CONSTRAINT `Stores_Retailers_FK` FOREIGN KEY (`retailer_id`) REFERENCES `Retailers` (`retialer_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;


-- grocery_db.Inventory definition

CREATE TABLE `Inventory` (
  `product_id` int NOT NULL,
  `price` decimal(10,2) DEFAULT NULL,
  `availability` enum('in_stock','out_of_stock','low_stock','unknown') NOT NULL DEFAULT 'unknown',
  `stock_quantity` int DEFAULT NULL,
  `last_checked` datetime NOT NULL,
  `source` varchar(255) NOT NULL,
  `store_id` int NOT NULL,
  PRIMARY KEY (`store_id`,`product_id`),
  KEY `Inventory_Products_FK` (`product_id`),
  CONSTRAINT `Inventory_Products_FK` FOREIGN KEY (`product_id`) REFERENCES `Products` (`product_id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `Inventory_Stores_FK` FOREIGN KEY (`store_id`) REFERENCES `Stores` (`store_id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;