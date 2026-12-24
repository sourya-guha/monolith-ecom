# Sanavia v2: Implementation Tasks

> From [spec.md](spec.md) and [design.md](design.md). Branch: `phase-2`. v1 tasks (T0–T7) are in [../tasks.md](../tasks.md).

**How to work through this file**
- Do **one task at a time**, in order, unless a task says it can run in parallel.
- After each task:
  1. Run its **Verify** steps.
  2. Tick the box.
  3. Commit: `<task id>: <title>`.
  4. Stop for review at the end of every phase.
- Legend: **Files** = what changes · **Do** = steps · **Verify** = done when.
- Tests: `cd backend && node --test --test-concurrency=1 test/*.test.js`.
- Nothing is pushed to `main` and nothing is written to the production database without the owner's go-ahead.

**Deadline:** Phase 8 must be live before **2027-01-07**, when the 14-day stale rule would hide every imported offer.

**Model per task**

| Tier | Model | Tasks |
|---|---|---|
| Easy | **haiku** | T8.0, T8.1, T9.8, T11.6 |
| Medium | **sonnet** | T8.4, T8.5, T8.7, T9.1, T9.3, T9.5, T9.6, T9.7, T10.1, T10.6, T11.2, T11.5 |
| Hard | **opus** | T8.2, T8.3, T8.6, T9.2, T9.4, T10.2, T10.3, T10.5, T11.1, T11.3 |
| Owner + orchestrator | n/a | QA tasks, T10.4 (sheet approval), T11.4 (guide review) |

---

## Phase 8: Daily price tracking (workstream A)

- [x] **T8.0 Housekeeping.** *(done 2026-12-24)*
  - **Do:** create branch `phase-2` from `main`. Commit `docs/specs/sanavia/v2/*`, `category-tiers.md`, `category-map.md`. Point `.claude/commands/next-task.md` at `docs/specs/sanavia/v2/tasks.md` and branch `phase-2`.
  - **Verify:** `git log -1 --stat` shows the docs; `/next-task` picks T8.1.
- [x] **T8.1 Model fields.** (FR-31, FR-32, FR-33)
  - **Files:** `models/PriceHistory.js` (+`storeId`, `inStock` default true), `models/Offer.js` (+`missingCount` default 0, `pendingPrice` default null, `inactiveReason` + `'gone'`), new `models/JobRun.js` (TTL 180 days).
  - **Verify:** existing tests pass; a JobRun saves and its TTL index exists.
- [x] **T8.2 One price-history writer.** (FR-31)
  - **Files:** `services/pricing.js`, `services/offerUpsert.js`, `services/feeds/importFeed.js`, tests.
  - **Do:** `recordPriceChange(offer, {oldPrice, oldInStock})` writes a row when price **or** stock changed, with `storeId` and `inStock`. Every writer (Quick Add, CSV, feed import) calls it this way.
  - **Verify:** tests: unchanged → 0 rows; price change → 1; stock-only change → 1; new offer → 1.
- [x] **T8.3 Refresh service.** (FR-30, FR-32 to FR-34, design W7)
  - **Files:** new `services/feeds/stores.js` (FEED_STORES moved from `scripts/importFeeds.js`), new `services/feeds/refresh.js`, new `test/priceRefresh.test.js`.
  - **Do:** implement W7 exactly: variant matching from `storeUrl`, no re-picking, 70% anomaly → `pendingPrice`, missing ×3 → `gone`, reactivation of `stale` and `gone`, store retry once, partial fetch = failed, `recomputeProduct` for touched products, cache invalidation and revalidation. Returns the summary object.
  - **Verify:** the fixture tests in design §6 all pass. No call to `cuelinks.js` (assert with a stub that throws).
- [x] **T8.4 Cron job, lock and run log.** (FR-35)
  - **Files:** new `cron/jobs/priceRefresh.js`, `cron/scheduler.js` (03:30 IST), `utils/lock.js` (reuse).
  - **Do:** wrap the service in `withLock('lock:priceRefresh', 1800)`, write a JobRun (`trigger:'cron'|'admin'`, status `ok|partial|failed`), add `dbSizeMB` from `db.stats()`.
  - **Verify:** `node -e` one-off run against the **local** database prints the summary and creates one JobRun; a second concurrent run reports "skipped: lock held".
