# Sanavia: Technical Design

> Implements [spec.md](spec.md). Work breakdown in [tasks.md](tasks.md).

## 1. Architecture

```
                 ┌───────────────────────── Next.js 16 (frontend/) ─────────────────────────┐
Browser ───────▶ │ Public pages (ISR/SSR): / , /products, /p/[slug], /c/[slug], /blog, ...  │
                 │ Admin (client): /admin/**  (JWT in localStorage, role=admin)             │
                 └───────────────┬───────────────────────────────────────┬──────────────────┘
                                 │ fetch NEXT_PUBLIC_API_URL             │ "Visit store"
                                 ▼                                       ▼
                 ┌──────────────────────────── Express 5 (backend/) ─────────────────────────┐
                 │ /api/public/*   read-only catalog (Redis-cached)                          │
                 │ /api/admin/*    CRUD, link convert, import, analytics (auth + admin)      │
                 │ /api/auth/*     admin login only                                          │
                 │ /go/:offerId    click log + 302 ──────────────▶ Cuelinks ──▶ Store        │
                 │ cron/           campaign sync, txn sync, nightly recompute               │
                 └───────┬──────────────────────┬──────────────────────┬────────────────────┘
                         ▼                      ▼                      ▼
                    MongoDB               Redis (cache,          Cuelinks API v3
                 (catalog, clicks)        rate limit, locks)     (campaigns, links, txns)
```

**Main decisions**
- Keep the existing stack (Express + Mongo + Redis, Next.js). Remove Kafka, socket.io and the ML pipeline.
- `/go` lives on the **backend**, so the click is logged even if the frontend is cached on a CDN.
- Public catalog reads are cached in Redis (60–300 s) and invalidated when admin writes something.
- Admin stays client-rendered (no SEO needed). Public pages render on the server.

## 2. Repository layout after the pivot

```
backend/
  config/        db.js, redis.js, cloudinary.js (optional)
  models/        Category, Store, Product, Offer, PriceHistory, Click, Conversion, Article, User
  routes/        public.routes.js, admin.routes.js, auth.routes.js, go.routes.js
  controllers/   public/, admin/ (products, offers, links, stores, import, analytics, articles), auth, go
  services/      cuelinks.js, scoring.js, pricing.js, slug.js, claimGuard.js, botFilter.js
  cron/          scheduler.js -> jobs/syncCampaigns.js, syncTransactions.js, nightlyRecompute.js
  scripts/       cuelinks-campaigns.js, seedCategories.js, importCsv.js
  middleware/    auth.middleware.js, role.middleware.js (admin), validate.js
frontend/app/
  (site)/        page.tsx, products/, p/[slug]/, c/[slug]/, compare/, wishlist/, blog/, [static pages]
  admin/         login, page.tsx (dashboard), products/, links/new/, stores/, import/, articles/
  components/    ProductCard, ScoreBadge, OfferTable, FilterBar, Chips, PriceChart, Disclaimer, ...
  lib/           api.ts, storage.ts (wishlist/compare), format.ts, seo.ts
```

## 3. Data models (Mongoose)

### Category
```js
{ name, slug /*unique*/, parentId, icon, intro /*md*/, faq: [{q,a}],
  specFields: [{ key, label, type: 'number'|'bool'|'enum'|'text', unit, enumValues, filterable, compareBetter: 'high'|'low' }],
  scoreConfig: [{ key, label, weight, source: 'manual'|'computed' }],
  valueMetric: { key: 'pricePerServing'|'pricePerGramProtein'|null, label },
  goals: [String], active, order }
```
`specFields` drives the finder filters, the compare rows and the admin form, so a new category needs **no code change**.

### Store
```js
{ name, slug /*unique*/, domain /*unique, e.g. muscleblaze.com*/, logo,
  cuelinks: { campaignId, accessStatus, payout, payoutType, cookieDuration, epc7d, epc90d,
              deeplinkAllowed, subIdsAllowed, syncedAt },
  active /*admin override*/, notes }
```
Index: `domain`. "Linkable" means `active && accessStatus ∈ {open, approved}`.

