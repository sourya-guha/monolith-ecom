# Scoring sheet: Protein Powder

> **Status: DRAFT, awaiting owner approval.** Not seeded, not approved. Until the owner approves it in writing, the category's `scoring.status` stays `draft` and protein products show no v2 score (FR-52).
> T10.4 draft by Agent C, 2026-12-24. Category slug on the live site: `protein`.
> Evidence ids (`P-…`) refer to [../evidence/protein-powder.md](../evidence/protein-powder.md). Methods are defined in FR-53 and `services/scoring.js`.

## What this sheet does and doesn't say

- It ranks protein powders **against each other** on cost, protein quality, label facts and independent testing.
- It does **not** say anyone needs a protein powder. ICMR-NIN says protein powders are unnecessary for normal healthy life and advises getting protein from food combinations (P-E1-02). The type page and guide must say this near the top, with the "Not medical advice" disclaimer.
- **Weights are judgement proposals for the owner, not science.** The evidence supports *which* factors matter and the lookup values; it does not give weights.

## Factors

| # | Key | Factor | Weight (proposal) | Method | Input (spec key) | Why it matters (evidence) | Data from |
|---|---|---|---|---|---|---|---|
| 1 | `value` | Cost of protein | **30** | `value` | `Product.valueMetric` = ₹ per gram of protein (`pricePerGramProtein`, already computed by `services/pricing.js`) | Protein is what the product is bought for; per-gram cost compares packs fairly. Economic factor: no health evidence needed (judgement). | offers (prices) + label (protein per serving, servings) |
| 2 | `quality` | Protein quality | **20** | `lookup` | `proteinSource` → table below | DIAAS is the FAO-recommended measure and the most accurate for single-source proteins (P-E1-03, P-E2-04); values D1/D2 | label ingredient list (L) |
| 3 | `tested` | Independent testing | **15** | `bool`, `params.verifiedBy: ['nsf']`, `missingAs: false` | `Product.verifications` | 69.4% of 36 Indian protein supplements were mislabelled for protein (P-E4-01). NSF Certified for Sport verifies label content incl. protein, contaminants and banned substances (P-E4-04). | registry listing (E4) |
| 4 | `bannedTested` | Banned-substance testing | **10** | `bool`, `params.verifiedBy: ['informed-sport', 'nsf']`, `missingAs: false` | `Product.verifications` | Informed Sport tests every batch for banned substances before release (P-E4-02, P-E4-03). Matters to tested athletes; it does **not** check protein content. | registry listing (E4) |
| 5 | `density` | Protein density | **15** | `percentile` | `proteinPer100g` (fallback for the owner: `proteinPerServingG / servingSizeG × 100`, not built) | Judgement: more protein per gram of powder means less filler per 20–40 g dose (P-E2-01). No source rates density itself (gap G9). | label (L) |
| 6 | `noAddedSugar` | No added sugar | **10** | `lookup` on `addedSugarG` bands (see below) | `addedSugarG` | WHO: free sugars < 10% of energy, ideally < 5% (P-E1-07). FSSAI makes added sugars a mandatory label row (P-E1-05). | label (L) |
| | | **Total** | **100** | | | | |

Changes from the design's worked example (design §4 W10), each for the owner to confirm:
- "Testing & transparency" (25 = 15 + 10) is split into **two testing factors** (15 + 10) and the "no proprietary blend" sub-factor is **dropped**: no E1–E3 source supports it (gap G6). If the owner wants it back, it's a `bool` on a label fact, labelled as a transparency judgement.
- "Clean label" (10) is **added sugar only**, because that is the part with an E1 source.

### Factor 2: protein-quality lookup (`params.table`)

Derived in the evidence file, D1–D3: DIAAS under the FAO regulatory pattern (6 mo–3 y), lower of Herreman 2020 (P-E2-03) and Mathai 2017 (P-E2p-01), capped at 100.

