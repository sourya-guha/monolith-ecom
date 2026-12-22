# Sanavia: Implementation Tasks

> From [spec.md](spec.md) and [design.md](design.md). Branch: `affiliate-pivot`.

**How to work through this file**
- Do **one task at a time**, in order, unless a task says it can run in parallel.
- After each task:
  1. Run its **Verify** steps.
  2. Tick the box.
  3. Commit: `<task id>: <title>`.
  4. Stop for review at the end of every phase.
- Use `/next-task` in Claude Code to pick up the next unticked task.
- Legend: **Files** = what changes · **Do** = steps · **Verify** = done when.

**Model per task (to save tokens).** The orchestrator, Opus, gives each task to a subagent on the cheapest model that can do it, then reviews and commits.

| Tier | Model | Tasks |
|---|---|---|
| Easy: mechanical deletes, simple models, static pages | **haiku** | T1.2, T1.3, T1.4, T1.10, T2.5, T2.6, T2.7, T2.12, T5.10 |
| Medium: CRUD, models with indexes, standard UI pages | **sonnet** | T1.5–T1.9, T2.1–T2.4, T2.8–T2.10, T3.4, T3.6–T3.10, T4.1, T4.3–T4.7, T5.1–T5.4, T5.7–T5.9, T6.2–T6.4 |
| Hard: core money path, ranking logic, complex UI state | **opus** | T2.11, T3.1, T3.2, T3.3, T3.5, T4.2, T5.5, T5.6, T6.1 |
| Orchestrator does it directly (tiny) | n/a | T0.x, T1.1, the QA tasks |

---

## Phase 0: Housekeeping
- [x] **T0.1 Create branch and tag.** `affiliate-pivot` branch, `marketplace-v1` tag. *(done 2026-12-22)*
- [x] **T0.2 Cuelinks key + campaign script.** `backend/.env`, `scripts/cuelinks-campaigns.js`. *(done)*
- [x] **T0.3 Deal with stray changes.**
  - **Do:**
    - Commit or discard: `api-load-test.js`, `backend/ml/models/*/weights.json`, the chat pages.
    - Keep the untracked PDFs and `ques.txt` out of git by adding them to `.gitignore`.
  - **Verify:** `git status` shows only intended files.
- [x] **T0.4 Commit docs.**
  - **Files:** `CLAUDE.md`, `docs/specs/sanavia/*`, `.claude/*`, `.gitignore`, `backend/.env.example`, `backend/scripts/cuelinks-campaigns.js`.
  - **Verify:** `git log -1` shows them. `git ls-files | grep .env$` is empty.

## Phase 1: Remove marketplace code
Each task ends with: backend starts (`npm run dev`, no crash), frontend builds (`npm run build`).

- [x] **T1.1 Inventory references.** *(done: extra hits are `app/admin/{orders,users}`, `app/shop`, `app/actions/events.ts`, `seed-products.mjs`, `scripts/seedDummyData.js`, `types/socket.d.ts`, `controllers/admin.controller.js`; assigned to T1.2, T1.4, T1.6, T1.7)*
  - **Do:** grep for `Order`, `cart`, `checkout`, `seller`, `Chat`, `socket`, `kafka`, `recommend`, `UserFeed`, `Affinity` across `backend/` and `frontend/`. Write the list into the PR description or a scratch note.
  - **Verify:** every hit is mapped to a task below.
- [x] **T1.2 Frontend: cart, checkout, orders.**
  - **Files:** delete `app/cart`, `app/checkout`, `app/orders`, `app/shop`, `app/admin/orders`, `app/admin/users` and `app/lib/cart*`. Remove `CartProvider` from `app/layout.tsx`, and the cart icon and badge from `Navbar`.
  - **Verify:** build passes. No `useCart` imports remain.
- [x] **T1.3 Frontend: seller pages and chats.**
  - **Files:** delete `app/seller`, `app/chats` and `lib/socket-context*`. Remove `SocketProvider`. Uninstall `socket.io-client`.
  - **Verify:** build passes.
