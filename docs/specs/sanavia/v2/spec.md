# Sanavia v2: Product Spec (Requirements)

> **Status:** Draft v1, 2026-12-24. **Branch:** `phase-2` (cut from `main`).
> Related: [design.md](design.md) (how it's built), [tasks.md](tasks.md) (step-by-step work).
> Builds on v1: [../spec.md](../spec.md) (FR-1 to FR-29). Numbering continues from FR-30.
> Category list: [../category-tiers.md](../category-tiers.md).

## 1. Summary

v1 is live on sanavia.in: 349 offers from 9 Shopify stores, 16 product types, a product price chart that is still empty. v2 has three workstreams:

| # | Workstream | Why |
|---|---|---|
| **A** | **Daily price tracking** for Shopify-feed stores, with a price-history graph | Prices go out of date. The nightly job marks an offer **stale** after 14 days without a check, so every imported offer disappears on **2027-01-07** unless prices are refreshed. |
| **B** | **Category groups**: 11 Tier 1 groups above the product types, group pages, grouped menu, noindex rules | The menu lists 16 product types flat. It needs to scale to ~150 types and rank for broad searches. |
| **C** | **Buying guides and scoring formulas** for each product type | Scores need to be based on the factors that matter for each type (₹ per gram of protein, EPA + DHA, clinical validation…), explained openly, with sources. This is what Google and readers trust. |

Order of work: **A, then B, then C.** A has a deadline; C needs B's types and A's fresh prices.

## 2. Goals and non-goals

**Goals**
- G5: Every feed offer has a price checked within the last 24 hours.
- G6: Every product page builds a price history that can show 6 months or more.
- G7: The site is organised as groups → types, and the menu stays usable at 150+ types.
- G8: Every live product type has a published scoring sheet, a formula and a guide with sources.
- G9: No page claims a fact we can't back up: no made-up scores, discounts or reviewers.

**Non-goals (v2)**
- Price history before the first refresh. Shopify feeds only give today's price, so there is no backfill.
- Price tracking for non-Shopify stores (HealthKart, Nutrabay, Amazon…). Later, per store, after checking its terms.
- Price-drop email alerts (needs consent and an email provider).
- Tier 2 groups' content. They are created hidden in B; content comes later.
- Writing guides for all ~150 types. C ships the method and the first 5 guides.

## 3. Functional requirements

Notation: **FR-x** = requirement. Acceptance criteria use *WHEN / THEN*.

### 3.1 Workstream A: Daily price tracking

- **FR-30 Daily price refresh.** At 03:30 IST, for every store with a Shopify feed, fetch the feed and update the matching offers' `price`, `mrp`, `inStock` and `lastCheckedAt`.
  - It updates existing offers only. It never creates products, never changes text and never calls Cuelinks.
  - Matching: the offer's `storeUrl` product handle, and its `?variant=` id when present. Otherwise the product's single variant.
  - *WHEN* a feed price differs from the stored price *THEN* the offer is updated, its product's `lowestPrice` recomputed and its page revalidated.
- **FR-31 Price history, changes only.** *WHEN* an offer's price **or stock status** changes *THEN* one `PriceHistory` row is added (offer, product, store, price, in-stock, date). Unchanged nights add nothing. History is kept indefinitely.
- **FR-32 Price sanity check.** *WHEN* a new price differs from the stored price by more than 70% *THEN* it is not applied. The offer keeps its old price and the new one waits in an admin queue (approve / reject). This catches feed glitches and pack-size changes.
- **FR-33 Missing products.** *WHEN* an offer's product or variant is missing from a successful feed fetch on 3 runs in a row *THEN* the offer becomes `inactive` with reason `gone`. *WHEN* it reappears *THEN* it is reactivated.
- **FR-34 Store failures are isolated.** A store whose feed fails (403, timeout, bad JSON) is retried once, then skipped and logged. The other stores still update. Offers of a failed store are **not** marked checked, so the normal 14-day stale rule still protects users from old prices.
- **FR-35 Run report and controls.** Each run is saved with: stores checked / failed, offers checked, prices changed, stock changes, anomalies, missing, duration and database size (data + indexes, MB). The admin dashboard shows the last run, a run history (last 30) and a **Run now** button. Run now refuses if a run is already in progress.
- **FR-36 Price graph.** On the product page:
  - The line runs from the first data point **to today**. Each price holds until the next change.
  - Range buttons: 1M, 3M, 6M (default), All. A range is offered only if there is history to fill it.
  - Line per store, toggled by a "By store" switch. The default is one line for the lowest in-stock price.
  - Out-of-stock periods are shaded.
  - Stats: lowest, average and current for the selected range.
  - It appears once the offer has at least 7 days of history. A shorter history shows "Tracking since <date>" instead.
- **FR-37 Honest price badges.** On product cards and pages:
  - "**Lowest in 90 days**": only when the product has ≥ 90 days of history and today's lowest price is the 90-day minimum.
  - "**₹X less than last month**": only when today's price is below the 30-day average by at least 5%, with ≥ 30 days of history.
  - No badge ever compares against MRP alone ("70% off") because MRPs are set by brands. (MRP stays visible in the price table as today.)

### 3.2 Workstream B: Category groups

- **FR-40 Two-level tree.** A category is a **group** (top level) or a **type** (under a group). Products belong to types only.
- **FR-41 Seed the full list.** Create the 11 Tier 1 groups and all their types from `category-tiers.md` (about 152 after merging duplicates), and the 11 Tier 2 groups (types later). The 16 existing types move under their group: Supplements & Nutrition (Protein Powder, Multivitamin, Omega-3); Home Health Devices (BP Monitor, Pulse Oximeter, Thermometer, Glucometer, **Smart Scale**); Fitness Equipment (Dumbbells, Yoga Mat, Treadmill); Wearables & Trackers (Smartwatch, Fitness Band, Smart Ring); Sleep (Mattress, Pillow). Existing `/c/<slug>` URLs do not change.
- **FR-42 Show only what has products.** A type is **visible** when it has ≥ 5 published products. A group is visible when it has ≥ 1 visible type. Recomputed nightly and after each import or refresh. Hidden categories return 404 on the site and are left out of the menu and sitemap; the admin still sees them.
- **FR-43 Menu.**
  - Desktop: a panel listing visible groups, each with its up-to-5 largest types and "See all →" (the group page).
  - Mobile: an accordion of groups, each expanding to its types.
  - Groups are ordered by `order`, then by product count.
- **FR-44 Group page** at `/c/<group-slug>`: intro, type cards (name, product count, "from ₹X", top pick), top-scored products across the group, the group's guides, FAQ. Indexed when the group is Tier 1 and visible.
- **FR-45 Type page** keeps its URL and content, and gains a breadcrumb Home › Group › Type (also in JSON-LD) and a "How to choose" link to its guide (once one exists).
- **FR-46 Index rules (noindex).**
  - Tier 2 groups and their types: `noindex, follow`, labelled sections, not in the sitemap.
  - Type pages with fewer than 5 products: hidden (FR-42).
  - **Thin product pages** (no summary and fewer than 3 filled specs): `noindex, follow` until enriched, and left out of the sitemap.
- **FR-47 Other places.** The homepage tiles show groups. The footer lists groups. Finder filters, the admin product form and Quick Add list **types only**, grouped under group headings.
- **FR-48 Importer follows the tree.** The feed classifier maps products to type slugs. Products that match a hidden type are still imported (they make the type visible once it has 5). Tier 2 rule-breakers stay excluded until the owner decides otherwise.

### 3.3 Workstream C: Facts, scoring formulas and guides

**C0. Where facts and scores come from (evidence policy)**

Everything that decides a score, a factor, a weight, a lookup table or a statement in a guide comes from the **most scientifically trusted sources available on the open internet**, cited with a working link. Store and brand marketing text is never a source.

| Level | Source (in order of trust) | Used for |
|---|---|---|
| E1 | Government and regulators: ICMR-NIN (RDA / safe upper limits, Dietary Guidelines for Indians), FSSAI regulations, NIH Office of Dietary Supplements, EFSA scientific opinions, WHO / FAO (protein-quality reports) | Doses, safe limits, protein quality, what a label must declare |
| E2 | Systematic reviews and meta-analyses (Cochrane, PubMed-indexed), position stands of scientific societies (e.g. ISSN) | Whether a factor matters, comparisons between kinds |
| E3 | Standards and validation registries: STRIDE BP / validated-device lists (BP monitors), ISO 81060-2, ISO 80601-2-61 (oximeters), ISO 15197 (glucometers) | Device accuracy factors and per-product validation |
| E4 | Independent testing and certification: IFOS (fish oil), Informed Sport / Informed Choice, NSF Certified for Sport, USP Verified, published independent lab tests | Per-product purity and label-accuracy factors |
| L | The product's **official label / spec panel** (nutrition table, mandatory declarations), shown as "declared by the brand" | Per-product numbers only: protein per serving, servings, EPA + DHA, cuff size… Never claims, never marketing text |

Rules:
- Each type's scoring sheet lists every source with title, publisher, URL, level and date accessed. Every URL is opened and checked before it's cited.
- A factor or lookup value without an E1–E3 source is not used. Where the evidence is limited or mixed (e.g. yeast protein), the sheet says so and scores it conservatively.
- Not accepted as sources: brand or store pages (except their label panel, level L), influencer content, forums, Wikipedia, AI-generated summaries, sites selling the product.

**C1. Product facts**
- **FR-50 Descriptions are not stored.** Import and refresh read the store's product text **in memory** only to find the label panel; the text itself is discarded. Only the extracted label numbers are kept, plus a hash of the text so extraction reruns when the label changes.
- **FR-51 Extract label facts.** For each type, parsers read only the label / spec panel and fill the type's specs (e.g. protein per serving, servings per pack, protein source, EPA + DHA per serving, cuff range, warranty). Each fact records its level (`L` label, `E4` independent test, `admin`) and its URL. Admin-entered facts are never overwritten. Facts the parser is unsure of go to an admin review queue instead of being saved.
- **FR-51a Independent verification.** Where an E3/E4 registry covers a product (validated BP monitor list, IFOS, Informed Sport, NSF, USP), the product's listing there is recorded with its URL and check date and used by the scoring sheet. Where a registry result disagrees with the label, the registry wins and the page shows both.

**C2. Scoring formulas**
- **FR-52 One scoring sheet per type, approved first.** Each type's sheet lists its factors, weights, how each factor is measured and a source for why it matters. It is reviewed and approved by the owner **before** it goes live. Until then the type shows no score.
- **FR-53 Factor methods:**
  - `percentile`: rank within the type (existing method), e.g. protein per 100 g.
  - `value`: price per unit that matters (₹ per gram of protein, ₹ per gram of EPA + DHA, ₹ per day), cheaper = better.
  - `lookup`: a fixed table from a fact to a score, e.g. protein source → protein-quality score.
  - `bool`: yes = 100, no = 0, e.g. "independent lab report published".
  - `target`: closeness to a target range, with a penalty past a safe limit, e.g. vitamin D dose vs the ICMR-NIN RDA and the upper limit.
  - `manual`: set by the admin, with a written reason.
- **FR-54 No score without data.** A product gets a Sanavia Score only if the factors that have data make up at least 70% of the total weight. Otherwise it shows "Not enough data to score" with what's missing.
- **FR-55 Popularity is a badge, not a score factor.** "Popular" comes from store rating count (when the store page shows one) and Sanavia clicks in the last 30 days.
- **FR-56 Picks.** For each type: Best overall (highest score), Best value (highest value factor among products scoring ≥ 60), Best quality (highest score ignoring the value factor), Most popular, plus picks defined in the sheet (e.g. Best vegan = best overall where protein source is plant or yeast). Picks recompute nightly.
- **FR-57 Scores are explained.** Each product page shows the score breakdown (factor, weight, value, factor score) and links to the type's "How we score" section. `/editorial-policy` explains the methods.

**C3. Guides**
- **FR-58 One guide per type.** Sections:
  1. What matters when choosing (the factors, in plain language).
  2. Kinds compared (e.g. whey concentrate vs isolate vs plant blend vs yeast protein), as a table of facts with sources.
  3. How we score (the sheet).
  4. Picks (auto-updating, FR-56).
  5. Buying checklist.
  6. FAQ (also as FAQPage JSON-LD).
  7. Sources.
  - Every guide shows its author, reviewer (only if a real person has reviewed it), published and updated dates, and the medical and affiliate disclaimers.
- **FR-59 Live product links.** Guides embed picks and products with shortcodes that render current data at page build: `[product:<slug>]` (exists) and `[picks:<type-slug>]` / `[picks:<type-slug>:<pick-key>]`. A pick that no longer qualifies changes automatically.
- **FR-60 Sources.** Each guide follows the evidence policy (C0): at least 3 sources, at least 2 of them E1 or E2, and every factual statement traceable to a cited source. Each source records title, publisher, URL, level and date accessed. The claim guard (FR-25) runs on guide text.
- **FR-61 Link checker.** Monthly, every external link in published guides is checked. Broken or moved links appear in an admin list. They are never removed automatically.
- **FR-62 Linking.** A type page links to its guide; the group page lists its guides; the guide links back to the type page and its finder.
- **FR-63 Order.** Guides and sheets are done one type at a time: Protein Powder (pilot), Multivitamin, Omega-3, Mattress, Smartwatch. Then by product count.

## 4. Non-functional requirements

- **NFR-7 Refresh cost:** a full refresh of the 9 stores finishes in under 5 minutes, with ≥ 1 s between feed requests to the same store and a clear bot User-Agent.
- **NFR-8 Storage:** price history adds < 50 MB a year at the current catalogue size. The run report shows database size, and the dashboard warns at 400 MB (of 512 MB on the free Atlas tier).
- **NFR-9 Reliability:** a failed refresh never deletes data and never shows a price older than 14 days.
- **NFR-10 SEO:** group pages and guides render on the server, with canonical URLs, breadcrumbs and JSON-LD. The sitemap lists only indexable pages.
- **NFR-11 Compliance:** no "cures / treats / prevents"; brand claims are never copied as fact; scores, picks and badges are generated by the published rules only.

## 5. Success metrics (90 days after A ships)

- ≥ 95% of feed offers checked in the last 24 hours, every day.
- 0 offers going stale while their store's feed is healthy.
- ≥ 5 guides published with ≥ 3 sources each; 0 broken source links older than 30 days.
- Group pages indexed in Search Console and receiving impressions.

## 6. Open questions

1. **Fact extraction with an LLM.** Rule-based parsers will miss many label panels. Using the Claude API for extraction would cost a few hundred rupees per full run at the current catalogue size. Decide after the protein pilot shows the rule-based hit rate.
2. **Reviewer.** Who reviews supplement guides? A qualified nutritionist's review is the strongest ranking signal for health content. Until there is one, guides show the author only.
3. **Popularity data.** Rating counts need a fetch of each product page (Shopify feeds don't include ratings). Check each store's terms before enabling.
4. **Tier 2.** When (if ever) to add content for Tier 2 groups.
