# Development Plan

Recipe-based grocery store application: enter a recipe, get a ranked list of nearby
stores that carry what it needs, based on ingredient availability, total cost, and distance.

**Current status:** Phases 1-5 complete and verified. Database integration is built and
tested against a throwaway copy of the owner's schema; it has not yet been run against the
owner's own database (that needs the connection details). Mock data remains the default.
Phase 6 not started.

---

## 1. Ground rules

These apply to every phase.

- **JavaScript with ES modules** everywhere. No TypeScript.
- **Few dependencies.** Prefer the platform (native `fetch`, `node:test`, `node --env-file`)
  over a package. Every added dependency is listed and justified in `docs/decisions.md`.
- **Mock data is always labeled.** Mock files carry a banner comment, mock records carry
  `source: 'mock'`, mock stores and brands have obviously invented names, and
  `GET /api/health` reports `dataSource: "mock"`, which the app displays.
- **No secrets in code.** Configuration comes from environment variables; `.env` files are
  git-ignored and `.env.example` documents each variable.
- **One phase at a time.** Each phase ends with tests passing and a short summary before the
  next begins.

### Database: owned by the project owner

The MySQL database is designed, implemented, and hosted by the project owner. The schema was
handed over on 2026-12-15 as `schema.sql`, and the application was built to fit it as it is.

- The application **reads and writes rows**. It does not create, alter, or drop tables, and
  contains no migrations. `schema.sql` is the owner's file; the only thing that executes it
  is the database test suite, against a throwaway database (see `README.md`, Tests).
- All SQL lives in `backend/src/repositories/mysql/` (and one seed script). Services,
  controllers, and routes are the same whichever data source is behind them.
- No ORM. Queries are written by hand and take their values as parameters.
- MySQL server and Docker configuration stay with the owner.

Mock data is still the default data source, and still what the tests and the demo run on.
The shapes in `backend/mocks/` are the application's working data model, **not a schema
proposal**: the MySQL repositories map rows to those shapes, so the two are free to differ.

---

## 2. Architecture

Three components with one-way dependencies:

```text
┌──────────────────┐   HTTP/JSON   ┌───────────────────────────────────────────┐
│  Mobile app      │ ────────────▶ │  Express REST API  (backend/src)          │
│  React Native    │               │                                           │
│  + Expo          │               │  routes → controllers → services          │
│  (mobile/)       │               │                           │               │
└──────────────────┘               │                           ▼               │
                                   │                    repositories           │
                                   │               (interface; mock for now)   │
                                   └───────────────────────────┬───────────────┘
                                                               │ later: MySQL
┌──────────────────────────────────────────┐                   │
│  Inventory ingestion  (backend/ingestion)│                   ▼
│  scheduler → sync → provider adapters    │ ─ writes ─▶  [ data store ]
│              → normalize                 │   (mock repository for now)
└──────────────────────────────────────────┘
        ▲
        │ fetch (authorized APIs, open datasets, permitted scraping)
   external providers
```

- The **mobile app** only knows the REST API. All HTTP goes through `mobile/services/api.js`.
- The **REST API** answers user requests from already-stored data. It never calls external
  providers while handling a request.
- The **ingestion service** runs on its own schedule, independent of user requests, and is a
  separate process entry point. It shares the backend's `package.json` and repository
  interface but none of its HTTP code.

### Backend layers

| Layer        | Responsibility                                                  | May depend on           |
| ------------ | --------------------------------------------------------------- | ----------------------- |
| Routes       | Map URL + method to a controller function                       | Controllers, middleware |
| Controllers  | Read the request, call a service, shape the HTTP response       | Services, utils         |
| Services     | Business logic: parsing, matching, geo search, ranking          | Repositories, utils     |
| Repositories | Fetch and store data. The only layer aware of persistence       | Mock data / (later) DB  |
| Middleware   | Cross-cutting HTTP concerns: CORS, logging, validation, errors  | Utils                   |
| Utils        | Pure helpers with no I/O                                        | Nothing                 |

