# Architectural decisions

A running log of significant decisions and the reasoning behind them. Newest at the bottom.

## Phase 1

### 1. Repositories are the only persistence boundary

Services receive a `repositories` object and call a small set of async methods documented in
`backend/src/repositories/index.js`. They never import a concrete implementation.

- All methods are async, although the in-memory versions could be synchronous, so that
  replacing them with database calls changes no caller.
- "Not found" is `null` or `[]`, never an exception. Turning that into a 404 is a service
  decision, not a storage one.
- Results are deep-copied, so code cannot accidentally depend on mutating shared in-memory
  objects - something a real database would never allow.
- Methods are added when a phase needs them, not in anticipation.

The mock data shapes are the application's working model, not a schema proposal. The MySQL
repositories will map whatever the real schema is onto these shapes.

### 2. Manual dependency wiring in `app.js`

`createApp({ config, repositories })` constructs services and controllers by passing
arguments. No container or framework: the whole object graph is readable in one file, and
tests can pass in their own configuration or repositories.

`app.js` (build the app) is separate from `server.js` (listen on a port) so tests can run
the real application on an OS-assigned port.

### 3. No `dotenv`; Node loads `.env` itself

`npm start` runs `node --env-file-if-exists=.env`, built into Node 22.9+. One less
dependency. `config.js` validates values and throws at startup on bad input.

### 4. Hand-written CORS middleware

