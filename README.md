# Recipe-Based Grocery Store Application

Enter a recipe and get a ranked list of nearby grocery stores that carry what it needs,
based on ingredient availability, total cost, and distance.

**Status: Phases 1-5 complete, and the MySQL database can be connected.** The backend parses
a recipe, resolves each line to a catalog ingredient, finds the stores near a location, works
out what the recipe would cost at each, and ranks them. The mobile app covers the whole flow:
enter a recipe, review and correct its ingredients, choose where to search, and compare
stores. The backend serves mock data by default and the MySQL database when told to
([Use the MySQL database](#use-the-mysql-database)). The data ingestion pipeline runs.

- [DEVELOPMENT_PLAN.md](DEVELOPMENT_PLAN.md) - roadmap and status
- [docs/data-providers.md](docs/data-providers.md) - which data sources can be used, and why
- [docs/decisions.md](docs/decisions.md) - reasoning behind design choices

> **About the data.** Unless it is pointed at the database, the API serves **mock data**: its
> stores, brands, prices, and inventory are invented. The ingestion pipeline can fetch a **real** US product catalog from
> the USDA, but no source of real per-store inventory may legally be stored, so store
> inventory and prices are **simulated** and labeled as such on every record.

## Set up and run

From a fresh copy of the project to the app running on MySQL. Run the commands from the
project folder, in bash (on Windows, use WSL or Git Bash).

You need [Node.js](https://nodejs.org) 22.9 or newer, and MySQL 8: either your own server or
Docker.

**1. Install the MySQL driver and the other dependencies**

```bash
(cd backend && npm install)
(cd mobile && npm install)
```

The driver is [`mysql2`](https://www.npmjs.com/package/mysql2), the Node.js equivalent of
Connector/J in Java. It is listed in `backend/package.json`, which does the job
`requirements.txt` does in Python, so the first command installs it.

**2. Start MySQL**

Skip this if you already have a server. With Docker, create a file named `.env` in the project
folder holding a root password of your choice (it is git-ignored):

```ini
MYSQL_ROOT_PASSWORD=your_password
```

```bash
docker compose up -d
```

The first start takes up to a minute. If step 3 cannot connect, wait a little and try again.

**3. Create the database and import the data**

`schema.sql` creates the eight tables. `seed.sql` fills them with the catalog, stores, and
inventory. Both expect an empty database.

With the Docker server from step 2:

```bash
docker compose exec -T mysql sh -c 'MYSQL_PWD="$MYSQL_ROOT_PASSWORD" mysql -uroot -e "CREATE DATABASE grocery_db"'
docker compose exec -T mysql sh -c 'MYSQL_PWD="$MYSQL_ROOT_PASSWORD" mysql -uroot grocery_db' < schema.sql
docker compose exec -T mysql sh -c 'MYSQL_PWD="$MYSQL_ROOT_PASSWORD" mysql -uroot grocery_db' < seed.sql
```

With your own server (each command asks for the password):

```bash
mysql -u your_user -p -e "CREATE DATABASE grocery_db"
mysql -u your_user -p grocery_db < schema.sql
mysql -u your_user -p grocery_db < seed.sql
```

In DBeaver: create a database named `grocery_db`, make it the active one, then open each file
and choose *Execute SQL Script*, `schema.sql` first.

**4. Enter the connection settings**

```bash
cp db.properties.example backend/.env
```

Edit `backend/.env` and set `DB_USER` and `DB_PASSWORD`. With the Docker server, the user is
`root` and the password is the one from step 2. The file is git-ignored; never commit it.

**5. Run the app**

```bash
cd backend && npm start             # first terminal: the API
cd mobile && npx expo start --web   # second terminal: the app
```

The API should print a line ending `data source: mysql`. The app opens at
<http://localhost:8081>. Press *Fill in an example*, then *Read ingredients*, then *Find
stores*, and search near ZIP code **43215**, where the seeded stores are.

The sections below cover each part in more detail.

## Components

| Folder               | What it is                                         |
| -------------------- | -------------------------------------------------- |
| `mobile/`            | React Native app (Expo SDK 58, Expo Router)        |
| `backend/src/`       | Express 5 REST API                                 |
| `backend/ingestion/` | Grocery data ingestion pipeline (separate process)  |
| `cloudflare/`        | Worker that puts the web app online, with a password |
| `backend/mocks/`     | Mock data, served when no database is configured   |
| `schema.sql`         | The MySQL schema, written and owned by the project owner |
| `seed.sql`           | Mock catalog, stores, and inventory, to import after `schema.sql` |
| `db.properties.example` | Example database settings, to copy to `backend/.env` |

The MySQL database is designed and hosted by the project owner. The backend reads and writes
it through `backend/src/repositories/mysql/`; it does not create or alter tables.

## Requirements

- Node.js 22.9 or newer (developed on Node 24)
- npm

## Run the backend

```bash
cd backend
npm install
npm start          # or: npm run dev   (restarts on file changes)
```

It listens on <http://localhost:3000>. Check it:

```bash
curl http://localhost:3000/api/health
```

```json
{
  "success": true,
  "data": {
    "status": "ok",
    "service": "grocery-app-backend",
    "environment": "development",
    "dataSource": "mock",
    "uptimeSeconds": 15,
    "timestamp": "2026-12-15T00:57:46.224Z"
  }
}
```

Configuration is optional. To change defaults, copy `backend/.env.example` to `backend/.env`.

| Variable      | Default                 | Purpose                                         |
| ------------- | ----------------------- | ----------------------------------------------- |
| `NODE_ENV`    | `development`           | `development`, `test`, or `production`          |
| `PORT`        | `3000`                  | Port to listen on                               |
| `HOST`        | `0.0.0.0`               | Interface to bind                               |
| `CORS_ORIGIN` | `http://localhost:8081` | Browser origins allowed (comma-separated or `*`) |
| `INVENTORY_FRESH_HOURS` | `24`          | A price or stock observation up to this old is "fresh" |
| `INVENTORY_STALE_HOURS` | `72`          | Older than this it is "stale"; in between, "aging" |
| `DATA_SOURCE` | `mock`                  | `mock` or `mysql`. See the next section         |

## Use the MySQL database

By default the backend serves mock data and needs no database. To serve the MySQL database
instead:

1. Start your MySQL server, with the tables from `schema.sql` in it.
2. Put the connection settings in `backend/.env` (git-ignored; never commit it):

   ```ini
   DATA_SOURCE=mysql
   DB_HOST=127.0.0.1
   DB_PORT=3306
   DB_USER=your_user
   DB_PASSWORD=your_password
   DB_NAME=grocery_db
   ```

3. `npm start`. The first line it prints ends `data source: mysql`, and `GET /api/health`
   reports `"dataSource": "mysql"`. If the database cannot be reached, or a table is missing,
   the server says why and does not start.

To go back to mock data, set `DATA_SOURCE=mock` (or remove the line).

| Variable      | Default      | Purpose                                                    |
| ------------- | ------------ | ---------------------------------------------------------- |
| `DB_HOST`     | `127.0.0.1`  | Where the MySQL server is                                  |
| `DB_PORT`     | `3306`       |                                                            |
| `DB_USER`     | *(required)* |                                                            |
| `DB_PASSWORD` | *(empty)*    |                                                            |
| `DB_NAME`     | `grocery_db` | The database holding the tables                            |
| `DB_SSL`      | `false`      | `true` to connect over TLS. Needed when the server is on another machine |

**An empty database has nothing to search.** Import `seed.sql` (see [Set up and run](#set-up-and-run)).
Alternatively, `npm run db:seed` fills an *empty* database with the mock data (invented stores,
brands, and prices; inventory rows are written with source `mock`). It refuses to run if any
catalog, store, or inventory table already has rows, and it never changes or deletes anything.

What is different with the database behind the API:

- **Recipes are kept.** They are stored in `Recipes` and `RecipeIngredients` and survive a
  restart.
- **Ids are the tables' numbers**, as text (`"12"`), not the mock data's `ing-001`.
- **No demo area.** `demoLocation` is `null`, so the app does not offer "Use the demo area";
  search by ZIP code or device location.
- **A store is named by its retailer and city** ("Mock Mart Mockville"), because the schema
  has no store name.
- **Stock that nobody confirmed is said to be unconfirmed.** An inventory row whose
  availability is `unknown` is still offered, and the app shows "Stock not confirmed" for it.
  Only `out_of_stock` rules a product out.

What the schema has no place for, and what happens instead:

| Not in the schema | What the application does |
| ----------------- | ------------------------- |
| Other names for an ingredient ("flour" for all-purpose flour), categories, and unit conversions | Kept in code, in `backend/src/reference/ingredientReference.js`, and looked up by ingredient name. An ingredient that file does not list still works, without aliases or conversions |
| A recipe line that matched no ingredient (`RecipeIngredients.ingredient_id` is `NOT NULL`) | Kept in the server's memory, so it is shown, with its suggestions, until the server restarts. After a restart only the stored lines come back |
| A recipe's original text, the lines the parser skipped, and when it was last edited | Also kept in memory only |
| The name as the recipe wrote it, and the low end of a range ("2-3 cloves") | A stored line reads back under its ingredient's name, with the upper end of the range (3), so the shopper is not left short |
| A currency | Every price is taken to be US dollars |
| Raw ingestion records | The ingestion pipeline still keeps its output in memory; it does not write to the database yet |

`Recipes.descriptoin`, `instructions`, and `servings` are left `NULL`: the app does not collect
them. Dates in `DATETIME` columns are read and written as UTC.

## Run the ingestion pipeline

Ingestion is a separate process from the API. It fetches data from providers, normalizes it,
removes duplicates, and hands it to a repository. For now that repository is in memory, so
**nothing is saved**: the records exist only while the command runs.

```bash
cd backend
npm run ingest                          # run every enabled provider once
npm run ingest -- simulated-inventory   # run one provider
npm run ingest -- --print               # also print the resulting records as JSON
npm run ingest:schedule                 # keep running on a schedule (Ctrl+C to stop)
npm run ingest:schedule -- --run-now    # same, and run once immediately
```

There are two providers:

| Provider | Data | Needs |
| -------- | ---- | ----- |
| `usda-fdc` | **Real** US product catalog from USDA FoodData Central: barcode, name, brand, category, package size. No prices or stock. | A free API key |
| `simulated-inventory` | **Simulated** store prices and stock for the mock stores. Not real. | Nothing |

Out of the box only the simulated provider runs; the USDA provider reports that it was
skipped. To enable it:

1. Get a free key at <https://fdc.nal.usda.gov/api-key-signup>.
2. Copy `backend/.env.example` to `backend/.env` and set `FDC_API_KEY=your-key`.

Never commit `.env` (it is git-ignored). USDA deactivates keys it finds in public repositories.

Each run logs a summary per provider: how many records were fetched, rejected, removed as
duplicates, and saved, plus any fields that had to be blanked because their values were
invalid.

Ingestion settings (schedules, request spacing, retries, log level) are documented in
`backend/.env.example`.

## Run the mobile app

With the backend running, in a second terminal:

```bash
cd mobile
npm install
npx expo start
```

Then press `w` for the web build, `a` for an Android emulator, or scan the QR code with
Expo Go on a phone. If the app cannot reach the API, the Home screen shows **Backend
unreachable** with the address it tried.

### Using the app

| Screen | What it does |
| ------ | ------------ |
| **Home** | Paste a recipe (or press *Fill in an example*). Lists the recipes entered so far; *Delete* removes one, after asking. |
| **Recipe** | Shows each ingredient that was read and whether it was found in the catalog. Add, edit, or remove lines, or pick a suggested match. Each change is saved as you make it. |
| **Find stores** | Choose the location, the distance, and how to order the results. |
| **Stores** | Nearby stores, ranked. Each shows distance, how much of the recipe it has, the total, what is missing, and how old its prices are. |
| **Store** | What to buy at one store: product, package size, number of packages, price, and what it cannot supply. |

**Choosing a location.** There are four ways:

- *ZIP code* - type a US ZIP code. **While the backend serves mock data, use 43215:** the
  mock stores are all placed around one point there, so a search anywhere else finds nothing.
- *Use the demo area* - offered while the backend serves mock data; the same place, in one
  press.
- *Use my current location* - the device or browser asks for permission first. The
  coordinates go only to this project's backend, for that one search, and are not stored.
- *Enter coordinates instead* - type a latitude and longitude.

Recipes are held in the backend's memory, so restarting the backend clears the list.

### Pointing the app at the backend

The app reads the backend address from `EXPO_PUBLIC_API_URL`. Copy `mobile/.env.example` to
`mobile/.env`, set it, and restart Expo.

| Where the app runs                    | Address to use                         |
| ------------------------------------- | -------------------------------------- |
| Web browser on this computer          | `http://localhost:3000` (the default)  |
| iOS simulator                         | `http://localhost:3000` (the default)  |
| Android emulator                      | `http://10.0.2.2:3000` (the default on Android) |
| Physical phone                        | `http://<this computer's LAN IP>:3000` |

A physical phone must be on the same network as the computer, and the computer's firewall
must allow incoming connections on port 3000.

### How it looks

The app has one look: a dark, PlayStation-era menu. Square beveled panels, a pixel font
(VT323, under the SIL Open Font License; the licence is next to the font in
`mobile/assets/fonts/`), and gradients drawn as ordered-dither patterns instead of smooth
blends.

- Every color, size, and bevel is in `mobile/utils/theme.js`.
- The dither patterns are generated, not drawn by hand. After changing a color they use, or
  a pattern, run `node scripts/buildDither.js` in `mobile/`. It rewrites the tiles in
  `mobile/assets/dither/` and `mobile/utils/ditherTiles.js`.
- Text goes through `mobile/components/Text.js`, which sets the font. Use it instead of
  React Native's `Text`.

### Notes for Windows + WSL

This project was set up from WSL with the files on the Windows drive.

- **Use one environment consistently.** `node_modules` installed from WSL contain Linux
  builds of some packages. If you switch to running from Windows (PowerShell), delete
  `node_modules` in `backend/` and `mobile/` and run `npm install` again there.
- **Physical phones cannot reach WSL directly** under WSL's default networking. Either run
  the backend and Expo from Windows, or enable mirrored networking for WSL
  (`networkingMode=mirrored` in `%UserProfile%\.wslconfig`, then `wsl --shutdown`).
- If Expo does not pick up file edits automatically, restart it. File-change notifications
  are unreliable for files on the Windows drive when accessed from WSL.

Only the web build has been run and tested, through Phase 5. The emulator and phone setups
above are standard Expo behavior but were not exercised, and the app has not been run on iOS
or Android.

## Use the app from another computer

`cloudflare/` holds a Cloudflare Worker, <https://grocery-finder.mypage-dev.workers.dev>, that
serves the web build of the app and forwards `/api` requests to the backend on this computer.
They travel through a Cloudflare Tunnel (`grocery-app`) that has no public address, so only
the Worker can use it. MySQL is not exposed.

The API has no login, so the Worker asks for a password before serving anything. The browser
also asks for a user name; any will do. The password is in `cloudflare/.env` (git-ignored).

This computer must be on, with MySQL and these two commands running:

```bash
cd backend && npm start
npx wrangler tunnel run grocery-app     # in a second terminal
```

After changing the app, build and deploy it again (run `npx wrangler login` first if
asked):

```bash
cd mobile
EXPO_PUBLIC_API_URL=https://grocery-finder.mypage-dev.workers.dev npx expo export --platform web
cd ../cloudflare
npx wrangler deploy
```

To change the password, run `npx wrangler secret put APP_PASSWORD` in `cloudflare/`. To take
the app offline, stop the tunnel (the API becomes unreachable) or run `npx wrangler delete`
in `cloudflare/` (the Worker is removed).

## Tests

```bash
cd backend
npm test        # 532 tests

cd ../mobile
npm test        # 64 tests
```

Both use Node's built-in test runner. The backend's API tests start the real Express app on a
temporary port, over mock data, and need no database.

A further 45 backend tests run the MySQL repositories and the whole API against a real MySQL
server. They are skipped unless `TEST_DB_USER` is set, and they **drop and recreate every
table**, so they only run against a database whose name ends in `_test`: use a throwaway
server or database, never the real one. Put `TEST_DB_HOST`, `TEST_DB_PORT`, `TEST_DB_USER`,
`TEST_DB_PASSWORD`, and `TEST_DB_NAME` in `backend/.env.test` (git-ignored) and run
`npm run test:db`. The tables are created from `schema.sql`. The mobile tests cover the app's logic (reading amounts, formatting, search
settings, the editable recipe); the screens themselves are not covered by automated tests.

## API

Every response has the same envelope:

```json
{ "success": true,  "data": { } }
{ "success": false, "error": { "code": "NOT_FOUND", "message": "..." } }
```

| Endpoint | Purpose |
| -------- | ------- |
| `GET /api/health` | Is the API up, and which data source is behind it. With mock data it also returns `demoLocation`, the point the mock stores surround |
| `GET /api/products` | List products. Optional filters: `ingredientId`, `category`, `q` |
| `GET /api/products/:id` | One product |
| `GET /api/ingredients` | List ingredients. Optional filters: `category`, `q` |
| `GET /api/recipes` | Summaries of the stored recipes, newest first |
| `POST /api/recipes` | Create a recipe from text or from structured ingredient lines |
| `GET /api/recipes/:id` | A stored recipe, matched against the current catalog |
| `PUT /api/recipes/:id` | Replace a recipe's ingredient lines (and optionally its title); the lines are matched again |
| `DELETE /api/recipes/:id` | Delete a recipe and its ingredient lines, for good |
| `POST /api/recipes/:id/match` | Rank nearby stores for a recipe |
| `GET /api/stores` | List stores |
| `GET /api/stores/nearby` | Stores within a radius of a point, nearest first |
| `GET /api/stores/:id/inventory` | What one store lists, with prices and the age of each observation |
| `GET /api/locations/zip/:zip` | The coordinates of a US ZIP code, e.g. `{ "zip": "43215", "latitude": 39.9669, "longitude": -83.013 }`. Unknown ZIP: 404 `ZIP_NOT_FOUND` |

Invalid input is answered with status 400 and code `VALIDATION_ERROR`; `error.details.issues`
lists every problem with the path of the field it concerns (`body.ingredients[2].unit`).

### Creating a recipe

Send the recipe as pasted text, one ingredient per line. A title line, an "Ingredients"
heading, sub-headings, bullets, and a trailing "Instructions" section are all handled.

```bash
curl -X POST http://localhost:3000/api/recipes \
  -H "Content-Type: application/json" \
  -d '{"title": "Garlic bread", "text": "3 cloves garlic, minced\n1 cup milk"}'
```

```json
{
  "success": true,
  "data": {
    "id": "d55ce187-8d85-4005-9967-e5f5ef0d230f",
    "title": "Garlic bread",
    "createdAt": "2026-12-15T05:34:15.721Z",
    "source": "text",
    "text": "3 cloves garlic, minced\n1 cup milk",
    "ingredients": [
      {
        "raw": "3 cloves garlic, minced",
        "quantity": 3,
        "quantityMax": null,
        "unit": "clove",
        "name": "garlic",
        "preparation": "minced",
        "optional": false,
        "matchStatus": "matched",
        "matchMethod": "exact",
        "ingredient": { "id": "ing-004", "name": "garlic", "category": "produce" },
        "suggestions": [],
        "products": [
          {
            "id": "prod-007",
            "ingredientId": "ing-004",
            "name": "Garlic Bulb",
            "brand": "Mock Produce",
            "packageQuantity": 1,
            "packageUnit": "bulb",
            "purchase": {
              "packages": 1,
              "estimated": false,
              "basis": "calculated",
              "required": { "quantity": 0.3, "unit": "bulb" }
            }
          }
        ]
      },
      {
        "raw": "1 cup milk",
        "quantity": 1,
        "quantityMax": null,
        "unit": "cup",
        "name": "milk",
        "preparation": null,
        "optional": false,
        "matchStatus": "unmatched",
        "matchMethod": null,
        "ingredient": null,
        "suggestions": [
          { "id": "ing-011", "name": "reduced-fat milk" },
          { "id": "ing-006", "name": "whole milk" }
        ],
        "products": []
      }
    ],
    "skippedLines": [],
    "summary": { "ingredientCount": 2, "matchedCount": 1, "unmatchedCount": 1 }
  }
}
```

(Shortened: the garlic line lists a second product, and products carry a few more fields.)

How to read a line:

| Field | Meaning |
| ----- | ------- |
| `quantity`, `quantityMax` | The amount. `quantityMax` is set for a range ("2-3 cloves"); `quantity: null` means unspecified ("salt to taste") |
| `unit` | Canonical unit; `null` means a count of whole items ("2 eggs") |
| `preparation` | Everything that is not the amount or the name: "minced", "to taste" |
| `matchStatus` | `matched`, `unmatched`, or `ambiguous` (two catalog ingredients claim the name) |
| `matchMethod` | `exact`, `descriptor_removed` ("large eggs" matched as "eggs"), or `selected` (an `ingredientId` was sent) |
| `suggestions` | For an unmatched line, ingredients with similar names. Never applied automatically |
| `products` | Every product linked to the ingredient |
| `purchase.packages` | Packages needed to cover the line |
| `purchase.estimated` | `true` when the count is an assumed 1 rather than calculated; `basis` says why: `quantity_unspecified`, `units_not_convertible`, or `package_size_unknown` |

"milk" is unmatched on purpose: the recipe did not say which milk, and the application does
not guess. To settle it, send the lines back in structured form with the chosen ingredient:

```bash
curl -X POST http://localhost:3000/api/recipes \
  -H "Content-Type: application/json" \
  -d '{"ingredients": [{"name": "milk", "quantity": 1, "unit": "cup", "ingredientId": "ing-006"}]}'
```

A request carries either `text` or `ingredients`, never both.

### Editing a recipe

`PUT /api/recipes/:id` takes `{ "title"?: string, "ingredients": [ ... ] }`, where each line
has the same fields as a structured line in `POST /api/recipes`. The lines replace the stored
ones entirely and are matched again; a line with an `ingredientId` is taken as that
ingredient. The original text and the list of skipped lines are kept. The response is the
updated recipe, in the same shape as `GET /api/recipes/:id`, with `updatedAt` set.

### ZIP codes

ZIP codes are looked up in `backend/data/zip-centroids.csv`: 33,791 US ZIP code areas, each
with one point inside it (roughly the centre), from the US Census Bureau's public-domain
Gazetteer file. The lookup happens on this project's backend, so a ZIP code someone types is
never sent to an outside service, and no API key is involved. This is real reference data,
not mock data.

A few real ZIP codes are missing: the Census file covers areas where people live, not ZIP
codes used only for PO boxes or a single organization. To refresh the table from a newer
Census file, see the instructions at the top of `backend/scripts/buildZipTable.js`.

### Ranking stores for a recipe

With a recipe created, send a location. The mock stores sit around latitude 39.9612,
longitude -82.9988.

```bash
curl -X POST http://localhost:3000/api/recipes/<recipe id>/match \
  -H "Content-Type: application/json" \
  -d '{"latitude": 39.9612, "longitude": -82.9988}'
```

| Field | Default | Meaning |
| ----- | ------- | ------- |
| `latitude`, `longitude` | required | Where the shopper is |
| `radiusMiles` or `radiusKm` | 10 miles | How far to look (at most 100 miles). Give one, not both |
| `sort` | `balanced` | `balanced`, `cheapest`, `closest`, or `coverage` |
| `includeOptional` | `false` | Treat optional ingredients as required |
| `limit` | 20 | Most results to return (at most 50) |

```json
{
  "success": true,
  "data": {
    "recipe": {
      "id": "b1f3e333-1bcb-46d4-b1b9-d979bbfe59ed",
      "title": "Garlic pasta",
      "ingredientCount": 4,
      "requiredCount": 4,
      "optionalCount": 0,
      "unmatched": []
    },
    "search": {
      "latitude": 39.9612,
      "longitude": -82.9988,
      "radiusKm": 16.09,
      "radiusMiles": 10,
      "sort": "balanced",
      "includeOptional": false
    },
    "summary": { "storesInRange": 4, "storesWithMatches": 4, "completeBaskets": 3 },
    "results": [
      {
        "rank": 1,
        "store": {
          "id": "store-001",
          "name": "Mock Mart Downtown",
          "retailer": "Mock Mart",
          "address": "100 Example Ave, Mockville",
          "latitude": 39.965,
          "longitude": -83.001
        },
        "distanceKm": 0.46,
        "distanceMiles": 0.29,
        "coverage": { "covered": 4, "required": 4, "percent": 100 },
        "complete": true,
        "total": 9.96,
        "optionalTotal": 0,
        "currency": "USD",
        "totalIsEstimate": true,
        "freshness": {
          "status": "fresh",
          "oldestObservedAt": "2026-12-15T04:37:05.663Z",
          "counts": { "fresh": 4, "aging": 0, "stale": 0, "unknown": 0 }
        },
        "score": 95.2,
        "scoreParts": { "coverage": 1, "cost": 0.859, "distance": 0.971, "freshness": 1 },
        "items": [
          {
            "ingredient": { "id": "ing-004", "name": "garlic", "category": "produce" },
            "lines": [
              { "raw": "3 cloves garlic, minced", "name": "garlic", "quantity": 3, "quantityMax": null, "unit": "clove", "preparation": "minced" }
            ],
            "optional": false,
            "product": { "id": "prod-007", "name": "Garlic Bulb", "brand": "Mock Produce", "packageQuantity": 1, "packageUnit": "bulb" },
            "packages": 1,
            "estimated": false,
            "basis": "calculated",
            "required": { "quantity": 0.3, "unit": "bulb" },
            "unitPrice": 0.89,
            "lineTotal": 0.89,
            "currency": "USD",
            "stockQuantity": null,
            "observedAt": "2026-12-15T04:37:05.663Z",
            "freshness": "fresh",
            "ageHours": 2,
            "source": "mock"
          }
        ],
        "missing": [],
        "optionalItems": []
      }
    ]
  }
}
```

(Shortened: one result and one of its four items are shown.)

How to read a result:

| Field | Meaning |
| ----- | ------- |
| `complete` | The store can supply every required ingredient. Complete results always rank ahead of partial ones |
| `coverage` | How many of the required ingredients the store can supply |
| `total` | Cost of `items`. For a partial result it covers only what the store has |
| `totalIsEstimate` | At least one package count is an assumption (here, "salt to taste") |
| `items` | What to buy: the product, packages, and price for each ingredient. An ingredient that appears on several recipe lines is bought once, in the combined amount |
| `missing` | Required ingredients the store cannot supply, each with a `reason`: `not_carried`, `out_of_stock`, or `insufficient_stock` |
| `optionalItems`, `optionalTotal` | Optional ingredients the store has. Not part of `total` or `coverage` |
| `freshness` | How old the prices are: `fresh`, `aging`, `stale`, or `unknown`. Old data is used, never hidden, and always labeled |
| `score`, `scoreParts` | Balanced mode only: the 0-100 score and what went into it |
| `source` | Where the price came from. `mock` until real inventory exists |
| `recipe.unmatched` | Recipe lines the catalog could not identify. No store can be checked for them, so they are outside every result; the app should ask the user to resolve them |

The four `sort` modes:

| Mode | Order |
| ---- | ----- |
| `balanced` | A score of coverage (40%), cost (30%), distance (20%), and freshness of the data (10%) |
| `cheapest` | Lowest total. Among partial results, coverage first: a basket is not cheap for having less in it |
| `closest` | Shortest distance |
| `coverage` | Most ingredients covered, then lowest total |

Distances are straight-line, not driving distance.