### Product
```js
{ title, slug /*unique*/, brand, categoryId, images: [url], summary, description /*md*/,
  specs: Map<string, any>,           // keys from Category.specFields
  goals: [String], tags: [String],
  scores: Map<string, number>,       // sub-scores 0–100
  sanaviaScore: Number,              // weighted from scores
  pros: [String], cons: [String], whoFor: String,
  supplement: { servingSizeG, servingsPerPack, proteinPerServingG, fssaiLicense, labTested: Boolean },
  certifications: [String],          // e.g. 'Clinically validated', 'ISO 13485', 'FSSAI'
  lowestPrice: Number, lowestOfferId, offerCount,       // denormalised
  valueMetric: Number,               // e.g. ₹/g protein, computed
  status: 'draft'|'published', publishedAt, updatedAt }
```
Indexes: `slug`; `{categoryId, status, lowestPrice}`; `{categoryId, sanaviaScore:-1}`; `goals`; `brand`; a text index on `title, brand`.

### Offer
```js
{ productId, storeId, storeUrl /*original*/, affiliateUrl /*Cuelinks tracking_url*/,
  affiliated: Boolean, price, mrp, inStock, currency: 'INR',
  status: 'active'|'inactive'|'stale', lastCheckedAt, source: 'manual'|'import'|'feed' }
```
Unique index on `{productId, storeId}`, so a save **upserts** and never duplicates.

### PriceHistory
`{ offerId, productId, price, at }`. Written whenever an Offer's price changes. Index on `{productId, at}`.

### Click
```js
{ _id /*used as subId*/, offerId, productId, storeId, page /*referrer path*/,
  ipHash, ua, isBot: false, createdAt }
```
TTL index of 400 days on `createdAt`.

### Conversion
```js
{ cuelinksTxnId /*unique*/, campaignId, storeId, subId, clickId, status,
  saleAmount, commission, currency, transactionDate, raw, updatedAt }
```

### Article
`{ title, slug, body /*md*/, cover, excerpt, author: {name, bio, credentials}, reviewedBy, productIds, categoryId, tags, seo: {title, description}, status, publishedAt, updatedAt }`

### User
`{ name, email, password /*bcrypt via pre-save*/, role: 'admin' }`. The existing model, trimmed down.

## 4. Backend APIs

### Public (`/api/public`, no auth, cached)
| Method | Path | Notes |
|---|---|---|
| GET | `/categories` | Tree + specFields |
| GET | `/products` | Query: `category, goal, minPrice, maxPrice, brand, store, inStock, spec.<key>=..., q, sort, page`. Returns cards + facet counts |
| GET | `/products/:slug` | Product + active offers (store joined) + similar |
| GET | `/products/:slug/price-history` | `{points[{offerId,price,at}], min, max, avg, current}` (last 365 d) |
| GET | `/compare?ids=` | Max 4 |
| GET | `/articles`, `/articles/:slug` | |
| GET | `/sitemap-data` | Slugs + updatedAt, used by Next's sitemap.ts |

`/products` returns `{items, page, totalPages, total, facets:{brands, priceRange}}` (24/page). Spec filters: `spec.<key>=value` or `min:`/`max:` prefix for numbers. Cards carry `goUrl: /go/<offerId>`. Cached 60–300 s under `listing:*`, `product:<slug>*`, `compare:*`, `sitemap:*`; invalidate with `utils/cache.invalidateCatalog`. Tests run with `--test-concurrency=1` (parallel mongod starts time out).

### Click-out
| GET | `/go/:offerId` | See workflow W1 |