- [x] **T1.4 Frontend: recommendations, Kafka, customer auth pages.**
  - **Files:** delete `app/recommendations`, `app/api/events`, `lib/kafka.ts`, `lib/tracking.ts` (if Kafka-only), `app/signin`, `app/profile`, `components/GoogleButton.tsx`. Move `app/login` to `app/admin/login`. Uninstall `kafkajs`.
  - **Verify:** build passes. `/admin/login` renders.
- [x] **T1.5 Frontend: slim the auth context down to admin only.**
  - **Files:** `lib/auth-context.tsx`.
  - **Do:** keep `login`, `logout`, `user`, `token`. Remove `register` and `verifyOtp`. Wrap the provider **only** around `app/admin/layout.tsx`, not the whole site.
  - **Verify:** public pages render without the provider.
- [x] **T1.6 Backend: orders, sellers, chat, socket.io.**
  - **Files:**
    - delete `models/Order.js`, `ChatConversation.js`, `ChatMessage.js`,
    - delete `routes/seller.routes.js`, `chat.routes.js`,
    - delete `controllers/seller.controller.js`, `chat.controller.js`,
    - delete `middleware/seller.middleware.js`, `user.middeware.js`,
    - remove the socket.io block and the `http` server wrapper from `server.js` (use `app.listen`),
    - uninstall `socket.io`.
  - **Verify:** the server boots. `GET /api/health` (or similar) returns 200.
- [x] **T1.7 Backend: Kafka and ML.**
  - **Files:** delete `config/kafka.js`, `ml/`, `models/UserFeed.js`, `UserProductAffinity.js`, `UserAnalytics.js`, `ProductAnalytics.js`. Remove ML jobs from `cron/scheduler.js` and the Kafka init from `server.js`. Uninstall `kafkajs` and `@tensorflow/tfjs`. Remove the `ml/models/*` entry from `nodemon.json`.
  - **Verify:** the server boots. `npm ls` shows no tfjs or kafkajs.
- [x] **T1.8 Backend: auth becomes admin only.**
  - **Files:** `controllers/auth.controller.js` (keep `login` only, and reject non-admins with 403), `routes/auth.routes.js`, `utils/otp.js` + `utils/email.js` (delete if unused), `models/User.js` (role enum `['admin']`).
  - **Do:** add `scripts/createAdmin.js` that reads `ADMIN_EMAIL` and an `ADMIN_PASSWORD` prompt or environment variable.
  - **Verify:** admin login returns a token. A non-admin gets 403.
- [x] **T1.9 Backend: user routes.**
  - **Do:** delete `routes/user.routes.js` and `controllers/user.controller.js`, and remove the mount. The product-read parts are rebuilt in T3.4.
  - **Verify:** boots.
- [x] **T1.10 Clean env and deploy config.**
  - **Files:** `backend/.env.example`, `render.yaml`. Remove the Kafka and SMTP variables, and add `CUELINKS_API_KEY`, `IP_HASH_SALT`, `ADMIN_EMAIL`. Delete the scratch files listed in CLAUDE.md, **except `backend/test.js`**: it's the user's interview-practice file, which stays untracked and is never deleted.
  - **Verify:** `grep -ri kafka backend frontend --exclude-dir=node_modules` is empty.
- [x] **T1.11 Phase 1 QA.** Boot both apps, open `/` and `/admin/login`, check the console has no errors. **Stop for review.**

## Phase 2: Schema and services
- [x] **T2.1 Category model + seed.**
  - **Files:** `models/Category.js`, `scripts/seedCategories.js`.
  - **Do:** seed Tier 1: protein, multivitamin, omega-3, BP monitor, pulse oximeter, thermometer, glucometer, smart scale, dumbbells, yoga mat, treadmill, mattress, pillow, fitness band, smartwatch, smart ring. Each has `specFields`, `scoreConfig`, `valueMetric` and `goals`.
  - **Verify:** the seed is idempotent (running it twice makes no duplicates).
- [x] **T2.2 Store model.**
  - **Files:** `models/Store.js` with a `linkable` virtual.
  - **Verify:** unique index on `domain` and `cuelinks.campaignId`.
- [x] **T2.3 Product model.**
  - **Files:** `models/Product.js`. Replace the old one (keep a backup in git history only).
  - **Verify:** indexes created. Slug uniqueness is enforced.
