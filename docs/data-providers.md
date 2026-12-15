# Data provider investigation

Phase 2 findings on where real grocery data could legitimately come from.
Investigated on **2026-12-14**. Terms and limits change: re-check a provider's own pages
before depending on it.

## How to read this document

Each finding is marked with how it was established:

- **Tested** - a live request was made during this investigation and the result observed.
- **Read** - taken from the provider's own documentation or terms, at the URL given.
- **Reported** - from a third party or a search excerpt; not confirmed at the source.

Nothing here is legal advice. Where a licence or terms question matters to the project,
read the linked source yourself.

## Summary

| Source | Real product data | Store-level price | Store-level stock | May be stored in our database | Status |
| ------ | :---: | :---: | :---: | :---: | ------ |
| USDA FoodData Central | Yes (US) | No | No | Yes (public domain) | **Adopted** - first provider |
| Open Food Facts | Yes (weak for US) | No | No | Yes, with share-alike duties | Not used; see below |
| Open Prices | Via Open Food Facts | Crowd-sourced, sparse | No | Yes, with share-alike duties | Not used; API unreachable |
| Kroger API | Yes | Yes | Coarse | **No** - terms forbid it | Not usable for ingestion |
| Walmart APIs | Yes | Approval required | Approval required | Restricted | Not available to this project |
| Instacart Developer Platform | No | No | No | n/a | Not a data source |
| Target | - | - | - | - | No public API |
| BLS / USDA ERS price data | No | Regional averages only | No | Yes | Not useful per store |
| Retailer website scraping | - | - | - | **No** | Not permitted anywhere checked |

### The three conclusions that matter

1. **No source gives this project live, per-store inventory that it may store.** The one
   self-service API that has it (Kroger) forbids building a database from its responses and
   forbids comparing its prices with other retailers', which is this application's purpose.
2. **Real product catalog data is available and unrestricted** from USDA FoodData Central:
   barcode, name, brand, category, and package size for US packaged foods.
3. **Scraping is not an option.** Every retailer checked either prohibits it in its terms or
   blocks automated requests. Cheerio and Playwright are therefore not installed.

So the development setup is: **real catalog data (USDA) plus clearly labeled simulated
inventory and prices.** Options for going further are at the end of this document.

---

## USDA FoodData Central - Branded Foods (adopted)

Label data for packaged foods, submitted by manufacturers.
Adapter: `backend/ingestion/providers/usdaFoodDataCentral.js`.

| Question | Finding | Basis |
| -------- | ------- | ----- |
| Accessibility | Open to anyone. Search endpoint `GET https://api.nal.usda.gov/fdc/v1/foods/search`. | Tested |
| Authentication | A free api.data.gov key on every request. Accepted in the `X-Api-Key` header, which keeps it out of URLs and logs. Sign up: <https://fdc.nal.usda.gov/api-key-signup> | Read; header use Tested |
| Rate limits | 1,000 requests/hour per IP; exceeding it blocks the key for an hour (HTTP 429). Usage is reported in `X-RateLimit-Limit` / `X-RateLimit-Remaining` headers. The shared `DEMO_KEY` is far more restricted. | Read; 429 behavior Tested |
| Licence | Public domain, CC0 1.0. "No permission is needed for their use, but we request that users list FoodData Central as the source of the data." | Read |
| Storage / retention | Unrestricted. Keys must not be published: keys found in public repositories are deactivated. | Read |
| Store-specific inventory | None. | Read |
| Pricing | None. | Read |
| Coverage | United States (plus some New Zealand entries, which the adapter filters out). | Read; Tested |
| Bulk alternative | Full CSV/JSON downloads, updated about twice a year: <https://fdc.nal.usda.gov/download-datasets/> | Read |

Source for the "Read" rows: <https://fdc.nal.usda.gov/api-guide/>

**Attributes used:** `fdcId` (external id), `gtinUpc`, `description` (name), `brandName` /
`brandOwner`, `foodCategory`, `packageWeight`, `marketCountry`, `publishedDate`.

**Observed in testing:**

- Package sizes are clean and usually given several ways, e.g. `16 fl oz/1 PT/473 mL`,
  `5 lbs/2.27 kg`. The pipeline keeps the metric part.
- Barcodes arrive with inconsistent zero padding (12, 13, or 14 digits for the same kind of
  code). Normalization makes them comparable.