### Admin (`/api/admin`, `auth` + `role(admin)`)
| Method | Path | Purpose |
|---|---|---|
| POST | `/links/preview` | `{url}` → `{normalisedUrl, store:{id,name,slug,logo,linkable,accessStatus}|null, trackingUrl, affiliated, matchedProducts[], error?}` (W2, steps 1–4). `convertLink` is only called when a Store matched; a Cuelinks failure returns 200 with `trackingUrl:null, affiliated:false, error` |
| POST | `/offers` | Upsert by `{productId, storeId}` (W2, step 2) |
| PATCH/DELETE | `/offers/:id` | |
| GET/POST/PATCH(PUT)/DELETE | `/products`, `/categories`, `/articles` (+ `/:id`) | Bodies whitelisted by `middleware/validate.js`. Product and article saves return `claimWarnings:[{field,words}]` (never blocks). Category delete → 409 while it has products/children |
| GET/PATCH | `/stores`, `/stores/:id` | |
| POST | `/stores/sync` | Run the campaign sync now |
| POST | `/import/preview`, `/import/commit` | CSV (W5) |
| GET | `/analytics/summary?from&to` | `{range, totals{clicks,conversions,commission,conversionRate,epc}, commissionByStatus, clicksByDay (IST), byStore[{clicks,conversions,commission,conversionRate,epc}], topProducts (10)}`. Defaults to the last 30 days; commission excludes rejected/cancelled/declined/invalid statuses; bot clicks excluded |

Error contract: `{ message, field? }`. 4xx is sent directly by controllers. Everything else goes through `next(err)` to the central handler.

### `services/cuelinks.js`
A thin wrapper. Base `https://developers.cuelinks.com/pub_api/v3`, header `Authorization: Token ${CUELINKS_API_KEY}`.
- `ping()`
- `listCampaigns({page})`: country_id 252, pages of 30
- `convertLink(url, {subid})` → `{trackingUrl, affiliated, campaign}`
- `listTransactions({updatedSince, page})`
- `requestAccess(campaignId)`

Retries 429/5xx with exponential backoff (3 tries). Times out after 8 s. Never logs the key.

## 5. Workflows

### W1: Click-out (`GET /go/:offerId`)
1. Validate `offerId` (ObjectId) → otherwise 404 page.
2. Load the offer from Redis `offer:<id>`, or from Mongo with the store, then cache it for 10 min.
3. If the offer isn't `active`, or the store isn't linkable → 302 to `/p/<productSlug>?unavailable=1`.
4. `isBot(ua)`? → skip logging and go to step 6.
5. Insert a `Click` (fire-and-forget, never awaited in the response path). `subId = click._id`.
6. Build the target: `affiliateUrl` with `subid=<click._id>` set via `URLSearchParams.set` (replaces any existing `subid`). Confirmed in T3.2: `links/convert` with and without `subid` returns the same `https://linksredirect.com/?cid=…&source=api&url=…`; the only difference is a plain `subid` query param, so no per-click API call is needed. Bots get `affiliateUrl` unchanged (no subid). No `affiliateUrl` stored → redirect to `storeUrl` (untracked) and log a warning; no Cuelinks call in the redirect path.
7. `res.set('Cache-Control','no-store')`, `res.redirect(302, target)`.
- Rate limit: 30 requests/min per IP on `/go`.

### W2: Manual link submission (admin Quick Add, `/admin/links/new`)
```
[Paste URL] ─▶ POST /links/preview
   1. normalise URL (strip utm_*, fragments), parse hostname, drop "www."/"m."
   2. Store.findOne({domain}) – also try the parent domain (e.g. shop.x.com → x.com)
        none ─▶ return {store:null} → UI: "Store not on Cuelinks / not synced" (allow manual save as inactive)
   3. cuelinks.convertLink(url) → trackingUrl, affiliated
   4. fuzzy-match existing products by title words in the URL slug → matchedProducts (top 5)
◀─ UI shows: store logo, campaign status pill, ✓/✗ affiliated, tracking URL, product picker
[Pick product | Create new inline] + price, mrp, inStock ─▶ POST /offers
   5. server re-derives store + tracking URL from `url` (never trusts client); upsert Offer {productId, storeId}; status = (affiliated && store.linkable) ? 'active' : 'inactive', with inactiveReason 'unaffiliated'|'store'|'manual'. Body: `{url, price, mrp?, inStock?, productId | product:{title,brand,categoryId,image}, publish?}`; inline products are `draft` unless `publish:true`; no matching store → 422
   6. if price changed → PriceHistory row
   7. recomputeProduct(productId)  (lowestPrice, valueMetric, offerCount)
   8. invalidate Redis keys product:<slug>, listings:*, offer:<offerId> (/go cache)
◀─ toast "Saved – live on /p/<slug>" + [Add another link for this product]
```
The same component is embedded in the Product editor's **Offers** tab, with the product already set.