Wiring happens in one place, `backend/src/app.js`: repositories are created, passed to
services, and services are passed to controllers. There is no dependency-injection
framework, just function arguments.

### Response format

Every API response is one of:

```json
{ "success": true,  "data": { } }
{ "success": false, "error": { "code": "NOT_FOUND", "message": "...", "details": { } } }
```

`code` is a stable machine-readable identifier; `details` is optional.

### Request flow for the core feature

1. App sends recipe text → `POST /api/recipes` → recipe parser → structured ingredients, each
   resolved to a catalog ingredient and its candidate products, stored.
2. User reviews and edits the ingredients in the app, then sends them back in structured form.
3. App sends location, radius, and sort mode → `POST /api/recipes/:id/match`.
4. Geo service finds stores in range → matching service maps each ingredient to candidate
   products and package counts → ranking service scores each store's basket.
5. App shows ranked stores; tapping one shows the per-product breakdown.

---

## 3. Directory structure

```text
.                              (repository root; the spec calls it grocery-app/)
├── mobile/
│   ├── app/                   Expo Router screens: index.js (Home), recipes/[id]/...
│   ├── components/            Reusable UI components (Text.js and Dither.js carry the look)
│   ├── scripts/               buildDither.js - generates the dither patterns
│   ├── context/               AppProvider.js - state shared by every screen
│   ├── services/              api.js - the only code that calls the backend
│   ├── hooks/                 React hooks (data loading, device location)
│   ├── utils/                 config.js and pure helpers (formatting, amounts, search)
│   ├── tests/                 Tests for utils/
│   ├── assets/
│   └── .env.example
├── backend/
│   ├── src/
│   │   ├── routes/
│   │   ├── controllers/
│   │   ├── services/
│   │   ├── repositories/
│   │   │   ├── index.js       The repository interface + createRepositories()
│   │   │   ├── mock/          In-memory implementations
│   │   │   └── mysql/         MySQL implementations: all of the application's SQL
│   │   ├── reference/         ingredientReference.js - aliases and unit conversions
│   │   ├── middleware/
│   │   ├── validators/        Request validators used by middleware/validate.js
│   │   ├── utils/
│   │   ├── app.js             Builds the Express app (no listening)
│   │   ├── config.js          Environment variable parsing/validation
│   │   └── server.js          Entry point: starts listening
│   ├── ingestion/
│   │   ├── providers/         One adapter per data source, plus the provider interface
│   │   ├── cli.js             Entry point: npm run ingest / ingest:schedule
│   │   ├── config.js          Ingestion environment settings
│   │   ├── http.js            Rate-limited HTTP client with retries and backoff
│   │   ├── logger.js
│   │   ├── normalize.js       Barcode, unit, record normalization; duplicate detection
│   │   ├── scheduler.js       Periodic refresh (node-cron)
│   │   └── sync.js            One ingestion run: extract, transform, load
│   ├── mocks/                 Mock data, clearly labeled
│   ├── data/                  zip-centroids.csv - real ZIP code reference data (US Census)
│   ├── scripts/               buildZipTable.js - regenerates that file;
│   │                          seedMockData.js - fills an empty database with mock data
│   ├── tests/                 tests/mysql/ runs only against a throwaway MySQL server
│   ├── package.json
│   └── .env.example
├── docs/
│   ├── data-providers.md      Phase 2 investigation: sources, limits, licences
│   └── decisions.md           Architectural decision log
├── schema.sql                 The MySQL schema (the project owner's file)
├── .gitignore
├── DEVELOPMENT_PLAN.md
└── README.md
```

### Changes from the proposed structure