- [x] **T2.4 Offer + PriceHistory models.**
  - **Files:** `models/Offer.js`, `models/PriceHistory.js`.
  - **Verify:** the unique `{productId, storeId}` index rejects duplicates.
- [x] **T2.5 Click + Conversion models.**
  - **Files:** `models/Click.js` (TTL index), `models/Conversion.js`.
  - **Verify:** indexes exist in Mongo.
- [x] **T2.6 Article model.**
  - **Files:** `models/Article.js`.
- [x] **T2.7 `services/slug.js`.**
  - **Do:** lowercase, transliterate ₹ → "rs", collapse dashes. Ensure uniqueness with `-2`, `-3`.
  - **Verify:** unit test.
- [x] **T2.8 `services/cuelinks.js`.**
  - **Do:** ping, listCampaigns, convertLink, listTransactions, requestAccess. Add retry/backoff and an 8 s timeout. Never log the key.
  - **Verify:** `node -e "require('./services/cuelinks').ping().then(console.log)"` prints the publisher. A unit test with a stubbed fetch covers the 429 retry.
- [x] **T2.9 `services/url.js`.**
  - **Do:** `normaliseStoreUrl` (strip `utm_*`, `fbclid`, `gclid` and the hash) and `hostToDomain` (drop `www.` and `m.`, fall back to the parent domain).
  - **Verify:** unit tests for amazon.in, m.muscleblaze.com and shop.x.com.
- [x] **T2.10 `services/pricing.js`.**
  - **Do:** `recomputeProduct(id)` → lowestPrice, lowestOfferId, offerCount, valueMetric. `recordPriceChange(offer, oldPrice)`.
  - **Verify:** unit test with 3 offers (one out of stock, one inactive).
- [x] **T2.11 `services/scoring.js`.**
  - **Do:** percentile helper, computed sub-scores, value score, `sanaviaScore`.
  - **Verify:** unit test on a 5-product fixture.
- [x] **T2.12 `services/claimGuard.js`.** Returns the flagged words. **Verify:** unit test.

  *(T2.7–T2.12 can run in parallel once the models exist.)*
- [x] **T2.13 Phase 2 QA.** `node --test` passes, seed runs. **Stop for review.**

## Phase 3: Affiliate core (Cuelinks)
- [x] **T3.1 Campaign sync job (W3).**
  - **Files:** `cron/jobs/syncCampaigns.js`, scheduler entry (03:00 IST), Redis lock, and `POST /api/admin/stores/sync`. Reuse the paging from `scripts/cuelinks-campaigns.js`.
  - **Verify:** after a run, the Store count is about 645, and open health stores (e.g. muscleblaze.com) have `accessStatus='open'`.
- [x] **T3.2 Check how subId gets attached.**
  - **Do:**
    1. Call `convertLink` for one MuscleBlaze product with `subid: 'test123'` and without it.
    2. Compare the two `tracking_url`s and work out whether the subid is a URL parameter we can append ourselves.
    3. Write the result into design.md W1 step 6 and spec Q2.
  - **Verify:** the decision is documented.
- [x] **T3.3 `/go/:offerId` (W1).**
  - **Files:** `routes/go.routes.js`, `controllers/go.controller.js`, `services/botFilter.js`, rate limit, Redis cache.
  - **Verify:**
    - `curl -I /go/<id>` → 302 with a Cuelinks or store `Location`.
    - A Click row exists.
    - A bot UA → 302 with no Click.
    - An inactive offer → 302 to the product page.
- [x] **T3.4 Public catalog API.**
  - **Files:** `routes/public.routes.js`, `controllers/public/*.js`.
  - **Do:** build `GET /categories`, `/products` (filters, sort, facets, paging), `/products/:slug`, `/products/:slug/price-history`, `/compare`, `/articles`, `/articles/:slug` and `/sitemap-data`, with Redis caching and invalidation helpers.
  - **Verify:** curl each one. Filters work together, e.g. category + maxPrice + spec.
