# Sanavia v2: Technical Design

> Implements [spec.md](spec.md) (FR-30 to FR-63). Work breakdown in [tasks.md](tasks.md).
> Extends v1 [../design.md](../design.md): models §3, workflows W1–W6. New workflows are W7–W12.

## 1. What changes, at a glance

```
cron (IST)   02:00 nightlyRecompute (W6, + visibility W8, + picks W10)
             03:00 syncCampaigns (W3)
             03:30 priceRefresh  (W7)  ◀── NEW
             04:00 syncTransactions (W4)
             1st of month 05:00 linkCheck (W12) ◀── NEW

backend/
  models/      PriceHistory (+storeId, inStock), Offer (+missingCount, pendingPrice, reason 'gone'),
               Category (+kind, tier, visible, productCount, scoring, picks),
               Product (+sourceHash, factSources, verifications, popularity, scoreCoverage, indexable),
               Article (+kind 'guide', sources[].publisher/accessedAt/status),
               JobRun (new), FactReview (new)
  services/    feeds/refresh.js (new), feeds/facts/<type>.js (new), scoring.js (methods),
               picks.js (new), categoryTree.js (new), linkCheck.js (new)
  cron/jobs/   priceRefresh.js (new), linkCheck.js (new)
  seed/        categoryTree.js (new, committed data)
frontend/app/
  components/  HeaderClient (mega menu), product/PriceChart (ranges, stores, to-today),
               PriceBadge (new), ScoreBreakdown (new), Picks (new)
  c/[slug]/    group page vs type page
  blog/[slug]/ [picks:…] shortcode
```

## 2. Data model changes (Mongoose)

All changes are additive. Existing documents stay valid; new fields have defaults.

### PriceHistory
```js
{ offerId, productId, storeId /*new*/, price, inStock /*new, default true*/, at }
```
Indexes: `{productId, at}`, `{offerId, at}` (exist). A row is written when price **or** inStock changes (FR-31). Old rows have no `storeId`: the history API fills it from the offer.

### Offer
```js
+ missingCount: Number          // consecutive successful feed fetches that lacked this offer (FR-33)
+ pendingPrice: { price, mrp, seenAt } | null   // anomaly waiting for admin (FR-32)
  inactiveReason: + 'gone'
```

### Category
```js
+ kind: 'group' | 'type'        // default 'type' (all 16 existing are types)
+ tier: 1 | 2                   // default 1; a type inherits its group's tier at seed time
+ visible: Boolean              // computed (FR-42)
+ productCount: Number          // computed: published products (types) or sum of types (groups)
+ minPrice: Number              // computed: lowest lowestPrice in the type, for "from ₹X"
+ scoring: { status: 'none'|'draft'|'approved', sheet: String /*repo path*/, approvedAt }
+ picks: [{ key, label, rank: 'score'|'value'|'quality'|'popularity', filter: Object /*spec equality*/ }]
  scoreConfig[]: + method: 'percentile'|'value'|'lookup'|'bool'|'target'|'manual'
                 + params: Object   // lookup table, target range, etc.
                 + reference: { title, url }   // why this factor matters (`source` is taken: manual|computed)
```
`scoreConfig.source` enum `manual|computed` stays for back-compat: `computed` ⇒ `percentile`/`value` as today.

### Product
```js
+ sourceHash: String                                    // sha1 of the store text; the text itself is NOT stored (FR-50)
+ factSources: Map<specKey, { level: 'L'|'E4'|'admin', url, at }>   // FR-51
+ verifications: [{ registry: 'stride-bp'|'ifos'|'informed-sport'|'nsf'|'usp'|'lab-test',
                    status: 'listed'|'passed'|'failed', url, checkedAt }]   // FR-51a
+ popularity: { ratingCount, ratingValue, clicks30d }   // FR-55
+ scoreCoverage: Number                                 // 0–1, share of weight with data (FR-54)
+ picks: [String]                                       // pick keys this product currently holds
+ indexable: Boolean                                    // computed, FR-46 thin-page rule
```

### Article
```js
+ kind: 'guide' | 'post'        // default 'post'
  sources[]: + publisher, accessedAt, check: { status: 'ok'|'broken'|'moved', code, checkedAt, location }
  reviewedBy: { name, credentials } | null   // shown only when set
```

### JobRun (new)
```js
{ job: 'priceRefresh'|'linkCheck'|…, startedAt, finishedAt, status: 'ok'|'partial'|'failed',
  trigger: 'cron'|'admin', summary: Mixed, errors: [{ scope, message }] }
```
Index `{job, startedAt:-1}`. TTL: keep 180 days.

