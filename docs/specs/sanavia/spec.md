# Sanavia: Product Spec (Requirements)

> **Status:** Draft v1, 2026-12-22. **Branch:** `affiliate-pivot`.
> Related: [design.md](design.md) (how it's built), [tasks.md](tasks.md) (step-by-step work).

## 1. Summary

Sanavia ("the healthy way") is an Indian **health & wellbeing product finder**. Visitors pick a goal, a budget and specs. They see products with scores and prices across stores, then click out to buy. Each click goes through **Cuelinks**, which tracks the sale, and Sanavia earns a commission.

The model is unboxparadigm.com (laptop finder): scored cards, filters by goal / budget / spec, a price list per store, compare, wishlist, and a blog. We copy that **structure only**. Branding, text, scores and visuals are our own.

## 2. Goals and non-goals

**Goals**
- G1: Earn affiliate revenue. Track every outbound click and match it to Cuelinks conversions.
- G2: Rank on Google for high-intent searches like "best whey protein under ₹2000" and "best BP monitor India".
- G3: Let the admin add a product and its affiliate links in under 2 minutes.
- G4: Be trustworthy: transparent scores, disclosures, no medical claims.

**Non-goals (v1)**
- Selling anything directly. No cart, checkout, payments, orders or sellers.
- Customer accounts. Wishlist and compare live in localStorage.
- Real-time scraping of store prices. Prices are entered or imported by the admin, and automation comes later.
- Mobile apps.

## 3. Users

| Persona | Need |
|---|---|
| **Shopper** (main user) | "Which protein, BP monitor or mattress should I buy, and where is it cheapest?" |
| **Admin** (site owner) | Add products, paste store links, see clicks and earnings |
| **Search engine** | Crawlable, structured, fast pages |
| **Affiliate reviewer** (Cuelinks or brand) | A legitimate content site with disclosure, privacy and contact pages |

## 4. Scope: categories

**Tier 1 (launch)**
- Nutrition & supplements: whey/plant protein, multivitamin, omega-3, creatine, collagen, electrolytes.
- Home health devices: BP monitor, pulse oximeter, thermometer, glucometer, nebulizer, weighing/smart scale.
- Fitness equipment: dumbbells, resistance bands, yoga mats, treadmills, exercise cycles.
- Sleep: mattresses, orthopedic pillows.
- Wearables: fitness bands, smartwatches, smart rings.

**Tier 2:** massagers and massage guns, ergonomic chairs and standing desks, air and water purifiers, healthy kitchen (juicers, bottles).

**Tier 3:** personal care (skincare, oral care, grooming).

**Excluded (hard rule):**
- makeup,
- prescription medicines,
- Ayurvedic or herbal "cure" products,
- fat burners and testosterone boosters,
- sexual wellness,
- baby health.

## 5. Functional requirements

Notation: **FR-x** = requirement. Acceptance criteria use *WHEN / THEN*.

### 5.1 Discovery
- **FR-1 Home page**
  - Hero with "Find the right health product for you".
  - Goal picker: Heart & BP, Fitness & muscle, Sleep, Weight & diet, Stress & mind, Back & posture, Daily nutrition, Elderly care.
  - Quick-filter chips, budget chips, top-ranked list and latest guides.
  - *WHEN a goal is clicked THEN the user lands on `/products?goal=<slug>` with results.*
- **FR-2 Finder** (`/products`)
  - Filters: category, goal, budget range, brand, store, category-specific specs (e.g. protein per serving, Bluetooth, cuff size), and in-stock only.
  - Sorting: Sanavia score, value, lowest price, newest.
  - Every filter lives in the URL query, so a filtered result is shareable and indexable.
  - *WHEN filters change THEN the URL updates and results re-render without a full page reload.*
  - *WHEN no results THEN show "No matches" plus the closest relaxed filter.*
- **FR-3 Search**: text search over title, brand and category, with typo tolerance on brand names.
- **FR-4 Category pages** (`/c/<slug>`): an SEO landing page with an intro, a filter set and an FAQ.

### 5.2 Product page (`/p/<slug>`)
- **FR-5** Show:
  - images, title, brand, category,
  - **Sanavia Score** (0–100) and sub-scores (category-specific, e.g. *Value, Purity/Label transparency, Certifications* for supplements; *Accuracy, Ease of use, Value, Build* for devices),
  - key specs,
  - pros and cons,
  - a "Who it's for" note.
- **FR-6 Store price table:**
  - One row per Offer: store logo, price, MRP strike-through, discount %, stock status, "Visit <Store>" button.
  - The row with the lowest price in stock is marked **"Lowest at <Store>"**.
  - "Prices last checked <relative time>" note.
- **FR-7 Value metric:**
  - Supplements show **₹ per serving** and, for protein, **₹ per gram of protein**.
  - Devices show **₹ per year of warranty** where meaningful.
- **FR-8 Price history** chart (min, avg, current) once at least 2 data points exist.
- **FR-9** Similar products (same category, close price and score). Add to compare, add to wishlist.
- **FR-10** Disclaimer block. Supplements: "Consult a doctor if pregnant, nursing or on medication." Devices: "For home monitoring, not a diagnosis."

### 5.3 Compare and wishlist
- **FR-11** `/compare?ids=a,b,c` shows up to 4 products side by side, and highlights the best value in each spec row.
- **FR-12** Wishlist and compare are stored in localStorage. A header badge shows the count. No login.

### 5.4 Affiliate click-out
- **FR-13** Every "Visit store" button points to `/go/<offerId>`, never directly to a store.
- **FR-14** `/go/<offerId>`:
  1. logs a Click,
  2. redirects (302) to the Offer's affiliate URL with a subId that identifies the click,
  3. responds in under 150 ms when the Offer is cached,
  4. *WHEN the offer is missing or its store is inactive THEN redirects to the product page with a notice*,
  5. *WHEN the user agent is a known bot THEN redirects without logging*.
- **FR-15** All outbound links use `rel="sponsored nofollow noopener"` and `target="_blank"`.

### 5.5 Admin (the only logged-in role)
- **FR-16** Admin login (email + password, JWT). No public sign-up.
- **FR-17 Manual link submission ("Quick Add")** at **`/admin/links/new`**:
  1. The admin pastes a store product URL.
  2. The system detects the Store by domain and shows the store's campaign status (open, approved, pending, paused).
  3. The system calls Cuelinks `links/convert` and shows the tracking URL plus an **affiliated ✓/✗** flag.
  4. The admin picks an existing product (searchable) **or** creates a new one inline (title, brand, category, image URL).
  5. The admin enters price and MRP (and stock), then saves. That creates or updates the **Offer**.
  - *WHEN `affiliated=false` THEN show a warning, still allow saving as **inactive**, and exclude it from public pages.*
  - *WHEN the same product + store already has an Offer THEN update it instead of duplicating.*
- **FR-18 Product editor** (`/admin/products/<id>`): edit all fields, specs and scores, and manage the **Offers tab** with the same convert flow inline.
- **FR-19 Bulk import** (`/admin/import`): a CSV of products + offers, with dry-run preview, row errors, then commit.
- **FR-20 Stores** (`/admin/stores`): list synced from Cuelinks (commission, cookie, status, EPC), with a manual logo/active override.
- **FR-21 Analytics** (`/admin`):
  - clicks by day, product and store,
  - conversions and commission from Cuelinks transactions,
  - conversion rate and EPC per store,
  - top products.
- **FR-22 Articles** (`/admin/articles`): a Markdown editor, product embeds via shortcode, SEO fields, author, "reviewed on" date.

### 5.6 Content and compliance
- **FR-23 Required pages:** `/about`, `/contact`, `/privacy`, `/terms`, `/disclosure`, `/editorial-policy` (how scores are made).
- **FR-24** Affiliate disclosure in the footer, plus a one-liner above every store price table.
- **FR-25 Claim guard:** the admin editor warns when the text contains "cure", "treat", "prevent", "heal" or "guaranteed".
- **FR-26** Articles show an author bio, a published and updated date, and sources.

### 5.7 Data sync (background jobs)
- **FR-27** Daily campaign sync: pull Cuelinks campaigns (India) and update Store commission, cookie, access status and EPC.
- **FR-28** Daily transaction sync: pull Cuelinks transactions (`updated_since`), save them as Conversions, and match them to Clicks by subId.
- **FR-29** Nightly: recompute `lowestPrice`, scores and value metrics. Mark offers not checked in 14 days as **stale**, shown with a "price may have changed" badge.

## 6. Non-functional requirements
- **NFR-1 Performance:** product and category pages use ISR or SSR. LCP under 2.5 s on 4G. Images go through `next/image`.
- **NFR-2 SEO:**
  - JSON-LD `Product` + `AggregateOffer` on product pages, `Article` and `BreadcrumbList` elsewhere,
  - sitemap.xml and robots.txt,
  - canonical URLs on filter pages (only goal/category/budget combinations are indexable).
- **NFR-3 Security:**
  - The Cuelinks key and JWT secret stay on the server only.
  - Admin routes require role=admin.
  - `/go` is rate-limited.
  - IPs are stored only as a salted hash.
- **NFR-4 Reliability:** if Cuelinks is down, the site still serves pages and `/go` still redirects from stored URLs. Sync jobs retry with backoff.
- **NFR-5 Accessibility:** WCAG AA contrast, keyboard navigation, alt text.
- **NFR-6 Privacy:** no third-party trackers except analytics. A cookie notice if analytics cookies are used.

## 7. Success metrics (first 90 days after launch)
- At least 150 products across Tier 1 with at least 2 offers each, where available.
- Click-out rate of at least 8% of product-page views.
- At least 1 Cuelinks conversion per 100 click-outs.
- At least 20 indexed guides.

## 8. Launch store list (live Cuelinks data, 2026-12-22)

These are `open` campaigns, so you can link to them today. Status changes, so re-run `node scripts/cuelinks-campaigns.js` before relying on it.

| Sanavia category | Stores (commission, cookie) |
|---|---|
| **Supplements & nutrition** | Wellbeing Nutrition (18%, 30d), Muscletech (4.88%, 30d), Hkvitals (15%, 24h), Hyugalife (10.1%, 30d), Neuherbs (12%, 7d), Steadfast Nutrition (13.5%, 30d), Purenutrition (11.25%, 30d), Fytika (15%, 30d), Swisse (11.25%, 30d), Nutrabay (6.75%, 30d), Muscleblaze (4.5%, 30d), HealthKart (4.5%, 24h), TrueBasics (4.5%, 24h), Gritzo (7.5%, 24h), Big Muscles (3%, 30d), Fitspire (9%, 30d), FuelOne (4.5%, 24h), SuperYou (4.5%, 30d), Horlicks (15%, 30d) |
| **Home health devices** | Dr. Morepen Light Life (48.75%, 30d), Agaro (5.25%, 30d), Ageasy (12.08%, 30d, elderly care) |
| **Wearables** | Ultrahuman (4.99%, 30d), Noise (4.2%, 30d), Boat (6%, 1d), Boult (4.2%, 30d), KOSPET (4.27%, 30d) |
| **Fitness gear** | Boldfit (7.65%, 7d), Cvlife (7.5%, 30d), One8 (3.75%, 30d), Decathlon (2.25%, 30d) |
| **Sleep** | Sleepycat (3%, 7d), Sleepwell (4.5%, 30d), Kurlon (6%, 30d), My Trident (6%, 30d) |
| **Posture & work** | Godrej Interio (3%, 30d) |
| **Healthy home & kitchen** | Dyson (2.1%, 30d), Livpure (₹525/sale, 7d), Milton (10.43%, 7d), Preethi (3.38%, 30d), Lets Beco (15%, 30d) |
| **Personal care (Tier 3)** | World of Asaya (24%, 30d), Forest Essentials (15.75%, 30d), Kama Ayurveda (15%, 30d), Bombay Shaving Co (11.25%, 30d), Perfora (11.48%, 1d), Just Herbs (11.25%, 30d) |
| **Multi-category retailers** | Tata Cliq (4.5%, 7d), Vijay Sales (4.31%, 7d), Moglix (4.5%, **45d**) |

**Pending:** Amazon India (applied 2026-12-22).
**Paused by the store (retry later):** Myprotein, Flipkart, Netmeds, Avvatar, Nakpro, Shark Ninja, Aceblend, earthrhythm.
**Do not use:** Jeena Sikho, Krishna Ayurveda, Zandu Care ("cure"-style products); Sugar and Swiss Beauty (makeup); baby brands.

## 9. Open questions
- Q1: Domain: `sanavia.in` or `.com`? It must match the site registered on Cuelinks.
- Q2: Do the Cuelinks tracking URLs accept a per-click `subid` appended to the stored URL, or must we call `links/convert` for each click? (Checked in task T3.2.)
  - **Answered (T3.2, 2026-12-22):** yes. The tracking URL is `https://linksredirect.com/?cid=<publisher>&source=api&url=<encoded store URL>`; converting with `subid` only adds `&subid=<value>`, everything else is identical. `/go` sets `subid` on the stored `affiliateUrl` itself; no per-click `links/convert` call.
- Q3: Who is the named author or reviewer for health guides (E-E-A-T)?