- [x] **T8.5 Admin: run report, Run now, anomalies.** (FR-32, FR-35)
  - **Files:** `routes/admin.routes.js`, new `controllers/admin/jobs.controller.js`, `controllers/admin/offers.controller.js`; frontend `app/admin/page.tsx` (card), new `app/admin/prices/page.tsx` (anomaly queue).
  - **Do:** endpoints from design §3 (`/jobs/:job/runs`, `/jobs/:job/run` → 202/409, `/price-anomalies`, `/system/db-size`). Dashboard card: last run time, status, counts, DB size with a warning at 400 MB, Run now button. Anomaly page: old vs new price, store link, approve / reject.
  - **Verify:** supertest: 401 without a token; 202 then 409 on a double run; approving an anomaly applies the price and writes one PriceHistory row.
- [x] **T8.6 Price graph upgrade.** (FR-36)
  - **Files:** `controllers/public/catalog.controller.js` (history `range`, `stores`, `inStock`, fill `storeId` for old rows), `frontend/app/lib/catalog.ts`, `frontend/app/components/product/PriceChart.tsx`, `frontend/app/p/[slug]/page.tsx`.
  - **Do:** step series per store extended to today; default line = lowest in-stock; By store toggle; range links 1M/3M/6M/All shown only when history covers them; shaded out-of-stock bands; "Tracking since <date>" below 7 days.
  - **Verify:** local product with seeded history of 120 days renders all ranges; a product with 3 days shows "Tracking since"; works with JS disabled (range links).
- [x] **T8.7 Price badges.** (FR-37)
  - **Files:** history API (add `lowest90d`, `belowAvg30dPct`), new `frontend/app/components/PriceBadge.tsx`, `ProductCard`, product page.
  - **Verify:** unit tests: 89 days of history → no "Lowest in 90 days"; 4% below average → no badge; 6% below with 30+ days → badge. No badge text mentions MRP.
- [ ] **T8.8 Phase 8 QA and go-live.**
  - Full test suite passes; `npm run build` and `npm run lint` pass.
  - Dry run of the refresh against production data **read-only** (a `--dry-run` flag that skips writes) and show the summary to the owner.
  - **Stop for review.** On the owner's go-ahead: push to `main`, then press Run now on the live admin and check the first JobRun. Check again the next morning that the 03:30 run happened.

## Phase 9: Category groups (workstream B)

- [x] **T9.1 Category model fields.** (FR-40)
  - **Files:** `models/Category.js` (+`kind`, `tier`, `visible`, `productCount`, `minPrice`, `scoring`, `picks`, `scoreConfig.method/params/source`), `models/Product.js` (+`indexable`).
  - **Verify:** existing tests pass; existing categories load with `kind:'type'`, `tier:1`.
- [x] **T9.2 Category tree data and seed script.** (FR-41, design W8)
  - **Files:** new `backend/seed/categoryTree.js` (from `category-tiers.md`, duplicates merged: Calcium + D3, Magnesium Glycinate, Iron & Folate, Ice Packs), new `scripts/seedCategoryTree.js`, new `test/categoryTree.test.js`.
  - **Do:** upsert by slug; existing 16 types re-parented (Smart Scale → Home Health Devices); never delete, rename or overwrite intro/specFields/scoreConfig. Dry run by default.
  - **Verify:** running the seed twice: the second run reports 0 changes. Dry run against the local database lists 22 groups and every type.
- [x] **T9.3 Visibility and thin-page rules.** (FR-42, FR-46)
  - **Files:** new `services/categoryTree.js`, `cron/jobs/nightlyRecompute.js`, `services/feeds/refresh.js` and the importer (call it after runs), `services/pricing.js` (`indexable`).
  - **Verify:** tests: 4 products → type hidden; 5 → visible; group visible iff a type is; product with no summary and 2 specs → `indexable:false`.
- [x] **T9.4 Public APIs.**
  - **Files:** `controllers/public/catalog.controller.js`, `routes/public.routes.js`.
  - **Do:** `GET /categories/tree`; `/categories/:slug` returns `kind`, `parent`, `children`, hidden → 404; group listing endpoint returns top products across child types.
  - **Verify:** supertest for each; hidden type → 404; Tier 2 group flagged `tier:2`.
- [x] **T9.5 Mega menu and footer.** (FR-43, FR-47)
  - **Files:** `frontend/app/lib/categories.ts`, `components/Header.tsx`, `components/HeaderClient.tsx`, `components/Footer.tsx`.
  - **Verify:** desktop shows groups with ≤ 5 types each and "See all"; mobile accordion; Esc and keyboard navigation work; nothing hidden appears.