- [x] **T3.5 Admin: link preview (W2 steps 1–4).**
  - **Files:** `controllers/admin/links.controller.js`, `POST /api/admin/links/preview`.
  - **Verify:**
    - A MuscleBlaze URL → `store.slug='muscleblaze'`, `affiliated:true`.
    - An unknown domain → `store:null`.
    - A paused store → returns its status.
- [x] **T3.6 Admin: offer upsert (W2 steps 5–8).**
  - **Files:** `controllers/admin/offers.controller.js`.
  - **Verify:**
    - The second save for the same product+store updates the offer instead of duplicating it.
    - A price change writes PriceHistory.
    - `lowestPrice` updates.
    - The cache is invalidated.
- [x] **T3.7 Admin: product, category and article CRUD.**
  - **Files:** `controllers/admin/products|categories|articles.controller.js`, `validate.js` middleware.
  - **Verify:** create → publish → it appears in `/api/public/products`.
- [x] **T3.8 Transaction sync (W4).**
  - **Files:** `cron/jobs/syncTransactions.js` (04:00 IST), the cursor stored in Mongo or Redis.
  - **Verify:** a run with no transactions does nothing and has no errors. A stubbed transaction with a subId links to its Click.
- [x] **T3.9 Nightly recompute (W6).**
  - **Files:** `cron/jobs/nightlyRecompute.js` (02:00 IST).
  - **Verify:** scores and stale flags update on fixture data.
- [x] **T3.10 Analytics API.**
  - **Do:** build `GET /api/admin/analytics/summary` with clicks/day, by store, by product, conversions and commission.
  - **Verify:** the numbers match a manual Mongo count.
- [x] **T3.11 Phase 3 QA + smoke script.**
  - **Files:** `scripts/smoke.js`.
  - **Verify:** the smoke test passes against local. **Stop for review.**

## Phase 4: Admin UI (manual link submission lives here)
- [x] **T4.1 Admin shell.**
  - **Do:** `app/admin/layout.tsx` with the auth guard, sidebar (Dashboard, Quick Add Link, Products, Stores, Import, Articles) and logout.
  - **Verify:** redirects to `/admin/login` without a token.
- [x] **T4.2 Quick Add Link page** at **`/admin/links/new`**, with a `QuickAddLink` component:
  - URL input → preview card showing store logo, campaign status pill, ✓/✗ affiliated and the tracking URL.
  - Product picker (search + suggested matches) or "Create new product" (title, brand, category, image URL).
  - Price, MRP and in-stock fields, then Save. Show the claim-guard warning if needed.
  - After saving: a success toast with a link to `/p/<slug>`, plus "Add another store for this product".
  - **Verify:** the end-to-end flow creates a live offer, visible on the product page after revalidation.
- [x] **T4.3 Products list + editor.**
  - **Do:**
    - A DataTable with search and filters by category and status.
    - A ProductForm with **dynamic spec fields** from the category, score sliders, pros and cons, goals, the supplement block and certifications.
    - An **Offers tab** that reuses `QuickAddLink` in product-fixed mode.
  - **Verify:** edit → save → the public page updates.
- [x] **T4.4 Stores page.**
  - **Do:** a table showing commission, cookie, status and EPC, with a "Sync now" button and an active toggle.
  - **Verify:** the toggle hides that store's offers on public pages.
- [x] **T4.5 CSV import wizard (W5).**
  - **Do:** upload → preview table with row errors → commit → summary. Add `scripts/importCsv.js` as a command-line version.
  - **Verify:** a 20-row sample CSV imports with 0 errors.
- [x] **T4.6 Articles editor.**
  - **Do:** a Markdown editor with preview, `[product:slug]` embeds, SEO fields, author and reviewer, and the claim-guard warning.
- [x] **T4.7 Dashboard.**
  - **Do:** KPI tiles (clicks, conversions, commission, EPC), a clicks/day chart, top products and stores.
- [x] **T4.8 Phase 4 QA.** *(automated part done 2026-12-23: 67/67 backend tests, frontend build OK. Still to do: the hands-on "5 products via Quick Add" check, once MONGO_URI points to a separate dev database.)* Add 5 real products through Quick Add from 3 different stores. **Stop for review.**