| Change | Why |
| ------ | --- |
| The repository root is this folder itself; there is no `grocery-app/` wrapper | The working folder was empty and is the git repository. A wrapper would only add a nesting level. Easy to change if a wrapper is preferred. |
| Added `backend/src/app.js` next to `server.js` | Separating "build the app" from "listen on a port" lets tests start the real app on a throwaway port. |
| Added `backend/src/config.js` | One place that reads and validates `process.env`, so a bad value fails at startup. |
| Added `backend/src/repositories/mock/` | Keeps the mock implementations visibly separate from the interface; a future `mysql/` folder sits beside it. |
| `backend/ingestion/` has `cli.js`, `config.js`, `http.js`, `logger.js` beyond the proposed files | `sync.js` and `scheduler.js` stay free of command-line and environment handling, so they can be tested directly; the HTTP client and logger are shared by every provider. |
| Added `backend/src/validators/` | Keeps the rules for each request (what a valid recipe body is) apart from the generic middleware that applies them. |
| `mobile/` uses Expo Router | The proposed `mobile/app/` folder is Expo Router's convention (file = screen). |
| Added `mobile/context/` and `mobile/tests/` | One provider holds the state every screen shares; the tests cover the pure helpers in `utils/`. |

---

## 4. API endpoints

| Endpoint                         | Phase | Status |
| -------------------------------- | ----- | ------ |
| `GET /api/health`                | 1     | Done   |
| `GET /api/products`              | 3     | Done   |
| `GET /api/products/:id`          | 3     | Done   |
| `GET /api/ingredients`           | 3     | Done   |
| `GET /api/recipes`               | 5     | Done   |
| `POST /api/recipes`              | 3     | Done   |
| `GET /api/recipes/:id`           | 3     | Done   |
| `PUT /api/recipes/:id`           | 5     | Done   |
| `DELETE /api/recipes/:id`        | later | Done   |
| `GET /api/stores`                | 4     | Done   |
| `GET /api/stores/nearby`         | 4     | Done   |
| `GET /api/stores/:id/inventory`  | 4     | Done   |
| `POST /api/recipes/:id/match`    | 4     | Done   |
| `GET /api/locations/zip/:zip`    | 5     | Done   |

`GET /api/recipes` and `PUT /api/recipes/:id` were added in Phase 5 for the Home screen's list
and the Recipe screen's edits. The repository interface gained `recipes.update(id, changes)`.

`POST /api/recipes/:id/match` takes a location, an optional radius (miles or km), a sort mode,
`includeOptional`, and `limit`.

The list endpoints accept optional filters: `ingredientId`, `category`, and `q` for products;
`category` and `q` for ingredients. They are not paged: the mock catalog is small, and paging
belongs in the database query, so it is left for database integration.

`POST /api/recipes` accepts either `text` or already-structured `ingredients`. Request and
response shapes are documented in `README.md`.

---

## 5. Phases

### Phase 1 - Project foundation ✅

- [x] Inspect the existing repository (it was empty; git initialized)
- [x] Initialize the Express backend (Express 5, ES modules)
- [x] Initialize the React Native Expo frontend (Expo SDK 58, JavaScript, Expo Router)
- [x] Establish the directory structure
- [x] Configure environment variables (`config.js`, `.env.example` for both apps)
- [x] Centralized error handling and consistent JSON response envelope
- [x] Implement `GET /api/health`
- [x] Create the repository interface and mock repositories
      (products, ingredients, stores, inventory, recipes) with labeled mock data
- [x] Backend tests: health endpoint, error handling, CORS, config, repositories (37 passing)
- [x] Verify frontend-to-backend communication (see below)

**How communication was verified.** Both servers were run and the Expo web build of the app
was loaded in headless Chromium:

| Scenario | Result |
| -------- | ------ |
| Backend running | App issued `GET http://localhost:3000/api/health` → 200 and rendered "Backend connected", environment, and `Data source: mock` |
| "Check again" pressed | A second request was sent and the card updated |
| Backend stopped | App rendered "Backend unreachable" with the URL tried and a hint; no crash |
| `EXPO_PUBLIC_API_URL` set to another address | App used the configured address |

Not verified in this environment: a native Android/iOS build or a physical phone via Expo Go
(no emulator or device available here). The request code is identical on all platforms; only
the backend address differs. See `README.md` for the address to use in each case.