### FactReview (new)
```js
{ productId, key, value, snippet /*text the parser matched*/, reason: 'low-confidence'|'conflict',
  status: 'open'|'accepted'|'rejected', createdAt }
```

## 3. APIs

Public (`/api/public`, cached):
- `GET /products/:slug/history?range=1m|3m|6m|all` → `{ points:[{at, price, inStock, storeId}], stores:[{id,name}], since, min, avg, current }`. Extends the existing endpoint; default `6m`.
- `GET /categories/tree` → visible groups with visible types `{slug,name,productCount,minPrice}`. Used by the header, footer and homepage.
- `GET /categories/:slug` → adds `kind`, `parent`, `children` (groups), `guide` (type), `picks`.

Admin (`/api/admin`, auth + admin):
- `GET /jobs/:job/runs?limit=30`, `POST /jobs/:job/run` → `202 {runId}`, `409` if the lock is held.
- `GET /price-anomalies`, `POST /price-anomalies/:offerId {action:'approve'|'reject'}`.
- `GET /fact-reviews`, `POST /fact-reviews/:id {action:'accept'|'reject', value?}`.
- `POST /categories/:id/scoring/approve` → sets `scoring.status='approved'`, triggers a recompute of that type.
- `GET /links/broken` → guides' broken or moved sources.
- `GET /system/db-size` → `{dataMB, indexMB, totalMB, limitMB: 512}`.

## 4. Workflows

### W7: Daily price refresh (03:30 IST) — FR-30 to FR-35
```
withLock('lock:priceRefresh', 30 min)
JobRun.create({job:'priceRefresh', trigger})
for each store in FEED_STORES (same list as scripts/importFeeds.js, moved to services/feeds/stores.js):
   1. items = fetchAllProducts(domain)        // services/feeds/shopify.js, 1 s between pages
        fail → retry once after 30 s → still failing: errors.push, continue (offers untouched)
   2. index items by handle → { variants by id, firstVariant }
   3. offers = Offer.find({storeId, source:'feed'})  (+ any offer of this store whose storeUrl is /products/<handle>)
   4. for each offer:
        handle, variantId = parse(offer.storeUrl)
        v = variantId ? index[handle]?.variants[variantId] : index[handle]?.firstVariant
        not found → missingCount++; if missingCount ≥ 3 → status 'inactive', reason 'gone'; continue
        missingCount = 0; lastCheckedAt = now
        if offer.status == 'stale' → 'active'
        if offer.status == 'inactive' && reason == 'gone' → 'active'
        if |v.price − offer.price| / offer.price > 0.70 → pendingPrice = {…}; anomalies++; continue
        priceChanged = v.price ≠ offer.price; stockChanged = v.available ≠ offer.inStock
        offer.price, mrp, inStock = v…; save
        if priceChanged || stockChanged → PriceHistory.create({offerId, productId, storeId, price, inStock, at: now})
        touched.add(productId)
   5. if the store-text hash changed → re-extract label facts in memory (W9), save facts + sourceHash, discard the text
for each productId in touched: recomputeProduct(productId)   // services/pricing.js
invalidateCatalog(); revalidateFrontend(product paths of touched)
JobRun.update({summary:{stores, storesFailed, offersChecked, priceChanges, stockChanges,
                        anomalies, missing, gone, reactivated, dbSizeMB, ms}, status})
```
- `recordPriceChange` in `services/pricing.js` takes `(offer, {oldPrice, oldInStock})` and writes when either changed. Quick Add and CSV import go through it too, so all writers behave the same.
- A store is "healthy" only when every page fetched. A partial fetch (page 3 fails) counts as failed: no offer is marked missing on a partial fetch.
- Matching never re-picks a variant. If the stored variant disappears, the offer goes through the missing path. This avoids silently switching to a different pack size.

### W8: Category tree and visibility — FR-40 to FR-48
- **Seed** `backend/seed/categoryTree.js` holds the tree as data: `[{slug, name, tier, order, intro, types:[{slug, name, existing?}]}]`. `scripts/seedCategoryTree.js [--commit]`:
  - upserts by `slug`; sets `kind`, `tier`, `parentId`, `order`;
  - never deletes, never renames an existing slug, never overwrites an existing `intro`, `specFields` or `scoreConfig`;
  - dry run prints creates / updates; `--commit` writes.