## Phase 5: Public site
- [x] **T5.1 Design tokens.**
  - **Do:** in `globals.css`, add the `@theme` colours and radii from design.md §6, switch to the light theme, and drop `data-theme="dark"` in `layout.tsx`. **Keep the Cuelinks meta.** Set the metadata title to "Sanavia: the healthy way to choose".
  - **Verify:** visual check.
- [x] **T5.2 Header, footer and logo.**
  - **Do:**
    - **Header:** logo, Finder, Categories menu, Guides, search, wishlist count and compare count.
    - **Footer:** category links, the legal pages, the affiliate disclosure and the medical disclaimer.
- [x] **T5.3 Shared components.**
  - **Do:** ScoreBadge/ring, ProductCard, OfferTable (with the "Lowest at" logic and `rel="sponsored nofollow noopener"`), ValueMetricChip, Disclaimer, Chips, Breadcrumbs.
  - **Verify:** a storybook-like test page at `/dev/components`, removed before launch.
- [x] **T5.4 Home page** (`/`): hero, GoalPicker, quick chips, budget chips, top-ranked carousel and latest guides.
- [x] **T5.5 Finder** (`/products`): FilterBar built from specFields, URL-synced state, sort, facet counts, pagination and an empty state.
  - **Verify:** the back button restores filters.
- [x] **T5.6 Product page** (`/p/[slug]`): all FR-5–FR-10 blocks, ISR + on-demand revalidation (the admin save calls `revalidatePath` through a protected Next route).
- [x] **T5.7 Category landing** (`/c/[slug]`): intro, embedded finder, FAQ.
- [x] **T5.8 Compare + wishlist:** the `lib/storage.ts` hooks plus the pages.
- [x] **T5.9 Blog list + article page:** product embeds, author box, reviewed date, sources.
- [x] **T5.10 Static pages:** about, contact (reuse `ContactForm`), privacy, terms, disclosure, editorial-policy.
- [x] **T5.11 Phase 5 QA:** *(automated part done 2026-12-23: build OK with 29 routes, eslint 0 errors. Still to do by hand: Lighthouse and a 360px mobile check in a browser, against a dev database.)*
  - Lighthouse ≥ 90 for performance, SEO and accessibility on the home page and one product page.
  - Mobile check at 360 px.
  - **Stop for review.**

## Phase 6: SEO and compliance
- [x] **T6.1 JSON-LD helpers** in `lib/seo.ts` (Product + AggregateOffer, Breadcrumb, Article, FAQPage).
  - **Verify:** Google Rich Results Test passes on a product page.
- [x] **T6.2 `generateMetadata`** for every route: Open Graph images, canonical URLs, the filter-page canonical rules.
- [ ] **T6.3 Sitemap and robots:** `app/sitemap.ts` (from `/sitemap-data`) and `app/robots.ts` (disallow `/admin` and `/go`).
- [ ] **T6.4 Compliance pass:** the disclosure sits above every OfferTable, a disclaimer is on every product and article, and the claim guard is run over all seeded content.

## Phase 7: Content and launch
- [ ] **T7.1 Seed content:**
  - At least 30 products across protein, multivitamin, BP monitor, oximeter, smartwatch and mattress, using **open** stores (spec §8).
  - At least 5 guides.
- [ ] **T7.2 Deploy:** set the Render environment variables, deploy backend and frontend, and run `scripts/smoke.js` against production.
- [ ] **T7.3 Verify tracking end to end:**
  - Click a live `/go` link and buy nothing.
  - Check the click shows in Cuelinks reports within 24 h.
- [ ] **T7.4 Search Console:** verify the domain and submit the sitemap.
- [ ] **T7.5 Cuelinks applications:**
  - Re-run `scripts/cuelinks-campaigns.js`.
  - Re-apply to the stores that were paused (Myprotein, Flipkart, Netmeds, Avvatar, Nakpro, Shark Ninja) if they're no longer paused.
  - Check the Amazon application status.

## Backlog (post-launch)
- Price feeds or automated price checks per store (check each store's terms first).
- Deals and coupons section from Cuelinks `/offers` (`read:offers`).
- Tier 2 categories, then Tier 3 personal care.
- Ask-style assistant ("Which protein for a beginner under ₹2,000?").
- Email alerts for price drops (needs consent and an email provider).