### Phase 2 - External data investigation ✅

Goal: find out what real data is legitimately available, then build the ingestion pipeline
around what is actually true. Full findings: [docs/data-providers.md](docs/data-providers.md).

**Investigation**

- [x] Open Food Facts - reachable for single-product lookups; anonymous search is blocked;
      weak US package-size data; ODbL share-alike. Not used.
- [x] Open Prices - API did not respond; US coverage sparse; never indicates stock. Not used.
- [x] Grocery retailer APIs - Kroger is the only self-service one with per-store price and
      stock, and its terms forbid storing its data or comparing prices across retailers.
      Walmart requires business approval. Target has no public API. Instacart returns no data.
- [x] Public grocery datasets - USDA FoodData Central adopted (public domain, US catalog).
      BLS and USDA ERS price data are regional averages, not per store.
- [x] Retailer website scraping - checked twelve sites; none permits it. `cheerio` and
      `playwright` were therefore **not** installed.
- [x] For each: accessibility, authentication, rate limits, licence, storage permissions,
      store-level inventory, pricing, and coverage documented

**Outcome:** no source provides live per-store inventory that this project may store. The
working setup is a real product catalog (USDA) plus clearly labeled simulated inventory.

**Pipeline**

- [x] Normalized record shape (documented at the top of `ingestion/normalize.js`)
- [x] Provider adapter interface (documented in `ingestion/providers/index.js`)
- [x] HTTP client: rate limiting, retries with exponential backoff and jitter, `Retry-After`
      support, per-attempt timeout; never retries a refusal (401/403/404)
- [x] Barcode (UPC/EAN/GTIN) normalization with check-digit validation
- [x] Measurement unit normalization and package-size parsing (`src/utils/units.js`)
- [x] Duplicate detection (newest observation per product, store, and source)
- [x] First real provider: USDA FoodData Central (`usda-fdc`)
- [x] Simulated inventory provider (`simulated-inventory`), labeled on every record
- [x] `sync.js` (one run) and `scheduler.js` (node-cron, schedule per provider, no overlap)
- [x] Logging of runs, counts, rejected records, field issues, and failures
- [x] Records go to a mock repository in memory. Nothing is persisted.
- [x] Tests: 128 added (165 total) covering all of the above, including provider failures

**How it was verified**

| Check | Result |
| ----- | ------ |
| Automated tests | 165 passing |
| Real USDA data through the real adapter and pipeline | 54 captured live results: 54 valid barcodes, 54 brands, all 46 stated package sizes parsed |
| Simulated provider, end to end via `npm run ingest` | 70 records, all flagged simulated |
| Missing API key | USDA provider skipped with an explanatory message; run continues |
| Rate limit reached on the live API (HTTP 429) | Adapter stopped at once and reported it; no retry storm |
| Scheduler with the real cron library | A scheduled tick fired and the process shut down cleanly |
| Full live USDA run with a personal key (2026-12-15) | 225 real products fetched and saved, 0 rejected, 0 failed requests; 12 invalid barcodes blanked, 1 package size ("oz" with no number) unparsed |

The live run was first blocked because the shared demo key's allowance was used up by the
investigation itself; it was completed once the project owner added a personal key.

### Phase 3 - Recipe processing ✅

- [x] Unit utilities extended with recipe measures (tsp, tbsp, cup, pinch, dash) and a
      "portion" dimension for units whose size depends on the ingredient (clove, bulb, stick,
      sprig, stalk, slice, bunch, can, jar, package)
- [x] Recipe parser (deterministic): integers, decimals, fractions, mixed numbers, unicode
      fractions, ranges, number words; units in common spellings; preparation notes; optional
      items; unspecified quantities; container sizes ("1 (14.5 oz) can"); bullets, headings,
      and a trailing instructions section in pasted text
- [x] Parser boundary: one documented `ParsedIngredient` shape, which `POST /api/recipes`
      also accepts directly, so OCR or AI extraction can supply it later