- **Visibility** (`services/categoryTree.js#recomputeVisibility`), run in W6, after W7 and after imports:
  - type: `productCount` = published products, `visible = active && productCount ≥ 5`, `minPrice`;
  - group: `productCount` = Σ visible types, `visible = active && some type visible`.
- **Thin product rule** (`indexable`): `status=published && (summary || filledSpecs ≥ 3) && category tier 1`. Computed in `recomputeProduct`.
- **Routing.** `/c/[slug]` loads the category; `kind==='group'` → `GroupPage`, else `TypePage`. Hidden or inactive → `notFound()`. Tier 2 → `robots: {index:false, follow:true}`.
- **Sitemap:** visible Tier 1 groups and types, indexable products, published guides.

### W9: Evidence and fact extraction — spec C0, FR-50, FR-51, FR-51a
**Evidence library (type level).** `docs/specs/sanavia/v2/evidence/<type-slug>.md`: every source used by that type's sheet and guide, as a table `id | title | publisher | level E1–E4 | URL | accessed | what it supports`. Built by research on the open internet; each URL is fetched and its supporting passage quoted (short) before it's cited. Scoring sheets and guides cite sources by `id`. `Category.scoreConfig[].reference` points at the evidence entry.

**Verification registries (product level, FR-51a).** `services/verify/<registry>.js` match products to public registries (validated BP device lists, IFOS, Informed Sport/Choice, NSF, USP) by brand + model, after checking each registry's terms. Matches with low confidence go to `FactReview`. Results go to `Product.verifications`.

**Label facts (product level).**
- `services/feeds/facts/index.js` → `extractFacts(typeSlug, text)` dispatches to `facts/<type>.js`. Each parser returns `[{key, value, confidence: 'high'|'low', snippet}]`.
- Text = the store's product HTML **held in memory during import/refresh only**, HTML stripped, tables flattened to `label: value` lines. Parsers read only the nutrition / spec panel (rows like `Protein (g)`, `Servings per container`, `EPA`, `Cuff size`). Marketing sentences are ignored by design: a parser may only match label-row patterns. The text is never written to the database.
- Parsers are regex-plus-units, per type. Protein example: `protein\s*\(?g\)?\s*[:\-]?\s*(\d+(\.\d+)?)` near "per serving|per scoop"; serving size `(\d+)\s*g\s*(scoop|serving)`; servings `(\d+)\s*servings`; source from keywords (`isolate`, `concentrate`, `pea`, `brown rice`, `soy`, `yeast`).
- Write rule: `high` and no `admin` source for that key → write spec, `factSources[key]={level:'L', url: offer.storeUrl, at}`. `low` or a conflict with an existing feed value → `FactReview`.
- Runs on import (W-feed), on refresh when `sourceHash` changes, and via `scripts/extractFacts.js --type <slug> [--commit]` (dry run prints the hit rate per key).

### W10: Scoring and picks — FR-52 to FR-57
`services/scoring.js#scoreProduct(category, product, peers)`:
```
for sc in category.scoreConfig:
   raw = factValue(product, sc)                         // spec, valueMetric, lookup input…
   if raw == null → missingWeight += sc.weight; continue
   s = method(sc)(raw, peers, sc.params)                 // 0–100
       percentile: existing percentile(), inverted when better='low'
       value:      100 − percentile(₹ per unit)
       lookup:     sc.params.table[raw] ?? null
       bool:       raw ? 100 : 0
       target:     100 inside [lo, hi]; linear fall to 50 at 0; ≤ 20 above the upper safe limit
       manual:     product.scores[sc.key] (admin)
   scores[sc.key] = s; weighted += s·w; usedWeight += w
coverage = usedWeight / totalWeight
sanaviaScore = coverage ≥ 0.70 ? round(weighted / usedWeight) : null
```
- Only `scoring.status==='approved'` categories produce `sanaviaScore`. Others keep `null` (FR-52).
- `services/picks.js#computePicks(category)` after scoring: for each pick definition, filter scored products (`filter` = spec equality, e.g. `{proteinSource: ['pea-rice','pea','yeast']}`), rank by `rank`, require `sanaviaScore ≥ 60` for value picks; write `product.picks` and cache on the category.
- Value metrics gain `pricePerGramEpaDha` and `pricePerDay`; `computeValueMetric` gets the per-type key from `category.valueMetric.key`.

**Worked example: Protein Powder sheet (draft, to be confirmed in T10.4)**