### W3: Daily campaign sync (03:00 IST)
Take a Redis lock `lock:syncCampaigns`, then page through all campaigns. For each one, upsert the Store by `cuelinks.campaignId` (domain from `campaign.domain`) and update the commission, cookie, status and EPC. Stores that no longer appear get `accessStatus='missing'`. Offers whose store isn't linkable get `status='inactive'`, `inactiveReason='store'` so they disappear from public pages; when the store becomes linkable again the sync re-activates exactly those (affiliated, reason `store`) offers. Finally, log a summary.

### W4: Daily transaction sync (04:00 IST)
Read the `updated_since` value stored by the last run, then page through `/transactions`. Upsert each Conversion by `cuelinksTxnId`, and set `clickId = subId` when it's a valid ObjectId. Store the new cursor (`SyncState` key `transactions:updatedSince` = run start − 1 day, so late status changes are re-fetched; first run and any older cursor are clamped to 89 days). Transaction field names are matched leniently (`id|transaction_id`, `sub_id|subid`, `sale_amount|order_amount`, `commission|payout`, …) and `raw` is kept — **verify against a real response once the first transaction exists**.

### W5: CSV import
Columns: `product_slug?, title, brand, category_slug, image_url, store_url, price, mrp, in_stock, spec.<key>...`.
- **Preview:** parse, validate each row (category exists, numbers valid, store recognised by domain), and return the row errors. Nothing is written.
- **Commit:** for each valid row, upsert the product and run W2 steps 3 and 5–8. Max 500 rows, throttled to 5 convert calls/s.
- **Transport:** no multipart. The client reads the file and sends `{csv}` as JSON (max ~1MB). Parser: `services/csv.js`; logic: `services/importer.js`; offer upsert shared via `services/offerUpsert.js`. Invalid rows are skipped on commit; imported products stay `draft`. CLI: `scripts/importCsv.js <file> [--commit]`.

### W6: Nightly recompute (02:00 IST)
For each published product:
- `lowestPrice` = min(price of active in-stock offers),
- `valueMetric`,
- computed sub-scores,
- `sanaviaScore` = Σ weight·score / Σ weight.

Order: first mark active offers with `lastCheckedAt` older than 14 days (or never checked and created >14 days ago) as `stale`, then recompute, so stale offers are excluded from `lowestPrice`. Re-saving the link via Quick Add makes an offer active again.

### Scoring (`services/scoring.js`)
- **Manual sub-scores:** entered by the admin, 0–100.
- **Computed sub-scores:** percentile of the spec within the category, inverted when `compareBetter='low'`.
- **Value score:** 100 − percentile(valueMetric) within the category (cheaper per unit = higher).
- Scores are explained on `/editorial-policy`.

## 6. Frontend

### Routes
| Route | Rendering | Key components |
|---|---|---|
| `/` | ISR 10 min | Hero, GoalPicker, ChipRow (quick, budget), ProductCarousel (top ranked), ArticleGrid |
| `/products` | SSR (reads searchParams) | FilterBar (built from Category.specFields), SortSelect, ProductCard grid, Pagination |
| `/c/[slug]` | ISR 1 h | CategoryIntro, the same finder, FAQ (FAQPage JSON-LD) |
| `/p/[slug]` | ISR 30 min, revalidated on admin save | Gallery, ScorePanel, SpecTable, OfferTable, ValueMetric, PriceChart, ProsCons, Disclaimer, Similar |
| `/compare` | Client | CompareTable (best value highlighted per row) |
| `/wishlist` | Client | localStorage list |
| `/blog`, `/blog/[slug]` | ISR | ArticleBody (MDX-lite with `[product:slug]` embeds) |
| `/about /contact /privacy /terms /disclosure /editorial-policy` | Static | |
| `/admin/**` | Client | Admin shell, DataTable, ProductForm (dynamic spec fields), QuickAddLink, ImportWizard, Charts |