- [x] Ingredient name normalization (case, accents, hyphens, plurals) and alias resolution
- [x] Ingredient-to-product matching through the product-to-ingredient link only; keyword-only
      matches are rejected and offered as suggestions instead
- [x] Product-to-ingredient link (`ingredientId`, one per product) added to the mock products
- [x] Package quantity calculation, including across units (cups → grams, cloves → bulbs)
      using per-ingredient conversion data, with estimates flagged where it cannot be done.
      Counts always round up so the shopper is never left short
- [x] Request validation middleware
- [x] Endpoints: products, ingredients, `POST /api/recipes`, `GET /api/recipes/:id`
- [x] Tests: 169 added (334 total)

Design decisions 20-30 in [docs/decisions.md](docs/decisions.md) explain the choices above.

**How it was verified**

| Check | Result |
| ----- | ------ |
| Automated tests | 334 passing |
| Tests detect real faults | Breaking the link filter failed 20 tests; breaking package rounding failed 9 |
| Full recipe through the real server (`npm start`, then `curl`) | Title, ingredients, matches, products, and package counts returned as expected |
| garlic vs. garlic powder, whole milk vs. 2% milk | Each resolves to its own ingredient and is offered only its own products |
| "milk" with no qualifier | Left unmatched, with whole milk and reduced-fat milk suggested |
| "Salt and freshly ground black pepper, to taste" | Split into salt and black pepper, each one estimated package |
| Ingestion after the unit changes | Simulated run: 85 records, no field issues (the garlic bulb's unit is now recognized) |

**Known limits of the parser** (left to the user's edits in Phase 5, or to a later extractor):

- one ingredient per line; "2 eggs, 1 cup flour" on one line is read as one ingredient;
- alternatives ("butter or margarine") stay in the name and will not resolve;
- "juice of 1 lemon" and "1 1/2-inch piece ginger" are not understood;
- a heading without a colon ("Sauce") is read as an ingredient with no quantity.

### Phase 4 - Store search and optimization ✅

- [x] Haversine distance utility
- [x] Geo search service: radius filter, sorted by distance, behind one function
      (`geoSearchService.findStoresNear`) so the filter can later be delegated to MySQL
- [x] Per-store basket: best product per ingredient, package counts, cost; lines for the same
      ingredient combined into one purchase
- [x] Coverage calculation; complete and partial baskets kept distinct in the response, with
      the reason each missing ingredient is missing
- [x] Inventory freshness classification (fresh / aging / stale / unknown), thresholds
      configurable
- [x] Ranking with four modes: cheapest, closest, coverage, balanced
- [x] Complete baskets rank ahead of partial ones; partial results returned when no store
      covers everything
- [x] Ranking takes a plain list of candidate baskets, reusable by a future multi-store
      optimizer
- [x] Endpoints: stores, `stores/nearby`, `stores/:id/inventory`, `recipes/:id/match`
- [x] Tests: 154 added (488 total), including stale, undated, and missing inventory

Design decisions 31-41 in [docs/decisions.md](docs/decisions.md) explain the choices above.

**How it was verified**

| Check | Result |
| ----- | ------ |
| Automated tests | 488 passing |
| Tests detect real faults | Removing "complete first" failed 4 tests; ignoring availability failed 2; doubling the search radius failed 5 |
| Recipe matched through the real server (`node src/server.js`, then `curl`) | Ranked stores with baskets, totals, coverage, and freshness returned as expected |
| Basket totals | Checked by hand against the mock prices for all five stores |
| Distances | Haversine checked against known city-to-city distances and the mock store offsets |
| Out-of-stock garlic bulbs at one store | Jarred garlic bought instead; garlic powder never offered |
| Stale store | Returned and labeled; first under `cheapest`, second under `balanced` |
| No store in range, or none with everything | Empty result, or partial baskets, with status 200 |

**Left open on purpose**

- Distances are straight-line. Driving distance or time would need a routing service.
- The balanced weights (40/30/20/10) are a judgment call, untested against real shoppers.
- List endpoints are not paged, and the store inventory listing looks up each product
  separately; both are for the database to do properly.

### Phase 5 - Mobile interface ✅

- [x] Navigation between screens (Expo Router stack: Home → Recipe → Find stores → Stores → Store)
- [x] Home: enter or paste a recipe, list previous recipes (image/document upload is future work)
- [x] Recipe: show parsed ingredients and whether each was found; add, remove, edit; pick a
      suggested match; continue to the search
- [x] Search configuration: location permission (`expo-location`), manual location entry
      (ZIP code, or coordinates), a demo-area shortcut while on mock data, radius, sort mode,
      optional ingredients
- [x] ZIP code lookup on the backend, `GET /api/locations/zip/:zip`, from a bundled Census
      table (added after the phase, at the owner's request; question 9)
- [x] Results: ranked stores with distance, coverage count and percentage, estimated total,
      missing ingredients, freshness; complete vs. partial clearly marked; re-sort in place
- [x] Store details: products, brands, prices, package sizes, packages required, availability,
      total; unavailable and optional ingredients listed separately
- [x] Loading, empty, and error states on every screen
- [x] Backend additions the screens needed: `GET /api/recipes`, `PUT /api/recipes/:id`, and
      `demoLocation` in `GET /api/health` (12 tests), then the ZIP lookup (20 tests); 520 total
- [x] Tests for the app's logic: 63, run with `npm test` in `mobile/`

**How it was verified**

| Check | Result |
| ----- | ------ |
| Backend tests | 520 passing |
| Mobile logic tests | 63 passing |
| Web build | Bundles without errors (`expo export --platform web`) |
| Whole flow in a real browser | The built app was driven by a headless Chromium against the real backend: enter a recipe, add / edit / remove lines, pick a suggestion, set a location three ways, search, re-sort, open complete and partial stores. All steps passed |
| Totals on screen | Match the API's: e.g. the stale store's Alfredo basket, $33.10, 9 of 9 |
| Failure cases in the browser | Backend unreachable (Home), failed save then retry (Recipe), slow save, server error then retry (Stores), no stores in range, nothing matchable, unknown recipe, location permission denied, invalid coordinates, missing search location |
| ZIP entry in the browser | From a cold start: empty and malformed ZIP refused without a request; unknown ZIP explained; failed lookup explained; 43215 (typed as ZIP+4, submitted with Enter) set the location and the search found the 4 mock stores; 10001 found none, with a hint |
| Screen sizes | 320 px wide: no sideways scrolling. 1280 px wide: content stays in a 720 px column |
| A fault found this way | The ingredient editor briefly showed the previously edited line's values, and input typed in that instant was mixed into them (editing 1 lb to 2 saved 12). Fixed; see decision 50 |

**Known limits**

- **Only the web build was run.** The app has not been run on iOS or Android. Nothing in it
  is web-specific, but native behavior (the permission dialog, the keyboard, the modal) is
  untested.
- **Manual location entry is a ZIP code or coordinates, not a street address.** A ZIP code
  gives one point for the whole area, so distances are measured from roughly its centre. A
  few ZIP codes (PO-box-only ones) are not in the table.
- **The screens have no automated tests.** The browser walkthrough was a one-off check, not a
  kept test suite. Whether to add one is a Phase 6 decision.
- **Recipes cannot be renamed** in the app. With mock data they are lost when the backend
  restarts; with MySQL they are kept. (Deleting was added on 2026-12-16.)
- **Search settings are remembered only until the app is closed.**

### Phase 6 - Testing

Tests are written alongside each phase; this phase closes gaps and adds end-to-end coverage.

- [ ] Recipe parsing edge cases
- [ ] Measurement conversions
- [ ] Product matching, including non-substitutes
- [ ] Package quantity calculations
- [ ] Geographic filtering
- [ ] Store ranking in every mode
- [ ] Stale and missing inventory
- [ ] External provider failures (timeouts, rate limits, malformed data)
- [ ] API-level test of the full recipe → match flow

### Database integration (built; not yet run against the owner's database)

- [x] Receive the schema from the project owner (`schema.sql`, 2026-12-15)
- [x] Receive the connection details (question 11; checked read-only, the tables are empty)
- [x] Implement MySQL repositories against the existing interface
      (`backend/src/repositories/mysql/`)
- [x] Move ingredient aliases, categories, and the approximate conversion figures out of the
      mock ingredients into a reference table in the application code
      (`backend/src/reference/ingredientReference.js`), since the schema does not store them
- [x] Select the implementation through configuration (`DATA_SOURCE`, default `mock`)
- [x] Fail at startup, with the reason, if the database cannot be reached or lacks a table
- [x] A seed script for an empty database (`npm run db:seed`; mock data, labeled)
- [ ] Run the application against the owner's database
- [ ] Point ingestion output at the database (it still keeps its records in memory; the
      schema has no table for raw ingestion records, so this means writing `Products` and
      `Inventory` rows)
- [ ] Consider delegating radius filtering to MySQL (every store is read and filtered in code,
      which is fine for a few hundred stores)

**How the tables map to the application**

| Table | Read as | Notes |
| ----- | ------- | ----- |
| `Ingredients` | ingredient | `name`, `description`. Aliases, category, conversions come from the reference table, by name |
| `Products` + `ProductIngredients` | product | `gtin` is returned as `upc`. The link table gives the product's ingredient; the application expects one per product (question 2). If a product has several links it is found under each ingredient, and listed with the lowest ingredient id |
| `Retailers` + `Stores` | store | Name is "retailer city"; address is `adress`, city, state, postal code |
| `Inventory` | inventory record | `last_checked` is the observation time. `availability`: only `out_of_stock` rules a product out; `unknown` is offered and labeled. A row with no price is never put in a basket |
| `Recipes` + `RecipeIngredients` | recipe | Written by the application. See the limits below |

**What the schema has no place for** (the full table is in `README.md`): lines that matched
no ingredient, a recipe's original text and skipped lines, the time of its last edit, the name
as written, the low end of a quantity range, a currency, and raw ingestion records. The first
three are kept in the server's memory until it restarts.

**Verification (2026-12-15)**, against a throwaway MySQL 8.4 server loaded from `schema.sql`:

| Check | Result |
| ----- | ------ |
| Backend tests without a database | 532 pass |
| Database tests (`npm run test:db`) | 45 pass |
| Same recipe matched over MySQL and over mock data, 4 sort orders, optional on and off | Identical baskets, totals, coverage, and order in all 8 |
| The app in a browser with the backend on MySQL | Recipe stored; "milk" reported with suggestions and stored once chosen; an edited amount (1 1/3 lb) kept; ZIP 43215 finds 4 stores, 2 complete; store details and totals shown; a far-away ZIP finds none |
| Server restarted | The recipe is still listed, opens, and can be searched |
| Wrong password, unknown database, nothing listening | The server prints the reason and does not start |
| A database that stops answering while the server runs | 503 `DATABASE_UNAVAILABLE` (API test) |

Not done: nothing was run against the owner's database, and no phone was involved.

### Future ideas (out of scope for now)

Recipe upload with OCR, AI-assisted extraction, multi-store optimization, route optimization,
minimizing leftover ingredients.

---

## 6. Questions for the project owner

None of the open items block Phase 6.

1. **Region and currency.** *Answered (2026-12-14): United States, USD.* Phase 2 investigates
   US retailer APIs and US coverage of the open datasets.
2. **Ingredient-to-product link.** *Answered (2026-12-14): the schema will link each product
   to the ingredient it satisfies.* Phase 3 matching will therefore use that link as its
   primary signal (names and aliases only resolve recipe text to an ingredient). Built in
   Phase 3; the mock products carry the link as `ingredientId`.
   *Answered (2026-12-15): the link is one-to-one from the product's side - each product
   links to exactly one ingredient* (an ingredient can still have many products).
   *Confirmed by the schema (2026-12-15):* products and ingredients are separate tables,
   joined by `ProductIngredients`. That table would also allow one product to link to several
   ingredients; the application handles it (see Database integration) but treats one as the
   norm.
3. **Identifier types.** The code treats ids as opaque strings. Numeric database ids are
   fine; the repositories convert at the boundary.
4. **How the app will be run during development.** *Answered (2026-12-14): the web build
   (`npx expo start`, then `w`) for now.* No extra network setup is needed: the backend's
   default CORS setting already allows it. Expo Go on a phone can be revisited at Phase 5,
   when location and real-device behavior start to matter (see `README.md`).
5. **USDA API key.** *Answered (2026-12-15): a personal key is in `backend/.env` as
   `FDC_API_KEY`* (git-ignored). The real catalog provider now runs; a full live run succeeded.
6. **Simulated inventory.** *Open, for confirmation.* Phase 2 found no source of real
   per-store inventory that may be stored (see `docs/data-providers.md`). The plan is to
   continue with a real catalog and simulated, labeled inventory. The alternatives, each
   with a catch, are listed at the end of that document.
7. **Licensing and the schema.** *For information.* USDA data is public domain. If Open Food
   Facts or Open Prices data is ever added, its licence (ODbL) is share-alike; keeping it in
   separate tables avoids entangling the rest of the database.
8. **Per-ingredient conversion data.** *Answered (2026-12-15): exact amounts are not needed;
   what matters is that the shopper gets at least what the recipe needs.* The schema
   therefore does not need densities or piece weights. Comparing "2 cups flour" or "3 cloves
   garlic" with a package sold by weight uses approximate figures kept by the application
   (today `conversions` in `backend/mocks/ingredients.js`; a reference table in the code once
   the database supplies the ingredients). Package counts always round up, and uncertain
   figures lean toward buying more.
9. **Entering a location by address or ZIP code.** *Answered (2026-12-15): ZIP code, for
   now.* Built as a lookup table bundled with the backend (US Census data), so it needs no
   key or outside service. Street addresses are not supported; they would need a geocoding
   service. *Still open:* whether you want the ZIP table to live in your database instead of
   a file once the database exists. It works as it is either way.
10. **Trying the app on a phone.** *Open; the owner will try it later (2026-12-15).* Everything so far was run as the web build
    (question 4). Running it in Expo Go on a phone would exercise the real permission dialog
    and keyboard. It needs the network setup described in `README.md`.
11. **Database connection details.** *Answered (2026-12-15): the `root` account of the local
    server.* The user name and password are in `backend/.env` (git-ignored). The connection
    was checked read-only: `grocery_db` has all eight tables, and all of them are empty, so
    `DATA_SOURCE` is still `mock` there. A dedicated account that can only read and write
    `grocery_db` would be safer than `root`, but either works. Note that the password in
    `docker-compose.yaml` is not the one the server accepts: MySQL only reads
    `MYSQL_ROOT_PASSWORD` the first time it creates its data volume.
12. **Recipe lines that match no ingredient.** *Open, for the owner to decide.* The app's
    "milk was not found - did you mean whole milk?" needs somewhere to keep a line that has no
    ingredient yet. `RecipeIngredients.ingredient_id` is `NOT NULL`, so such lines live only in
    the server's memory and are gone after a restart. Keeping them would take a schema change
    (for example, allowing the ingredient to be empty and storing the name as written). It is
    the owner's schema and the owner's call; the app works either way.
13. **Three column names.** *For information.* `Recipes.descriptoin`, `Retailers.retialer_id`,
    and `Stores.adress` look like misspellings. The application uses them exactly as they are.
    If they are renamed, three files need the new names: `storeRepository.js` and
    `recipeRepository.js` under `backend/src/repositories/mysql/` (the latter only in a
    comment), and `backend/scripts/seedMockData.js`; plus one database test.