- [x] **T9.6 Group page, breadcrumbs, index rules.** (FR-44 to FR-46)
  - **Files:** `frontend/app/c/[slug]/page.tsx` (+ `GroupPage`, `TypePage` components), `lib/seo.ts` (BreadcrumbList), `app/sitemap.ts`, `app/p/[slug]/page.tsx` (noindex when `!indexable`).
  - **Verify:** group page renders type cards with counts and "from ₹X"; type page breadcrumb Home › Group › Type; Tier 2 page has `noindex`; sitemap has no hidden types, no Tier 2 and no thin products.
- [x] **T9.7 Homepage tiles, finder and admin pickers.** (FR-47)
  - **Files:** `app/page.tsx`, `components/finder/FinderView.tsx`, `app/admin/components/ProductForm.tsx`, `app/admin/components/QuickAddLink.tsx`.
  - **Verify:** homepage shows groups; the admin product form cannot pick a group; finder category filter is grouped.
- [x] **T9.8 Importer uses type slugs from the tree.** (FR-48)
  - **Files:** `services/feeds/classify.js`, `test/feeds.test.js`.
  - **Verify:** dry run of `scripts/importFeeds.js` shows the same or more products than before, each mapped to an existing type slug; no Tier 2 product is selected.
- [ ] **T9.9 Phase 9 QA and go-live.**
  - Tests, build and lint pass. Lighthouse SEO ≥ 90 on a group page.
  - Seed **dry run against production**, shown to the owner. **Stop for review.** On go-ahead: run the seed with `--commit`, push to `main`, check the live menu, a group page and the sitemap.

## Phase 10: Facts and scoring formulas (workstream C1, C2)

- [x] **T10.0 Protein evidence library.** *(done 2026-12-24, Agent C: 19 sources, E1 7 · E2 4 · E2-p 4 · E4 4; gaps G1–G9 flagged)* (spec C0, design W9)
  - **Files:** new `docs/specs/sanavia/v2/evidence/protein-powder.md`.
  - **Do:** research the open internet for the most trusted sources (E1–E3 first) on: protein needs for adults (ICMR-NIN), protein quality by source (FAO/WHO PDCAAS / DIAAS data for whey, casein, egg, soy, pea, rice, blends, yeast/fungal protein), label rules (FSSAI), evidence on supplement label accuracy and contamination, independent certification schemes. Fetch every URL, record title, publisher, level, accessed date and a short quote of the passage it supports. Mark gaps and weak evidence plainly.
  - **Verify:** every row has a URL that was opened successfully; ≥ 2 E1 and ≥ 2 E2 sources; no brand, store, forum or AI-summary source.
- [x] **T10.1 Label facts, not descriptions.** (FR-50, FR-51a) *(done 2026-12-25: model by Agent C, import/refresh wiring by the orchestrator, test/labelFacts.wiring.test.js; popularity/picks fields move to T10.5)*
  - **Files:** `models/Product.js` (+`sourceHash`, `factSources` {level,url,at}, `verifications`, `popularity`, `scoreCoverage`, `picks`), `services/feeds/importFeed.js`, `services/feeds/refresh.js`.
  - **Do:** on import and on refresh, hash the store text, and when the hash changes run label extraction **in memory**; store only the facts and the hash. Never store the text.
  - **Verify:** test: after import, no field of the product document contains the store text; changing the fixture text reruns extraction, an unchanged one doesn't.
- [x] **T10.2 Label-fact extraction + protein parser.** *(done 2026-12-24, Agent C: 26 real + 4 synthetic fixtures; hit rate in progress/c.md)* (FR-51, design W9)
  - **Files:** new `services/feeds/facts/index.js`, `facts/protein-powder.js`, new `models/FactReview.js`, new `scripts/extractFacts.js`, `test/facts.protein.test.js` (≥ 15 real label-panel fixtures, taken from feed text and kept only as test fixtures).
  - **Do:** match label-panel rows only (`Protein (g)`, `Serving size`, `Servings per container`, ingredient list for protein source). A marketing sentence must never produce a fact (include such fixtures as negative tests).
  - **Verify:** fixture tests pass, including the negative ones; `scripts/extractFacts.js --type protein-powder` dry run prints the hit rate per key. **Report the hit rate to the owner** (decides spec open question 1).
- [x] **T10.3 Scoring methods and coverage rule.** *(done 2026-12-24, Agent C)* (FR-53, FR-54, design W10)
  - **Files:** `services/scoring.js`, `test/scoring.methods.test.js`.
  - **Do:** `percentile`, `value`, `lookup`, `bool`, `target`, `manual`; coverage ≥ 0.70 else `sanaviaScore:null`; only `scoring.status==='approved'` categories score. Keep v1 behaviour for `source:'computed'`.
  - **Verify:** tests for each method and the coverage boundary (0.69 → null, 0.70 → score); existing scoring tests still pass.