### ProductCard (unboxparadigm-style density, our own visuals)
Image · brand · title · **Sanavia Score** ring · 2–3 key specs · value metric chip (e.g. "₹2.9/g protein") · lowest price + MRP strike-through + "Lowest at <Store>" · [Visit store →] (`/go/...`) · [Details] · ♡ · ⇄ compare.

### Design system
- **Feel:** calm, clean, clinical-but-warm. A **light theme** (it replaces the current dark one).
- **Colours:**

| Token | Hex | Used for |
|---|---|---|
| sage | `#5E8C6A` | primary |
| deep teal | `#1F4E4A` | headings and dark UI |
| cream | `#FAF7F2` | background |
| mist | `#EEF3EF` | cards and sections |
| apricot | `#F2A65A` | CTAs, always with dark text |
| ink | `#1E2422` | body text |
| score green | `#2E7D4F` | scores ≥80 |
| score amber | `#C98A1B` | scores 50–79 |
| score red | `#B5473A` | scores <50 |

- **Type:** *Outfit* for headings, *Inter* for body (both already loaded). Numbers use tabular figures.
- **Shape:** 12–16 px radius, soft shadows, generous whitespace, rounded (bouba) icons from lucide.
- **Logo:** the "Sanavia" wordmark with a leaf and path mark.
- **Tailwind:** define the tokens in `globals.css` (`@theme`), and remove the `data-theme="dark"` default.

### SEO
- `generateMetadata` per page.
- `app/sitemap.ts` and `app/robots.ts`.
- JSON-LD helpers in `lib/seo.ts`: `Product` (brand, image, `aggregateRating` **omitted** — we have no user reviews), `AggregateOffer` (lowPrice, highPrice, offerCount, priceCurrency INR), `BreadcrumbList`, `Article`, `FAQPage`.
- Filter pages: canonical URL is the base category unless the filter combination is whitelisted.
- The Cuelinks verification meta stays in `app/layout.tsx`.

## 7. Security and compliance
- Secrets only in `backend/.env` and in Render's environment settings. The frontend has only `NEXT_PUBLIC_API_URL`.
- `helmet`, CORS locked to `FRONTEND_URL`, rate limits (`/api/*` general, `/go` strict, admin login 5/min).
- IP stored as `sha256(ip + IP_HASH_SALT)`.
- `claimGuard.js`: a regex list (cure|treat|prevent|heal|guarantee|100% safe|no side effects). The admin UI warns on product and article save. The API doesn't block.
- Disclaimer and disclosure components are required on product and article layouts.

## 8. Testing
- **Backend:** `node:test` + `mongodb-memory-server` for services (scoring, pricing, URL normalisation, claimGuard) and the `/go` + `/links/preview` controllers (mock Cuelinks with `nock` or a fetch stub).
- **Frontend:** `npm run lint` + `next build` must pass. A manual QA checklist per phase in tasks.md.
- **Smoke script:** `scripts/smoke.js` hits `/api/public/products`, a product page and one `/go` link, and asserts a 302 to a cuelinks/store domain.

## 9. Deployment
- **Backend on Render:** add `CUELINKS_API_KEY`, `IP_HASH_SALT`, `ADMIN_EMAIL`. Remove Kafka, SMTP and Cloudinary variables if unused. Cron runs in-process (node-cron) guarded by Redis locks.
- **Frontend:** existing host, `NEXT_PUBLIC_API_URL` pointing to the backend.
- **Free-tier sleep:** Render's free tier makes the first `/go` slow after idle. Consider a paid instance or an uptime ping before launch.