| Factor | Weight | Method | Input |
|---|---|---|---|
| Value | 30 | `value` | ₹ per gram of protein |
| Protein quality | 20 | `lookup` | `proteinSource` → score; table built from FAO PDCAAS/DIAAS data, values set when sources are checked. Yeast protein: "limited independent data", scored conservatively. |
| Protein density | 15 | `percentile` | grams of protein per 100 g of powder |
| Testing & transparency | 25 | `bool`×2 (sub-weights 15 + 10) | independent lab report published; no proprietary blend |
| Clean label | 10 | `lookup` | added sugar: none / some |
Picks: Best overall, Best value, Best quality, Best vegan (`proteinSource ∈ plant/yeast`), Most popular.

Every value in this table (weights aside) must be backed by an entry in `evidence/protein-powder.md` at level E1–E4 before the sheet goes to the owner; the "Testing" factor uses `Product.verifications` (E4) where available, and the label (L) only for declared numbers.

Sheets live in `docs/specs/sanavia/v2/scoring/<type-slug>.md` (factors, weights, method, evidence ids, changelog). The seed copies weights into `Category.scoreConfig`; changing a sheet means a reviewed commit plus a re-seed.

### W11: Guides — FR-58 to FR-62
- Guides are `Article{kind:'guide', categoryId:<type>}`. Template in `docs/specs/sanavia/v2/guide-template.md`.
- Shortcodes (`frontend/app/blog/[slug]/page.tsx`): lines holding only `[product:<slug>]` (exists), `[picks:<type>]` (all picks as cards) or `[picks:<type>:<key>]` (one). Resolved on the server from `/categories/:slug` picks. ISR revalidation is triggered after W10.
- The guide page adds the "How we score" table rendered from `scoreConfig` (single source of truth, no copy-paste) and FAQPage JSON-LD from a `## FAQ` section.
- Type page: "How to choose" card linking the guide. Group page: list of its types' guides.

### W12: Link check (1st of month, 05:00 IST) — FR-61
For each published guide, collect `sources[].url` and external links in the body. `HEAD` (fall back to `GET` on 405), 10 s timeout, 1 request/s per host, UA `SanaviaBot/1.0 (+https://sanavia.in/about)`. Status: 2xx `ok`; 3xx to a different path `moved` (keep the location); 4xx/5xx/timeout twice in a row `broken`. Results go to `sources[].check` and a JobRun.

## 5. Frontend

- **HeaderClient mega menu.** Data from `/categories/tree` (server component, revalidate 1 h). Desktop panel: groups as column headings, up to 5 types each by `productCount`, "See all →". Mobile: accordion. Keyboard: arrow keys within the panel, Esc closes.
- **PriceChart.** Accepts `{points, stores, range}`. Builds a step series per store (price holds until next point), extends each series to `now`, takes the min across in-stock stores for the default line. Range buttons as links (`?range=3m`) so they work without JS. Out-of-stock intervals drawn as shaded bands.
- **PriceBadge.** Server-computed fields from the history API: `lowest90d`, `belowAvg30dPct`. Renders nothing when the history is too short (FR-37).
- **ScoreBreakdown.** Table of factor / weight / product value / factor score, plus "Not enough data" with missing factors.
- **GroupPage, TypePage.** Breadcrumb component shared with JSON-LD `BreadcrumbList`.

## 6. Testing

- `test/priceRefresh.test.js`: feed fixtures for unchanged / changed price / stock flip / > 70% jump / missing ×3 / reappear / store failure / partial fetch. Assert offers, PriceHistory rows, JobRun summary.
- `test/categoryTree.test.js`: seed idempotency (run twice, no changes), existing types re-parented, visibility thresholds.
- `test/scoring.methods.test.js`: each method, coverage < 70% → null, approved-only.
- `test/picks.test.js`, `test/facts.protein.test.js` (fixture descriptions with expected facts), `test/linkCheck.test.js` (local HTTP server returning 200 / 301 / 404).
- Run as today: `node --test --test-concurrency=1 test/*.test.js` (never the bare `node --test`, which picks up `backend/test.js`).

## 7. Rollout

- Branch `phase-2` from `main`. Push to `main` (deploys) only with the owner's go-ahead.
- A: deploy before **2027-01-07**. First run by hand from the admin (Run now) and check the report.
- B: seed against production with a dry run first; the seed only adds records and sets `parentId`, and is reversible by clearing `parentId` / deactivating groups.
- C: each type's sheet is approved before its scores show. Guides are published one at a time.