- [ ] **T10.4 Protein scoring sheet (owner approval).** (FR-52)
  - **Files:** new `docs/specs/sanavia/v2/scoring/protein-powder.md`.
  - **Do:** factors, weights, methods and lookup tables, each value citing evidence ids from T10.0 (E1–E3 for what matters and lookup values; E4 for testing). Mark anything uncertain (e.g. yeast protein) as such. Weights are proposals for the owner, labelled as judgement, not science.
  - **Verify:** **owner approves the sheet in writing.** Then seed it into the category and call `/categories/:id/scoring/approve` locally.
- [ ] **T10.5 Picks.** (FR-55, FR-56)
  - **Files:** new `services/picks.js`, `cron/jobs/nightlyRecompute.js`, `test/picks.test.js`.
  - **Verify:** tests: value pick needs score ≥ 60; Best vegan only from plant or yeast sources; popularity pick uses clicks30d when ratings are missing; picks change when prices change.
- [ ] **T10.6 Score breakdown on product pages.** (FR-57)
  - **Files:** new `frontend/app/components/product/ScoreBreakdown.tsx`, `app/p/[slug]/page.tsx`, `app/editorial-policy/page.tsx`.
  - **Verify:** a protein product shows each factor; a product below 70% coverage shows "Not enough data" with the missing factors; editorial policy lists the methods.
- [ ] **T10.7 Phase 10 QA and go-live (protein only).**
  - Tests, build and lint pass. Show the owner the protein ranking (top 10, bottom 5, and products without enough data).
  - **Stop for review.** On go-ahead: run extraction with `--commit` on production, push, approve the protein sheet live.

## Phase 11: Guides (workstream C3)

- [ ] **T11.1 Guide support.** (FR-58, FR-59)
  - **Files:** `models/Article.js` (+`kind`, sources fields, `reviewedBy` object), `frontend/app/blog/[slug]/page.tsx` (`[picks:…]` shortcode, "How we score" table from `scoreConfig`, FAQPage JSON-LD from `## FAQ`), admin article editor (kind, sources with publisher and accessed date).
  - **Verify:** a local guide with `[picks:protein-powder]` and `[picks:protein-powder:best-value]` renders current picks; changing a price and re-running picks changes the guide after revalidation; Rich Results test passes on FAQ.
- [ ] **T11.2 Guide template and links between pages.** (FR-62)
  - **Files:** new `docs/specs/sanavia/v2/guide-template.md`; type page "How to choose" card; group page guide list.
  - **Verify:** type page links its guide; guide links back to the type and its finder.
- [ ] **T11.3 Protein guide draft.** (FR-58, FR-60)
  - **Files:** article content (via the admin, saved as **draft**).
  - **Do:** follow the template: what matters, kinds compared (whey concentrate / isolate / casein / soy / pea + rice / single plant / yeast), how we score, picks, checklist, FAQ, ≥ 3 authoritative sources with accessed dates. Run the claim guard.
  - **Verify:** claim guard reports nothing; every factual sentence about a kind of protein maps to a listed source.
- [ ] **T11.4 Owner review and publish (protein).**
  - **Verify:** the owner reads and approves; author set (owner); reviewer shown only if a real reviewer has signed off; published and in the sitemap.
- [ ] **T11.5 Link checker.** (FR-61, design W12)
  - **Files:** new `services/linkCheck.js`, `cron/jobs/linkCheck.js`, scheduler (1st of month 05:00 IST), admin broken-links list, `test/linkCheck.test.js`.
  - **Verify:** local server test: 200 → ok, 301 → moved with location, 404 twice → broken; one JobRun per run.
- [ ] **T11.6 Repeat per type.** For each of Multivitamin, Omega-3, Mattress, Smartwatch (in this order), do: parser (as T10.2), sheet + owner approval (T10.4), picks config, guide draft (T11.3), owner review (T11.4). One type per review cycle.
- [ ] **T11.7 Phase 11 QA.**
  - 5 guides live, each with ≥ 3 sources and 0 broken links; Search Console shows the guides indexed (allow ~2 weeks).
  - **Stop for review.**

## Backlog (after v2)
- Compact price history older than 1 year to one row per week, if the database passes 400 MB.
- Ratings / popularity fetch from product pages (check each store's terms first).
- Price tracking for non-Shopify stores, store by store.
- Price-drop email alerts (consent + email provider).
- Parsers, sheets and guides for the remaining types, by product count.
- Tier 2 content, if the owner decides to.