- Text is mostly upper case (`HEAVY WHIPPING CREAM`); the adapter converts it to title case.
- The same barcode can appear more than once: USDA publishes an update as a new entry. The
  adapter keeps the most recently published one.
- Search relevance is loose: a search for "garlic" also returns garlic-flavored canned meat.
  Deciding which products actually satisfy an ingredient is Phase 3's job, not ingestion's.
- A search with the shared `DEMO_KEY` stopped working after a handful of requests. A
  personal key is needed for real use.
- Of 54 real results run through the adapter and pipeline, all 54 produced a valid barcode
  and a brand, and all 46 package sizes the source stated were parsed correctly. The other 8
  had no package size at the source.

**Requested attribution:** "U.S. Department of Agriculture, Agricultural Research Service.
FoodData Central, 2019. fdc.nal.usda.gov."

---

## Open Food Facts (not used)

A crowd-sourced, worldwide product database.

| Question | Finding | Basis |
| -------- | ------- | ----- |
| Accessibility | Reading one product by barcode works without an account: `GET https://world.openfoodfacts.org/api/v2/product/{barcode}.json` | Tested |
| Search | **Blocked for anonymous clients.** The search endpoint returned HTTP 503 with the message "Due to heavy abuse by LLMs and scrapers, this page is only accessible to logged-in users with an Open Food Facts account." | Tested |
| Authentication | None for product reads beyond a descriptive User-Agent of the form `AppName/Version (ContactEmail)`. An account is needed for writes, and in practice for search. | Read; Tested |
| Rate limits | 15 requests/minute per IP for product reads; 10/minute for search. Exceeding them risks an IP ban. In testing, HTTP 429 began after about 13 requests in quick succession. | Read; Tested |
| Intended API use | "1 API call = 1 real scan by a user." Fetching more than a few hundred products should use the bulk downloads instead. A scheduled backend job is the bulk case. | Read |
| Licence | Database: Open Database License (ODbL). Contents: Database Contents License. Images: CC BY-SA. | Read |
| Storage / retention | Allowed, with obligations: visible attribution, and **share-alike** - a database derived from it that is used publicly must itself be offered under the ODbL. Open Food Facts also says: "Do not mix OFF data with external product data." | Read |
| Store-specific inventory | None. The `stores` field is free text naming retailers, often empty. | Read; Tested |
| Pricing | None (prices live in Open Prices). | Read |
| Coverage | Worldwide. US records exist but are thin. | Tested |
| Bulk alternative | Nightly dumps (JSONL about 9 GB unpacked, CSV, Parquet): <https://world.openfoodfacts.org/data> | Read |

Sources: <https://openfoodfacts.github.io/openfoodfacts-server/api/>,
<https://world.openfoodfacts.org/terms-of-use>, <https://world.openfoodfacts.org/data>

**Why it was not chosen.** Of 22 US products looked up, most had no package size, and several
that did listed the *serving* size instead: a 473 mL carton of cream appeared as "15 ml", a
170 g wedge of parmesan as "28 g". Brands were often missing or wrong. USDA had correct
values for the same barcodes. Combined with blocked search, tight rate limits, and the
share-alike obligation, it offers this project less than USDA does, with more strings attached.

It remains a reasonable *enrichment* source later (photos, ingredients, allergens), using the
bulk dumps rather than the API. See the licensing note at the end before mixing it into the
database.

---

## Open Prices (not used)

Crowd-sourced price observations, from the same organization as Open Food Facts. The only
open source of store-level prices.

| Question | Finding | Basis |
| -------- | ------- | ----- |
| Accessibility | The website loaded, but every API request (`/api/v1/status`, `/api/v1/prices`) hung until timeout, on several attempts by two separate clients. | Tested |
| Authentication | Reads are documented as open; writes need an account. | Read |
| Rate limits | None documented. | Read |
| What a record is | One dated price for one product at one store, usually backed by a photo of a price tag or receipt. The store is identified by its OpenStreetMap id, with name, city, and coordinates. | Read |
| Licence | ODbL, with the same attribution and share-alike duties as Open Food Facts. | Read |
| Store-specific inventory | None. There is no stock or availability field. | Read |
| Pricing | Yes, but only where a volunteer happened to record one. | Read |
| US coverage | About 50,000 of 358,000 price records are from the US, and over half of those are from a single city (Mountain View, California). Only about 3,000 US records are dated November 2026 or later. | Reported (counted from the official data dump) |
| Bulk alternative | Daily dumps: <https://prices.openfoodfacts.org/data/prices.jsonl.gz> | Read |