| `proteinSource` | Score | Basis | Certainty |
|---|---|---|---|
| `casein` (incl. milk protein) | 100 | casein 117 / MPC 120 | good |
| `egg` | 100 | egg 101 | good (one pooled value) |
| `whey-isolate` | 85 | whey 85 (pooled) vs WPI 100 | good; **owner option: 100** (Mathai's supplement-grade value) |
| `whey-concentrate` | 85 | whey 85 vs WPC 107 | good; **owner option: 100** |
| `whey-blend` | 85 | as above | good; **owner option: 100** |
| `soy-isolate` | 84 | SPI 84 vs soy 91 | good |
| `pea-rice` | 70 | derived lower bound 77, minus allowance for the lower pea value (D2) | **derived, judgement**; owner option: 77 |
| `pea` | 62 | PPC 62 vs pea 70 | good |
| `brown-rice` | 47 | rice 47 | moderate (pooled, includes feed-grade data) |
| `yeast` | 50 | **placeholder** | **limited independent data** (one rat study, gap G1). The page must say so. Owner option: leave unscored (`null`). |
| `mycoprotein` | 50 | **placeholder** | **no data found** (gap G2) |
| anything else / not declared | `null` | factor counts as missing | — |

Multi-source products (whey + soy + pea + casein…): `proteinSource` is the **first protein in the ingredient list**, because FSSAI requires descending order by weight (P-E1-05, D3). The parser marks such products low-confidence, so each goes to the admin review queue before it's saved.

### Factor 6: added-sugar bands (`params.table` on a banded value)

| Added sugar per serving | Score |
|---|---|
| 0 g | 100 |
| > 0 to 2 g | 60 |
| > 2 g | 20 |

The band edges are judgement (owner). 2 g is about 8% of WHO's ~25 g/day "below 5%" level (P-E1-07). **Build note:** the `lookup` method maps exact values, so this needs either a derived spec `addedSugarBand: 'none'|'low'|'high'` filled by the parser, or a `bands` option on `lookup`. Neither is built yet; to do when the sheet is approved.

## Coverage and missing data (FR-54)

A product gets a score only when the factors with data make up ≥ 70% of the weight. The two testing factors use `missingAs: false`, so "not listed" counts as no (0) instead of missing: a registry listing is checkable, and absence from NSF/Informed Sport searches is a fact.

- Every product with a price and protein-per-serving has `value` (30) + the testing factors (25) = 55%. It then needs `quality` (20) **or** `density` (15) to reach 70%; `noAddedSugar` (10) alone is not enough.
- On today's feed text, few products would reach 70% (see the hit rate in the T10.2 report): **most protein products would show "Not enough data to score"** until label facts are entered by the admin or a better extraction is used (spec open question 1).

## Picks (FR-56, for T10.5)

| Pick | Rule |
|---|---|
| Best overall | highest score |
| Best value | highest `value` factor among products scoring ≥ 60 |
| Best quality | highest score ignoring `value` |
| Best vegan | best overall with `proteinSource ∈ {pea, pea-rice, brown-rice, soy-isolate, yeast, mycoprotein}` |
| Most popular | badge rules (FR-55), not the score |

## Open questions for the owner

1. Approve or change the **weights** (30 / 20 / 15 / 10 / 15 / 10).
2. **Whey value**: pooled 85 (conservative, as drafted) or supplement-grade 100?
3. **Pea + rice**: 70 (drafted) or 77?
4. **Yeast and mycoprotein**: placeholder 50 (drafted) or unscored?
5. Drop "no proprietary blend" (drafted) or keep it as a labelled judgement?
6. Added-sugar band edges.
7. Should v1 scores of categories without an approved sheet keep showing until their sheet is approved? (Built that way for now; FR-52 strictly says no score until approved. See `progress/c.md`.)

## Changelog
- 2026-12-24: first draft (Agent C). Not approved.