The API needs an origin allow-list and preflight handling: about 20 lines. That did not
justify the `cors` package. CORS only matters for the Expo **web** build; native apps are
not subject to it. The default allows `http://localhost:8081` (Expo's dev server) rather
than `*`, so widening access is a deliberate choice.

### 5. Mock inventory timestamps are relative

`observedAt` values are computed as "N hours before process start" instead of fixed dates.
Fixed dates would all become stale over time and silently change how freshness logic
behaves. One store is deliberately 96 hours old to exercise stale-data handling.

### 6. Mock products are not linked to ingredients yet

Products carry a `category` but no reference to the generic ingredient they satisfy. How
that link works is the core design question of product matching (Phase 3) and depends on
whether the real database will model it, so it is deferred rather than guessed.

*Resolved in Phase 3: the project owner confirmed the link, and the mock products now carry
it. See decision 20.*

### 7. Expo Router, plus web support, in the mobile app

- **Expo Router**: the specified `mobile/app/` directory is its convention, and it gives
  file-based navigation without hand-written navigator setup. Only the root layout and
  Home screen exist so far; the rest of navigation is Phase 5.
- **`react-dom` and `react-native-web`**: these allow `npx expo start --web`. They are
  outside the literal scope of "mobile app" and were added because they made it possible
  to verify frontend-to-backend communication end to end in a browser without an emulator
  or phone. They can be removed later with no effect on the native app.

### 8. All mobile HTTP goes through `services/api.js`

One function, `apiRequest`, applies the base URL, a timeout, and envelope unwrapping, and
converts every failure (network, timeout, non-JSON, error envelope) into an `ApiError`.
Screens never call `fetch` directly, so error handling is uniform.

### 9. Dependencies added

| Package | Where | Why |
| ------- | ----- | --- |
| `express` | backend | Specified framework |
| `expo`, `react`, `react-native`, `expo-status-bar` | mobile | Expo template |
| `expo-router`, `expo-linking`, `expo-constants`, `@expo/log-box`, `@expo/metro-runtime`, `react-native-screens`, `react-native-safe-area-context` | mobile | Expo Router and its required peer dependencies |
| `react-dom`, `react-native-web` | mobile | Web build, used for verification (see 7) |

`expo-location` was added in Phase 5 (decision 52). For the Phase 2 packages, see
decision 19.

## Phase 2

### 10. Real catalog, simulated inventory

The investigation (`docs/data-providers.md`) found no source of live per-store inventory
that this project may store. The one self-service retailer API that has it forbids building
a database from its responses and comparing prices across retailers. Scraping is prohibited
or blocked everywhere checked.

So the pipeline has one real provider, for the product catalog, and one simulated provider
for store prices and stock. The alternative of quietly treating scraped or
restricted data as usable was never on the table.

### 11. USDA FoodData Central as the first real provider, not Open Food Facts

Open Food Facts was the expected first choice. Testing changed that:

- its search endpoint now refuses anonymous clients;
- its documented use is one request per real user scan, with bulk downloads for anything
  larger, which a scheduled job is;
- its US records frequently lacked a package size or gave the serving size instead;
- its licence is share-alike, which would attach conditions to the project's database.

USDA's data for the same products was complete, is searchable with a free key, and is in
the public domain.

### 12. Availability is never inferred

A record's availability is `in_stock`, `out_of_stock`, or `unknown`, and it is `unknown`
unless a source states otherwise. A catalog entry or a price observation is not evidence
that an item is on a shelf. The USDA adapter therefore always emits `unknown`, no price, and
no store. Normalization enforces the same default.

### 13. Simulated data is labeled on every record

Each normalized record carries `simulated: true | false` and a `source`. Simulated records
also carry no barcode, so they cannot be mistaken for, or merged with, a real product. The
label travels with the record into whatever store it ends up in, so simulated rows can
always be filtered out.

### 14. Bad fields are blanked; only unusable records are rejected

Normalization rejects a record only if it lacks a source, an identifier, a name, or a valid
timestamp. Any other invalid value (a barcode with a wrong check digit, an unknown unit) is
set to null and counted in the run summary. One bad field should not cost an otherwise good
record, but it should never pass through silently either.

### 15. Barcodes are normalized to one spelling

The same product arrives as a 12-, 13-, or 14-digit code depending on the source. Leading
zeros are stripped and the code is padded to the shortest standard length that fits (8, 13,
or 14 digits), after checking the check digit. This matches how Open Food Facts writes
codes, so the two would join directly if it is added later.

### 16. Duplicates are resolved within a source, never across sources

Two observations of the same product at the same store from the same source collapse to the
newest. Records from different sources are kept apart: whether sources agree is something
for the reader of the data to decide, not something to erase during ingestion.

### 17. The HTTP client does not retry refusals

Transient failures (timeouts, 429, 5xx) are retried with exponential backoff and jitter,
honoring `Retry-After`. A 401, 403, or 404 is an answer, not an obstacle, and is never
retried. The USDA adapter goes further and abandons its run on a rejected key or an
exhausted rate limit rather than sending requests it knows will be refused.

API keys are sent in a header, not the URL, so they cannot leak into logs or error messages.

### 18. Ingestion structure

- `cli.js` is the only file that reads the environment and the command line; `sync.js` and
  `scheduler.js` take everything as arguments, which is what makes them testable without a
  network or a clock.
- Providers return raw records and do no validation, so every provider gets identical
  normalization and duplicate handling from the pipeline.
- Unit handling lives in `src/utils/units.js`, not in `ingestion/`, because recipe parsing
  (Phase 3) needs the same definitions. There is one unit table for the whole backend.
- The mock repository for ingested records holds them in memory only.

### 19. Dependencies added in Phase 2

| Package | Where | Why |
| ------- | ----- | --- |
| `node-cron` | backend | Specified for scheduled refreshes |

Deliberately not added: `cheerio` and `playwright`. They are for scraping, and no site
permits it.

## Phase 3

### 20. Matching is two steps, and the second one is only the link

```text
recipe text --(names and aliases)--> ingredient --(product.ingredientId)--> products
```

A product is offered for a recipe line only because it is linked to the ingredient the line
resolved to. Product names are never compared with recipe text. This is what makes "garlic"
exclude "Garlic Powder": the powder links to a different ingredient. No list of banned
keyword combinations exists or is needed.

Each product links to exactly one ingredient, as confirmed by the project owner. Which
products count as the same ingredient is therefore a data decision: in the mock data jarred
minced garlic is linked to garlic, and moving it would need no code change.

### 21. Recipe names resolve as whole names only

A recipe name resolves when, after normalization (case, accents, hyphens, plurals), it equals
an ingredient's name or one of its aliases. Sharing a word is not enough: "milk" does not
resolve to "whole milk", because the recipe did not say which milk.

A line that does not resolve is returned as `unmatched` together with look-alike ingredients
as `suggestions`. Those are for a person to pick from (Phase 5) and are never applied by the
server. A name claimed by two ingredients is `ambiguous` and resolves to neither.

Two narrow fallbacks exist, both of which ask the catalog rather than assume:

- **Descriptive words in front of the name** ("large eggs", "chopped onion") are removed one
  at a time, but only after the full name failed to resolve. A catalog that lists "crushed
  tomatoes" as its own ingredient therefore keeps it separate from "tomato". "Ground" and
  "dried" are never removed, because they change what the product is.
- **"Salt and pepper to taste"** is split into two lines only when the line has no quantity
  and every part resolves by itself. "Macaroni and cheese" stays one unmatched line.

### 22. The parser does not decide what an ingredient is

The parser separates amount, unit, name, and preparation using grammar alone: text after a
comma, a participle after the name ("2 eggs beaten"), an adverb before one ("finely chopped
parsley"). A bare participle before the name ("chopped onion", "crushed tomatoes") is left in
the name, because only the catalog can tell a preparation from a product. See decision 21.

It is deterministic: no model, no network, the same output for the same input.

### 23. One shape between extraction and everything else

Everything after parsing consumes only the `ParsedIngredient` shape documented at the top of
`services/recipeParser.js`. `POST /api/recipes` accepts that shape directly as `ingredients`,
as an alternative to `text`. That is the boundary the plan asked for: an OCR pipeline or an
AI-assisted extractor produces the same objects and enters through the same door, with the
same validation, and nothing downstream changes.

It also serves the app sooner than that: after the user edits a parsed line or picks an
ingredient for an unmatched one, the app sends the lines back in this form. No separate
"update recipe" endpoint was added; none is in the plan, and the mock recipe store would not
make one meaningful yet.

### 24. Four unit dimensions; portion units need the ingredient

Mass and volume units convert among themselves. `each` is a count. Units such as clove, bulb,
stick, and can form a fourth dimension, "portion", whose members convert only to themselves:
how many cloves are in a bulb depends on what they are cloves of.

Crossing dimensions (cups of flour to grams, cloves to a bulb, "2 chicken breasts" to grams)
uses per-ingredient data, `conversions: { gramsPerMl, gramsPerUnit }`, with grams as the
common ground. The mock ingredients carry approximate kitchen values. The project owner has
confirmed that exact figures are not needed and the database will not be asked to hold them
(plan, question 8), so at database integration these approximate values move into a reference
table in the application code. An ingredient with no figure still works, as an estimate
(decision 25).

### 25. A product is never dropped for arithmetic reasons

When the packages needed cannot be calculated - the recipe gave no quantity, the package size
is unknown, or the units cannot be related - the product is still returned, with
`purchase.packages: 1`, `estimated: true`, and the reason in `basis`. Excluding it would make
an ingredient look unavailable when only the arithmetic was missing; presenting a guess as a
calculation would be worse. The flag lets Phase 4 and the app treat such costs as estimates.

### 26. Never short: package counts always cover the recipe

The project owner's rule (2026-12-15): amounts do not need to be exact, but the shopper must
end up with at least what the recipe needs. Package counts therefore always round up.

The single allowance is for how labels are printed. A quart carton holds four cups
(946.35 ml) and is labeled "946 ml"; a gallon is labeled "3.78 l". That is the same amount
with fewer digits, so a difference of up to 0.5% of a package is treated as label rounding
and does not cost a second carton. Anything larger is a real shortfall: a 450 g pack does not
cover a recipe's pound, and two are counted. (The first version of this rule allowed 2%,
which would have let that case through; it was tightened to match the owner's rule.)

The same rule settles where conversion figures come from (decision 24): the database does
not need to store exact densities or piece weights. Approximate figures kept by the
application are enough, provided that where a figure is uncertain it leans toward buying
more rather than less.

### 27. Ranges shop for the upper end

"2-3 cloves" is stored with both ends and package counts use the higher one, so the shopper
is not left short.

### 28. Candidate products are computed on read, not stored

A stored recipe holds its parsed lines and, per line, the id of the ingredient it resolved to.
Products and package counts are looked up each time the recipe is read, so they follow the
catalog as it changes. If a stored ingredient has left the catalog, the line's name is
resolved again.

### 29. Hand-written validation

`middleware/validate.js` runs plain validator functions from `src/validators/` and puts the
cleaned result on `req.validated`; controllers read only from there. All problems are
reported at once, each with the path of the field concerned. The inputs are few and simple,
so a schema library was not justified.

Search filters (`q`) match word beginnings in normalized form rather than raw substrings.
The substring version found "parmigiano r**egg**iano" for "egg"; a test caught it.

### 30. Mock data added, and one ingestion change

- Every mock product gained `ingredientId`; every mock ingredient gained `conversions`.
- New ingredients: garlic powder and reduced-fat milk (so the two keyword-trap products have
  something to link to), plus salt, black pepper, and egg, with one product each, to exercise
  unspecified quantities and counts. No mock store stocks the three new products yet; that is
  a Phase 4 decision.
- Free-text package sizes from providers ignore container words ("1 can (15 oz)" is 15 oz),
  which became necessary once "can" and "stick" were known units.

No dependencies were added in Phase 3.

## Phase 4

### 31. Complete baskets always rank first

In every mode, a store that can supply every required ingredient ranks ahead of one that
cannot. The point of the application is one trip for one recipe; a cheaper basket that is
missing the cream is a different, worse answer, not a better price.

Partial baskets are still returned, below the complete ones, and they are all there is when
no store in range has everything. Among partial baskets, "cheapest" compares coverage before
cost, because a partial total is low for the wrong reason.

A store with none of the ingredients is left out of the results and only counted in the
summary.

### 32. Unidentified recipe lines are outside the baskets, and reported

A line the catalog could not identify ("1 cup milk", decision 21) cannot be looked for in any
store. Counting it as missing would make every store partial by the same amount and say
nothing about the stores. So such lines are excluded from coverage and listed in
`recipe.unmatched`, with their suggestions, for the app to put in front of the user.

"Complete" therefore means: complete for everything the catalog recognizes. The app must show
the unmatched list next to the results, or that word would mislead. A recipe with no
recognized required ingredient at all is refused with 422.

### 33. Optional ingredients never count for or against a store

They are left out of coverage and out of the total, and listed separately with their own
subtotal. Otherwise a store would look more expensive for stocking the garnish, or
incomplete for lacking it. `includeOptional: true` makes them ordinary required ingredients
for shoppers who want everything.

### 34. One purchase per ingredient

Lines for the same ingredient are combined before packages are counted: "2 tbsp butter" and
"1 stick butter" need one package between them, not one each. Their amounts are converted to
the package's unit and added, then rounded up once.

### 35. Choosing the product within a store

For each ingredient, a store's candidates are the linked products it lists as available, at a
usable price, with enough stock when a count is reported. An unreported count is not zero.
Among those, a calculated package count beats an estimated one; then the lowest cost for the
whole line wins, which is not always the cheapest package (one large carton can beat two
small ones).

If the first choice is out of stock, another product linked to the same ingredient is used:
jarred garlic where the bulbs are gone. Why an ingredient is missing is reported as
`not_carried`, `out_of_stock`, or `insufficient_stock`.

### 36. Stale data is used, labeled, and only mildly penalized

Every price carries the age of its observation: fresh (up to 24 h), aging (up to 72 h), stale
(older), or unknown (no usable timestamp). The thresholds are configuration.

Old observations still count. That a store sold pasta four days ago is strong evidence that
it sells pasta today, and dropping the store would be a worse error than showing a price that
may have moved. Instead:

- each item and each basket is labeled, so the app can warn;
- balanced mode trusts older prices less (10% of the score);
- every mode uses freshness to break ties.

"Cheapest" does not re-order on freshness: asked for the lowest total, it returns the lowest
total, with the label carrying the warning. In the mock data this is visible: the stale store
is first under `cheapest` and second under `balanced`.

A timestamp in the future is "unknown", not "fresh", beyond a five-minute allowance for
clock differences.

### 37. The balanced score

`score = 40% coverage + 30% cost + 20% distance + 10% freshness`, each part between 0 and 1,
returned with the result so the ranking can be explained rather than taken on trust.

- **Cost** compares like with like: the cheapest price found among the candidates for each
  ingredient the store covers, added up, divided by the store's total. A store is therefore
  not rewarded for lacking the expensive ingredients.
- **Distance** is 1 at the shopper's location and 0 at the edge of the search radius.

The weights are a starting point chosen by judgment, not measured from user behavior. They
live in one constant (`BALANCED_WEIGHTS`).

### 38. Ranking takes a plain list of candidates

`rankBaskets()` reads a handful of fields (complete, coverage, total, distance, freshness,
items) and nothing about stores. A future multi-store optimizer can hand it candidates that
each combine several stores and reuse the ordering unchanged.

### 39. Distance is straight-line, in one replaceable function

Distances use the haversine formula: as the crow flies, not by road. That is enough to order
stores; it understates real travel. All radius searching goes through
`geoSearchService.findStoresNear()`, which today measures every store in memory and can
later hand the question to MySQL without any caller changing.

The API accepts a radius in miles or kilometres (default 10 miles, the project being US-based)
and returns distances in both.

### 40. Money is summed in cents

Prices are converted to whole cents before multiplying and adding, so totals carry no
floating-point residue (ten items at 0.10 come to exactly 1.00).

### 41. Mock inventory added

Salt, black pepper, and eggs are now stocked by some mock stores: all three at stores 1, 2,
and 5; salt and pepper at stores 3 and 4. For a typical pasta recipe this gives one complete,
close, fresh, expensive store; one complete but stale and cheaper; two partial; and one
cheapest of all but outside the default radius.

No dependencies were added in Phase 4.

---

## Phase 5

### 42. Three backend additions for the app

The screens needed three things the API did not have:

- `GET /api/recipes` for the list of previous recipes (anticipated in the plan).
- `PUT /api/recipes/:id` so an edited recipe replaces the stored one and is matched again.
  Without it the app would have had to create a new recipe for every edit, filling the list
  with near-duplicates. It replaces all the lines at once rather than patching one, because
  the server re-resolves every line anyway and a whole-list replace has no ordering or
  concurrency rules to get wrong.
- `demoLocation` in `GET /api/health`, present only with mock data. The mock stores sit
  around one invented point; a developer's real location is nowhere near it. The app offers
  "Use the demo area" when the backend reports one, so the button disappears by itself when
  real data arrives.

### 43. Edits are saved as they are made

On the Recipe screen each change (edit, add, remove, pick a suggestion) is sent to the server
at once, and the server's answer replaces what is shown. There is no Save button and no
"unsaved changes" to lose by pressing Back. The other benefit is feedback: rename "milk" to
"whole milk" and the line shows straight away that it matched and how many products exist.
The plan's "confirm" step is pressing **Find stores**.

While a save is in flight, further edits are disabled, so two saves cannot overtake each
other. If a save fails, the change stays on screen under a notice with **Try again**, and the
search is disabled until it is saved. The last remaining line cannot be removed, because the
API requires at least one.

### 44. The app never matches ingredients itself

Only the backend decides which catalog ingredient a line is. The app shows the result and the
suggestions it was given. When the user picks a suggestion, the app sends that ingredient's
id with the line; otherwise it sends the name and lets the server match it as before. One
matcher means the Recipe screen and the store search can never disagree.

### 45. The search travels in the address

The Stores and Store screens take the location, radius, and sort order as route parameters
rather than from shared state. So in the web build a results page can be reloaded or
bookmarked, re-sorting is just a parameter change, and the Store screen can be opened on its
own. Both screens show the same search, so the latest answer is kept in memory and opening a
store does not repeat the request.

### 46. Location: asked for late, used once

The permission prompt appears only when the user presses **Use my current location**, never
on launch. The app asks for city-block accuracy (enough for "within 10 miles", faster, and
lighter on the battery) and only while in use; background location is switched off in
`app.json`. The coordinates go to this project's backend for that search and are not stored
anywhere. If permission is refused or no position comes back, the screen says so and the
other two ways of setting a location remain.

### 47. Manual location: a ZIP code, from a table on the backend

The plan calls for manual location entry. It began as a typed latitude and longitude, because
turning an address or ZIP code into coordinates needs a geocoder and that choice was the
owner's. The owner chose ZIP codes (2026-12-15).

ZIP codes are looked up in a file bundled with the backend: the US Census Bureau's list of
ZIP code areas with one point inside each (public domain, 33,791 rows, under 1 MB). Compared
with calling a geocoding service:

- nothing the user types leaves this project's backend;
- no API key, account, usage limit, or cost;
- it cannot fail during a demo because someone else's service is down;
- it works in the web build, which the phone's built-in geocoder does not.

What it gives up: street addresses, and a few ZIP codes used only for PO boxes or single
organizations, which the Census list leaves out (the app says "not found" for those). A ZIP
code is also only one point for a whole area, so distances are measured from about its
centre; for "stores within 10 miles" that is good enough.

The file is reference data, not part of the owner's database and not a schema proposal: it is
read by `utils/zipTable.js`, behind `locationService`, and could be replaced by a database
table or a geocoding service without the endpoint or the app changing. It is real data, so
it is not labeled as mock. `scripts/buildZipTable.js` rebuilds it from a newer Census file.

Coordinate entry stays available behind "Enter coordinates instead". While the backend serves
mock data, the health check reports the ZIP code the mock stores surround (43215), and the
app shows it next to the ZIP box.

### 48. Mock data is labeled on screen

Wherever stores or prices appear while the backend reports `dataSource: "mock"`, a "Demo
data" notice says they are made up. This extends the rule that mock data is always labeled to
the place a person is most likely to mistake it for real.

### 49. No state or data-fetching library

Screen state is ordinary React state. One small provider (`context/AppProvider.js`) holds the
two things every screen shares: the backend health check and the last search settings. Data
loading is one hook, `useAsyncData`, about fifty lines: it loads, reloads, and discards an
answer that arrives after a newer request. A library would add a dependency to do the same
for five screens.

### 50. Each opening of the editor is a new form

The ingredient editor first kept one form and refilled it whenever a line was opened. Driving
the app in a browser showed the flaw: for one render the form still held the previous line's
values, and input typed in that instant was mixed into them (changing "1" to "2" saved "12").
The form is now created per line, with that line's values as its starting state, so there is
nothing to refill. The Recipe screen had the same shape of problem (a list filled in one
render after the data arrived) and was changed to derive the list from the loaded recipe.

### 51. What is tested, and how

The app's logic lives in pure functions under `mobile/utils/` (reading "1 1/2" as an amount,
formatting money and distances, search settings, the editable copy of a recipe, error
messages) and has 59 tests run by Node's built-in runner, the same tool the backend uses. The
`npm test` script passes `--disable-warning=MODULE_TYPELESS_PACKAGE_JSON`: the alternative,
marking the whole app as an ES module package, could change how Expo's tooling loads its own
configuration files.

The screens were checked by building the web app and driving it in a headless browser against
the real backend, including failures (see the plan). That was a one-off check; the scripts
are not part of the project, because keeping them would add a browser-automation dependency.
Whether to add automated screen tests is left for Phase 6.

### 52. Dependency added

| Package | Where | Why |
| ------- | ----- | --- |
| `expo-location` | mobile | Asking for and reading the device's location, on phones and in the browser. Planned since Phase 1 (decision 9). Installed with `npx expo install`, which picks the version matching the Expo SDK. |


## Database integration

The schema (`schema.sql`) is the project owner's. Everything below is about fitting the
application to it as it stands; nothing here changes it.

### 53. The data source is chosen by configuration, and mock stays the default

`DATA_SOURCE=mysql` makes `createRepositories()` return MySQL-backed repositories; anything
else returns the mock ones. Nothing above the repositories knows which it has, which is what
decision 1 was for: no service, controller, route, or screen changed to make this work, apart
from passing one new field through to the app (decision 58).

Mock is the default so that a fresh checkout, the tests, and a demo all work with no database
running. With `mysql`, the server checks at startup that the database answers and has the
eight tables, and refuses to start if not: a wrong password is one clear line at startup, not
a 500 on every request. If the database goes away later, requests get 503
`DATABASE_UNAVAILABLE`, which the app explains.

### 54. Hand-written SQL through one small helper, no ORM

All SQL is in `backend/src/repositories/mysql/`, one file per repository. Each maps rows to
the shapes the application already used, so the column names (including the three that look
misspelled) appear in those files and nowhere else. `db.js` is the only place a connection is
opened; it offers `query` and `transaction` and nothing more.

Values always go to the driver as `?` parameters. Ids deserve a note: the application treats
them as opaque strings, and MySQL would happily compare the text `12abc` to an integer column
as 12. So an id is checked to be a whole positive number before any query, and anything else
is "not found" without touching the database.

An ORM would have meant describing the owner's schema a second time in code and keeping the
two in step. Eight tables do not need it.

### 55. What the application knows about an ingredient lives in code

The `Ingredients` table holds a name and a description. The application also needs the other
names a recipe may use ("flour"), a category, and the approximate figures for comparing cups
with grams. These moved from the mock data into
`backend/src/reference/ingredientReference.js`, looked up by ingredient name in normalized
form, so "Whole Milk" in the database finds the entry for "whole milk". This was the plan
since question 8.

An ingredient in the database that the file does not list is still usable: it matches by its
own name, and amounts that need a conversion are flagged as estimates, as they always were.
The mock ingredients are now built from the same file, so both data sources agree.

The cost is that adding an alias means editing code, not data. If the schema ever grows an
alias table, only `ingredientRepository.js` changes.

### 56. Recipe lines the tables cannot hold are kept in memory

`RecipeIngredients.ingredient_id` is `NOT NULL`. A line the catalog could not identify
("milk") therefore has no row to go in, yet reporting exactly those lines, with suggestions,
is one of the things the app is for.

The choices were to drop such lines on save (they would vanish from the screen the moment
they were typed), to create an ingredient for every unknown name (filling the owner's
`Ingredients` table with typos), to hide them in an unrelated text column, or to keep them
outside the database. They are kept in the server's memory, each with its position in the
recipe, and put back in place when the recipe is read. The same goes for the recipe's
original text, its skipped lines, and its last-edit time, for which there are no columns.

So within one run of the server a recipe behaves exactly as it does on mock data. After a
restart, what the tables hold comes back and the rest does not. That is a real limit, stated
in the README, and lifting it is a schema decision for the owner (question 12).

Memory is updated only after the database transaction commits, so a failed save leaves both
unchanged.

### 57. A stored line is the ingredient, with the amount to shop for

A row has an ingredient, a quantity, a unit, notes, and an optional flag. It has no place for
the name as written or for a range. So "2-3 cloves fresh garlic" is stored as garlic, 3,
clove: the upper end, because that is the amount the application shops for (decision 27). It reads back as "3 cloves garlic".

A line read from the tables is reported as an explicitly chosen ingredient, so the app sends
the link back on the next save instead of re-matching the name. A recipe typed straight into
the database by hand is read the same way.

Replacing a recipe's lines deletes its rows and inserts the new ones in one transaction; a
failure part-way rolls back to the old lines.

### 58. Only `out_of_stock` rules a product out

`Inventory.availability` has four values and defaults to `unknown`. Treating `unknown` as
unavailable would empty every store whose rows were loaded without a stock status, which is
the likeliest way for rows to be loaded. Treating it as in stock would claim something nobody
checked. So an `unknown` product is offered, the status travels with it through the API, and
the app says "Stock not confirmed" where it would have said "In stock". `low_stock` is offered
and labeled too. A row with no price is never put in a basket.

This is the same stance as stale prices (decision 36): use what there is, and say what it is.

### 59. Things the schema leaves out, and the stand-ins

- **Store name.** A store is "retailer city" ("Kroger Columbus"). Two stores of one retailer
  in one city share a name; the address under it tells them apart.
- **Product category.** A product takes its ingredient's category from the reference table.
- **Currency.** US dollars, per question 1.
- **Dates.** `DATETIME` has no time zone. Values are read and written as UTC, which is what
  `CURRENT_TIMESTAMP` gives on a MySQL server left at its default, as the official Docker
  image is. A server set to another zone would make new recipes appear hours off.
- **`Recipes.descriptoin`, `instructions`, `servings`.** Left `NULL`; the app does not ask
  for them.

### 60. Connecting to MySQL 8.4

Accounts on MySQL 8.4 use `caching_sha2_password`, which only sends a password over TLS or
encrypted with the server's public key. The driver will not fetch that key over a plain
connection by default, because someone between the two machines could substitute their own.
For a database on the same machine there is nobody in between, so fetching the key is allowed
when the host is `127.0.0.1`, `localhost`, or `::1`, and only then. A database anywhere else
needs `DB_SSL=true`, which also verifies the server's certificate.

### 61. Ingestion still writes to memory

The ingestion pipeline's output is normalized product-and-price records. The schema has no
table for those as such; storing them means writing `Products`, `ProductIngredients`, and
`Inventory` rows, with decisions about which ingredient a fetched product belongs to. That is
its own piece of work and was not needed to connect the app to the database, so the pipeline
is unchanged.

### 62. A seed script, and tests against a throwaway server

An empty database gives the app nothing to show, so `npm run db:seed` loads the mock data
into one. It is deliberately timid: it checks that every table it writes is empty, inserts in
one transaction, and never updates or deletes. What it inserts is mock data and says so
(invented names; inventory `source` is `mock`).

The MySQL repositories are tested against a real server, because a stand-in for the driver
would only prove the code matches the stand-in. Those tests drop and recreate tables, so they
are fenced in: they run only when `TEST_DB_USER` is set, only against a database whose name
ends in `_test`, and they build the tables from `schema.sql`. The central test runs one recipe
through the API over MySQL and over mock data and requires the same baskets, totals, and
order from both.

During development they ran against a separate, temporary MySQL container, not the owner's.

### 63. Dependency added

| Package | Where | Why |
| ------- | ----- | --- |
| `mysql2` | backend | The MySQL driver: connection pooling, parameterized queries, promises. There is no way to talk to MySQL without a driver, and this is the maintained one for Node. |

## Restyle: dark, PlayStation-era

Asked for by the project owner on 2026-12-15: "a PSX dithered style with a dark mode".

### 64. One dark look, set in one file

The app was already styled from `mobile/utils/theme.js`, so the restyle is mostly that file:
a dark palette, square corners, two-pixel beveled edges (light from the top left), larger type
sizes for a pixel font, and hard one-pixel text shadows on titles. Dark is the app's only
look; there is no light version and no switch, because none was asked for. Adding one later
means a second palette in the same file.

Text colors were kept readable on purpose: body and muted text are at least 5:1 against the
panels, and status still never depends on color alone (the words "Matched", "Partial", "Has
everything" are unchanged).

### 65. Dithering is real ordered dithering, generated by a script

A PlayStation faked colors it could not show by dithering with a small fixed matrix, and that
pattern is what makes the look recognizable. `mobile/scripts/buildDither.js` produces the same
thing: for each pattern, a 4x4 Bayer matrix decides which pixels get the color as a gradient
fades out. It writes small tiling PNGs with only Node's built-in zlib, so it adds no
dependency, and it reads its colors from the theme, so a palette change is one command.

The patterns are used in four places: the navigation bar's color fading into the background at
the top of every screen, a lit top edge on panels, the highlight and shadow on filled buttons,
and the see-through layer behind the ingredient dialog (a stipple, not a smooth tint).

They are images, not a smooth gradient with an effect on top, because React Native has no
built-in gradient and a gradient library would have been a dependency for something a 100-byte
tile does. Phones tile an image at its own size, so each pattern has a file per screen
density; the web build scales one tiny image up without smoothing. That is why `Dither` has a
separate web version. Only the web version has been seen running.

### 66. A pixel font, with one weight

VT323 is a terminal-style pixel font under the SIL Open Font License, which allows bundling;
its licence file ships beside it. It is loaded at startup and nothing is drawn until it is
ready, so text never appears in the system font and then jumps. If loading fails the app
opens anyway in the system font.

The font has a single weight. A browser asked for bold fakes it by smearing the pixels, which
looked bad in screenshots, so the shared `Text` component forces the regular weight and
emphasis is carried by color (amounts and prices in amber, labels in capitals).

`Text` exists because React Native has no app-wide default font: every piece of text has to
be given the font, and one component is the way to do that once.

### 67. The on/off switch is drawn by the app

The platform switch is a rounded, animated control that cannot be made square. `Toggle` is a
small replacement with the same props and the same accessibility role ("switch", checked or
not), drawn as a sunken slot with a block that sits left or right.

### 68. Dependency added

| Package | Where | Why |
| ------- | ----- | --- |
| `expo-font` | mobile | Loads the bundled pixel font on phones and in the browser. Installed with `npx expo install`, which picks the version matching the Expo SDK. |

### 69. Deleting a recipe

`DELETE /api/recipes/:id` removes the `Recipes` row; the schema's `ON DELETE CASCADE` removes
its `RecipeIngredients` rows, so no schema change was needed. There is no undo, so the Home
screen asks first. It asks inside the list row, because React Native's `Alert` dialog does
nothing in the web build. If the server says the recipe is already gone, the app treats that
as success and refreshes the list.