Sources: <https://github.com/openfoodfacts/open-prices>,
<https://openfoodfacts.github.io/open-prices/guides/data/>,
<https://huggingface.co/datasets/openfoodfacts/open-prices>

**Why it was not chosen.** The API could not be reached, and US coverage is too sparse and too
concentrated in one area to rank stores anywhere else. A price recorded weeks ago by a
volunteer is also not evidence that the item is in stock today, so it could never supply
availability.

---

## Kroger API (not usable for ingestion)

The only US grocery retailer API found that an individual can register for and that returns
per-store price and a stock indicator.

| Question | Finding | Basis |
| -------- | ------- | ----- |
| Accessibility | Self-service registration at <https://developer.kroger.com>. No fee is mentioned. | Read |
| Authentication | OAuth2 client credentials, scope `product.compact` for product search. | Read |
| Rate limits | Products: 10,000 calls/day. Locations: 1,600 calls/day per endpoint. | Read |
| Pricing | Yes, per store: `price.regular` and `price.promo`, returned only when a `filter.locationId` is given. | Read |
| Store-specific inventory | Coarse: `inventory.stockLevel` is `HIGH`, `LOW`, or `TEMPORARILY_OUT_OF_STOCK`, and is omitted when unknown. No counts. Kroger notes "Inventory is only confirmed once the user proceeds to Kroger Checkout." | Read |
| Store locations | Yes, with coordinates. | Read |
| Coverage | Kroger-owned chains only (Kroger, Ralphs, Fred Meyer, King Soopers, Fry's, Harris Teeter, and others). Many US areas have none. | Read |
| Storage / retention | **Prohibited.** See below. | Read, and re-checked first-hand |

**The terms rule it out for this project's design.** From Kroger's Acceptable Use page, the
Products API may not be used for:

- "Systematically scraping or gathering response data to create a database."
- "Comparing products/prices among other retailers."
- "Manipulating product data in any way."

And from its Terms of Service, section 5(e), a developer will not "Scrape, build databases, or
otherwise create permanent copies of such content, or keep cached copies longer than permitted
by the cache header."

Sources: <https://developer.kroger.com/documentation/public/getting-started/acceptable-use>,
<https://developer.kroger.com/terms>, and the API pages under
<https://developer.kroger.com/documentation/api-products/public/>

Because this conclusion shapes the whole data strategy, the quoted sentences were checked a
second time against the content Kroger's own pages load, and each was found word for word.

An ingestion job that copies Kroger's products, prices, and stock into MySQL is exactly what
those sentences describe, and ranking Kroger against other retailers on price is the second
prohibited use. No adapter was written.

Not verified: the actual field names in Kroger's full API reference (it requires login), and
how long its cache headers allow a response to be kept. No Kroger API call was made, because
that needs registered credentials.

---

## Walmart APIs (not available to this project)

| Question | Finding | Basis |
| -------- | ------- | ----- |
| Affiliate API | Limited to approved affiliates "solely for the purpose of advertising Walmart.com products online". 5,000 calls/day. Looking up price and availability for a specific store "need[s] additional approval from business team". | Read |
| Pickup & Delivery APIs | These do return per-store price and availability, but access is by application to a "private partnership network". | Read |
| Terms | The API "may NOT be used by any competitors of Walmart for the purposes of analyzing, receiving or reviewing information regarding Walmart pricing or product availability." | Read |

Source: <https://walmart.io/docs/affiliates/v1/introduction> and related pages on walmart.io.

---

## Instacart Developer Platform (not a data source)

It creates a link to a shopping-list or recipe page hosted by Instacart. It returns no prices,
no availability, and no store locations to the developer. Its terms also prohibit showing
"priced items from multiple retailers on the same screen". Access requires an application and
approval. *(Read: <https://docs.instacart.com/developer_platform_api/>)*

It could later serve as a "shop this recipe" hand-off button, which is a different feature.

## Target and other retailers

- **Target:** "Target's API platform is closed to the general public."
  *(Read: <https://developer.target.com/>)*
- **Albertsons/Safeway, Meijer, H-E-B, Publix, Costco, Aldi, Trader Joe's:** no public
  developer program for product or price data was found. *(Reported)*
- **Wegmans:** its former developer portal no longer resolves. *(Tested)*

---

## Public price datasets (not useful per store)

| Dataset | What it is | Why it does not fit |
| ------- | ---------- | ------------------- |
| BLS Average Price Data | Monthly average prices for about 70 food items, national and four regions. Public domain. | Regional averages of generic items; no stores, no products. |
| USDA ERS Food-at-Home Monthly Area Prices | Price indexes for 90 food groups in 15 areas. | Covers 2012-2018 only; food groups, not products. |
| USDA ERS Purchase to Plate | National average price per food code. | National averages, 2011-2018. |
| Scraped retailer datasets (e.g. on Kaggle) | One-off snapshots uploaded by individuals. | The uploader's licence tag cannot grant rights the retailer's terms withhold; static and unmaintained. *(Reported)* |

Sources: <https://www.bls.gov/cpi/factsheets/average-prices.htm>,
<https://www.ers.usda.gov/data-products/food-at-home-monthly-area-prices>,
<https://www.ers.usda.gov/data-products/purchase-to-plate>

---

## Retailer website scraping (not permitted)

For twelve US grocery sites, the `robots.txt` file and the terms of use were requested with
ordinary HTTP requests. Where a site answered with a block or a challenge page, that was
recorded and nothing further was attempted.

| Site | robots.txt for general crawlers | Terms on automated collection | Verdict |
| ---- | ------------------------------- | ----------------------------- | ------- |
| walmart.com | Search, API, and store-search paths disallowed | Terms page served a "confirm that you're human" challenge | Not permitted |
| target.com | Search disallowed | Prohibits "data extraction, scraping, mining or other data gathering tools" and collecting "product listings, descriptions, prices" | Not permitted |
| albertsons.com / safeway.com | Mostly allowed | Prohibits "data extraction, scraping, mining" and automated systems | Not permitted |
| aldi.us | `Disallow: /` for unnamed bots | Prohibits scraping "through automated means" | Not permitted |
| publix.com | Search disallowed | Prohibits bots and scraping | Not permitted |
| costco.com | Search and catalog paths disallowed | Prohibits "data mining, robots, agents or similar data gathering or extraction methods" | Not permitted |
| instacart.com | `Disallow: /` for unnamed bots | Prohibits all automated access not expressly authorized | Not permitted |
| kroger.com | Did not respond | Did not respond | Unclear - off limits |
| traderjoes.com | HTTP 403 | HTTP 403 | Unclear - off limits |
| heb.com | Anti-bot challenge page | Anti-bot error | Unclear - off limits |
| meijer.com | HTTP 403 | HTTP 403 | Unclear - off limits |
| wholefoodsmarket.com | Store pages disallowed | Defers to Amazon's terms, which could not be read | Unclear - off limits |

All rows are **Read** from the sites themselves, except Walmart's terms wording, which could
not be read past the challenge page.

No site clearly permits it. The five "unclear" sites refuse ordinary automated requests, so
collecting from them would require getting around a block, which this project does not do. A
permissive `robots.txt` (Albertsons, Costco) does not override terms of use that prohibit
scraping.

Even if it were permitted, prices shown online often differ from shelf prices, and online
availability reflects delivery and pickup stock rather than what is on the shelf.

---

## What this means for the project

**Chosen for now:** real product catalog from USDA, plus simulated store inventory and prices
that are labeled as simulated on every record.

**Ways to get real store-level data later, each with its catch:**

| Option | What it would give | The catch |
| ------ | ------------------ | --------- |
| Ask Kroger for written permission | Per-store price and coarse stock for Kroger-family stores | Requires their agreement; one retailer family; contact: <https://developer.kroger.com/support/contact-us> |
| Call Kroger live at search time, storing nothing | The same data, within their terms | No database of it, so it falls outside the planned pipeline; still no cross-retailer price comparison |
| Open Prices bulk dump | Real crowd-sourced prices | Sparse outside a few areas; never availability; ODbL share-alike |
| Apply to Walmart's partner program | Per-store price and availability | Business approval a student project is unlikely to receive |

### Licensing note for the database design

USDA data is public domain and can sit in any table alongside anything else.

Open Food Facts and Open Prices data is under the ODbL. If it is copied into the project's
database and the application is then made public, the database built from it must itself be
offered under the ODbL, and Open Food Facts asks that its data not be mixed with other product
data. If either source is used later, the simplest safe design is to keep it in its own
tables, separate from USDA and from any simulated data, and join at query time. This is worth
knowing before the schema is final, although nothing in the current pipeline uses either source.
