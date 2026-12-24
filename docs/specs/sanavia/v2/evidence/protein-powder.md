# Evidence library: Protein Powder

> T10.0 (spec §3.3 C0, design W9). Built 2026-12-24 by Agent C. Every source below was fetched on **2026-12-24** and the quoted passage was read in the fetched copy.
> Scoring sheets and guides cite sources by **id** (`P-E1-01`, …). `Category.scoreConfig[].reference` points to an id here.

## How this file was built

- Sources were searched and ranked by the C0 trust order: **E1** government / regulators, **E2** systematic reviews, reviews that pool data, society position stands, **E3** standards / registries, **E4** independent testing and certification.
- **E2-p** (a label added by this file, see Decisions): a single peer-reviewed primary study. It is used only to support or cross-check an E1/E2 source, never as the only basis of a lookup value.
- "Fetched via" shows how the text was read. Some publishers block automated readers (Cloudflare / reCAPTCHA). For those papers the same peer-reviewed record was read through the **Europe PMC** API (EMBL-EBI), which mirrors PubMed / PMC. The canonical DOI is given as the citation URL.
- Not used: brand or store pages, retailers' explainers, news articles, Wikipedia, AI summaries, forums. Several search results pointed to such pages; they were dropped.

## Sources

### E1: government and regulators

| id | Title | Publisher | URL | Fetched via | What it supports | Quote (≤ 2 sentences) |
|---|---|---|---|---|---|---|
| P-E1-01 | A Brief Note on Nutrient Requirements for Indians, the RDA and the EAR (2020) | ICMR-National Institute of Nutrition | https://www.nin.res.in/rdabook/brief_note.pdf | direct (PDF) | Adult protein requirement in India: RDA 0.83 g/kg/day; 1 g/kg/day on cereal-based diets | "Hence in the 2020 recommendation the RDA for protein is 0.83g/kg/day instead of 1g/kg/day (RDA 2010) and the EAR is 0.66 g/kg/day." · "For people consuming cereal-based diet with low quality protein, the protein requirements are 1 g/kg per day" |
| P-E1-02 | Let's Commit to Better Health & Adopt the Dietary Guidelines for Indians (booklet of the DGI 2024) | ICMR-National Institute of Nutrition | https://nin.res.in/downloads/DGI_Booklet_English_CMYK.pdf | direct (PDF) | Official Indian guidance: protein from food combinations; protein powders unnecessary for normal healthy life; excess long-term use can affect health | Guideline 8: "Obtain good quality proteins and essential amino acids (EAA) through appropriate combination of foods and avoid protein supplements to build muscle mass". "Most athletes can get the recommended amount of protein through appropriate selection of food items. Protein powders are unnecessary for normal healthy life." |
| P-E1-03 | Dietary protein quality evaluation in human nutrition. Report of an FAO Expert Consultation (FAO Food and Nutrition Paper 92, 2013) | FAO | https://www.fao.org/ag/humannutrition/35978-02317b979a686a57aa4593304ffc17f06.pdf | direct (PDF) | DIAAS replaces PDCAAS; quality bands (≥ 100 excellent/high, 75–99 good, < 75 no claim); the 6 mo–3 y pattern is the one to use for regulatory purposes | "A new protein quality measure (digestible indispensable amino acid score; DIAAS) is recommended to replace PDCAAS." · "DIAAS cut-off values are needed to distinguish between excellent/high (e.g. 100 or more), good/source (e.g. 75-99), and no claim." · "For regulatory purposes two scoring patterns are recommended: the amino acid composition of human milk for infant formulas, and for all other foods and population groups the pattern for young children (6 months to 3 y)" |
| P-E1-04 | EFSA sets population reference intakes for protein (press release on EFSA Journal 2012;10(2):2557) | European Food Safety Authority | https://www.efsa.europa.eu/en/press/news/120209 | direct | Independent confirmation of 0.83 g/kg/day for adults; outcome-based intakes (muscle, bone, kidney) not set for lack of data | "Adults (including older adults) – 0.83 g per kg of body weight per day." · "The Panel also looked at several health outcomes that may be associated with protein intake – such as bone health, body weight, muscle mass and kidney function – but concluded that the available data were insufficient to derive PRIs based on these health outcomes." |
| P-E1-05 | Food Safety and Standards (Labelling and Display) Regulations, 2020: compendium, Version IX (04.12.2026) | FSSAI | https://www.fssai.gov.in/docs/food-law/regulations/Comp_Labelling_Display_Version_IX_04_12_2026.pdf | direct (PDF) | Label facts we may read: ingredient list in descending order by weight; nutrition information must declare protein (g) and added sugars (g) | Reg. 5(2)(b): "The name of ingredients used in the product shall be listed in descending order of their composition by weight or volume, as the case may be at the time of its manufacture". Reg. 5(3)(b)(ii): "(A) Protein (g); (B) Carbohydrate (g) and Total Sugars (g), added sugars (g)" |
| P-E1-06 | FAQs on the FSS (Health Supplements, Nutraceuticals, FSDU, FSMP, Functional Food and Novel Food) Regulations, 2016 (dated 06.10.2021) | FSSAI | https://www.fssai.gov.in/upload/uploadfiles/files/FAQs_Nutraceutical_Regulations_06_10_2020.pdf | direct (PDF) | Protein powders for adults are regulated as *health supplements*; nutrition declaration is mandatory for them | Q40: "The kind of products falling under this category includes products such as protein supplements intended for general population, vitamin and mineral formulations with plant or botanical extracts etc." · Q29: "Yes. It is mandatory as per FSS (Packaging and Labelling) Regulations, 2011 and also applicable to products covered under nutraceutical regulations." |
| P-E1-07 | WHO calls on countries to reduce sugars intake among adults and children (news release on the 2015 Guideline: sugars intake for adults and children) | World Health Organization | https://www.who.int/news/item/04-03-2015-who-calls-on-countries-to-reduce-sugars-intake-among-adults-and-children | direct | Why added sugar counts against a product | WHO "recommends adults and children reduce their daily intake of free sugars to less than 10% of their total energy intake." "A further reduction to below 5% or roughly 25 grams (6 teaspoons) per day would provide additional health benefits." |

### E2: systematic reviews, pooled-data reviews, position stands

| id | Title | Publisher | URL | Fetched via | What it supports | Quote (≤ 2 sentences) |
|---|---|---|---|---|---|---|
| P-E2-01 | International Society of Sports Nutrition Position Stand: protein and exercise (Jäger et al., 2017) | J Int Soc Sports Nutr 14:20 | https://doi.org/10.1186/s12970-017-0177-8 | Europe PMC API (PMID 28642676); PMC page blocked by reCAPTCHA | Intake range for exercising people; useful dose per serving (20–40 g); supplements are a practical option, food first | "an overall daily protein intake in the range of 1.4-2.0 g protein/kg body weight/day (g/kg/d) is sufficient for most exercising individuals". "General recommendations are 0.25 g of a high-quality protein per kg of body weight, or an absolute dose of 20-40 g." |
| P-E2-02 | A systematic review, meta-analysis and meta-regression of the effect of protein supplementation on resistance training-induced gains in muscle mass and strength in healthy adults (Morton et al., 2018) | Br J Sports Med, 2018 | https://doi.org/10.1136/bjsports-2017-097608 | Europe PMC API (PMID 28698222) | Protein supplements add modest gains during resistance training; no further gain above ~1.6 g/kg/day | "Data from 49 studies with 1863 participants showed that dietary protein supplementation significantly (all p<0.05) increased changes … in: strength-one-repetition-maximum (2.49 kg (0.64, 4.33)), FFM (0.30 kg (0.09, 0.52))". "With protein supplementation, protein intakes at amounts greater than ~1.6 g/kg/day do not further contribute RET-induced gains in FFM." |
| P-E2-03 | Comprehensive overview of the quality of plant- and animal-sourced proteins based on the digestible indispensable amino acid score (Herreman et al., 2020) | Food Sci Nutr, 2020 | https://doi.org/10.1002/fsn3.1809 | Europe PMC full text (PMC7590266) | **Main lookup input.** Pooled DIAAS (6 mo–3 y pattern) per source, Table 2: casein 117, egg 101, soy 91, whey 85, pea 70, rice 47; per-amino-acid values used for the blend derivation | "Based on the 0.5‐ to 3‐year‐old scoring pattern, potato and most animal‐derived proteins tend to reach the excellent protein quality category (DIAAS ≥100). Soy and whey proteins fall into the high‐quality protein range (DIAAS = 75–99)." |
| P-E2-04 | Digestible indispensable amino acid score (DIAAS): 10 years on (Moughan & Lim, 2024) | Front Nutr, 2024 | https://doi.org/10.3389/fnut.2024.1389719 | Europe PMC full text (PMC11252030) | DIAAS is the right basis for rating a single-source protein, such as a protein powder | "It is concluded that DIAAS is currently the most accurate score for routinely assessing the protein quality rating of single source proteins." |

### E2-p: single peer-reviewed primary studies (cross-checks only)

| id | Title | Publisher | URL | Fetched via | What it supports | Quote (≤ 2 sentences) |
|---|---|---|---|---|---|---|
| P-E2p-01 | Values for DIAAS for some dairy and plant proteins may better describe protein quality than values calculated using the concept for PDCAAS (Mathai, Liu & Stein, 2017) | Br J Nutr 117:490 | https://doi.org/10.1017/S0007114517000125 (read at https://origin.nutrition.ansci.illinois.edu/sites/default/files/BritJNutr117.490-499.pdf) | direct (PDF, authors' university copy) | Supplement-grade ingredients (6 mo–3 y pattern, Table 6): WPI 100, WPC 107, MPC 120, SPI 84, PPC 62 | "all dairy proteins tested in this experiment can be considered 'excellent/high' quality sources of protein, with DIAAS ≥100. By the same guidelines, SPI and soya flour qualify as 'good' sources of protein, with a score ≥75 and <100." |
| P-E2p-02 | PDCAAS and DIAAS differentially describe protein quality in growing male rats (Rutherfurd et al., 2015) | J Nutr, 2015 | https://doi.org/10.3945/jn.114.195438 | Europe PMC API (PMID 25644361) | PDCAAS overrates poorer proteins, so DIAAS, not PDCAAS, is used for the lookup | "Untruncated PDCAAS values were generally higher than a DIAAS values, especially for the poorer quality proteins". |
| P-E2p-03 | Evaluation of the nutritional quality of yeast protein in comparison to animal and plant proteins using growing rats and INFOGEST model (Cao et al., 2025) | Food Chemistry, 2025 | https://doi.org/10.1016/j.foodchem.2024.141178 | Europe PMC API (PMID 39303477) | **Only** source found for yeast protein: lower digestibility; DIAAS 82 under the > 3 y pattern (not the FAO regulatory pattern) | "yeast protein demonstrated lower true protein digestibility (TPD) and true ileal digestibility (TID) compared to other proteins." |
| P-E2p-04 | A human health risk assessment of heavy metal ingestion among consumers of protein powder supplements (Bandara et al., 2020) | Toxicology Reports, 2020 | https://doi.org/10.1016/j.toxrep.2020.08.001 | Europe PMC API (PMC7509468) | Heavy metals: US-market data modelled as below risk thresholds; mass gainers highest, whey lowest | "Interestingly, the highest HI levels (which approached 1) were found in 'mass gain' type protein powder supplements, whereas the lowest calculated HI levels were in whey protein powders." |

### E3: standards and registries

None for protein powder. There is no public validation registry for protein content comparable to STRIDE BP for BP monitors. Product-level evidence comes from E4.

### E4: independent testing and certification

| id | Title | Publisher | URL | Fetched via | What it supports | Quote (≤ 2 sentences) |
|---|---|---|---|---|---|---|
| P-E4-01 | Citizens protein project: a self-funded, transparent, and concerning report on analysis of popular protein supplements sold in the Indian market (Philips et al., 2024) | Medicine (Baltimore) 103(14):e37724 | https://pmc.ncbi.nlm.nih.gov/articles/PMC10994440/ | direct | **India-specific** published lab test of 36 products: label accuracy and contamination are real problems, so independent testing matters | "Overall, 25 protein supplements (69.4%) were mislabeled about protein content." "On fungal toxin analysis, 5 out of 36 (13.9%) samples were found to be contaminated with aflatoxins." |
| P-E4-02 | Informed Sport (home page) | LGC Assure | https://sport.wetestyoutrust.com/ | direct | What Informed Sport tests: banned substances, every batch before release; public search by brand / product / batch | "we test every single sports supplements batch for banned substances before being released to market." |
| P-E4-03 | Informed Sport vs Informed Choice | LGC Assure | https://sport.wetestyoutrust.com/sport-vs-choice | direct | Informed Choice tests ≥ 12 random lots a year; neither page says it checks label accuracy (protein content) | Informed Sport: "every batch/lot of a product is tested prior to being released to the market." Informed Choice: "At least twelve lots/batches of the product are tested at random every year." |
| P-E4-04 | What Does It Take to Be Certified for Sport® | NSF | https://www.nsfsport.com/get-certified.php | direct | NSF Certified for Sport covers label content, contaminants (heavy metals, pesticides), **protein verification**, banned substances and GMP audits | "Manufacturers that pursue certification undergo product testing for 290 banned substances, label content confirmation, a formulation and label review, production facility and supplier inspections, and ongoing monitoring". "They then test the finished product to verify that it contains no unsafe levels of contaminants and meets the claims and contents shown on the product label." |

**Counts:** E1 7 · E2 4 · E2-p 4 · E3 0 · E4 4 (19 sources). T10.0 Verify needs ≥ 2 E1 and ≥ 2 E2: **met**.

## Derived values (for the scoring sheet)

### D1. Protein quality by source (DIAAS, FAO regulatory pattern)

Method: FAO says to use the 6 mo–3 y pattern for all foods for regulatory purposes (P-E1-03). Both data sources below use that pattern. Where two sources give a value, the **lower** one is taken (conservative). Factor score = min(DIAAS, 100), because FAO treats ≥ 100 as one top band (P-E1-03).

| Source (`proteinSource`) | Herreman 2020, Table 2 (P-E2-03) | Mathai 2017, Table 6 (P-E2p-01) | Value used | Factor score | FAO band |
|---|---|---|---|---|---|
| `whey-isolate` | whey 85 (His) | WPI 100 (His) | 85 | **85** | good (75–99) |
| `whey-concentrate` | whey 85 (His) | WPC 107 (His) | 85 | **85** | good |
| `whey-blend` (isolate + concentrate) | whey 85 | WPI 100 / WPC 107 | 85 | **85** | good |
| `casein` / `milk-protein` | casein 117 | MPC 120 (SAA) | 117 | **100** | excellent (≥ 100) |
| `egg` | egg 101 | — | 101 | **100** | excellent |
| `soy-isolate` | soy 91 (Met+Cys) | SPI 84 (SAA) | 84 | **84** | good |
| `pea` | pea 70 (Met+Cys) | PPC 62 (SAA) | 62 | **62** | no claim (< 75) |
| `brown-rice` | rice 47 (Lys) | — | 47 | **47** | no claim |
| `pea-rice` blend | derived, see D2 | — | 77 (lower bound) | **70 proposed** (judgement, see D2) | good on Herreman's numbers |
| `yeast` | — | — | none from E1/E2 | **50 placeholder** (judgement) | evidence gap G1 |
| `mycoprotein` / fungal | — | — | none | **50 placeholder** (judgement) | evidence gap G2 |
| unknown / not declared | — | — | — | `null` (factor missing) | — |

Notes:
- Whey scores below casein and egg because, under the FAO regulatory pattern, whey's first limiting amino acid is histidine (85 in the pooled pig data). Mathai's supplement-grade WPI scored 100. The lower, pooled value is used. **Owner choice:** use Mathai's isolate-specific values instead (whey isolate 100, concentrate 100, soy isolate 84, pea 62).
- Herreman pooled data from growing-pig studies that included feed-grade ingredients (the paper says so). Mathai tested supplement-grade isolates and concentrates. Neither is a human study; FAO accepts the growing pig as the model (P-E1-03, via P-E2p-01).

### D2. Pea + rice blend (derived, not measured)

DIAAS of a blend is the lowest of its per-amino-acid digestible ratios, and each ratio mixes linearly by protein share (method in P-E2-03, §2 and Table 3). Using Herreman's per-amino-acid values (Table 2), pea: His 99, Ile 101, Leu 87, Lys 110, Met+Cys 70, Phe+Tyr 116, Thr 94, Trp 77, Val 83; rice: 93, 89, 80, 47, 104, 119, 75, 114, 95.

| pea : rice (protein share) | Blend DIAAS | Limiting |
|---|---|---|
| 50 : 50 | 78.5 | Lys |
| 60 : 40 | 83.6 | Met+Cys |
| 70 : 30 | 80.2 | Met+Cys |
| 80 : 20 | 76.8 | Met+Cys |

Labels rarely give the ratio, so the lower bound (77) is the evidence-based value. Mathai's pea value is 8 points below Herreman's (62 vs 70), so **70 is proposed** as a conservative factor score. This is a judgement, not a measurement: the owner decides between 70 and 77.

### D3. Multi-source products

FSSAI requires ingredients in descending order by weight (P-E1-05). A product's `proteinSource` is therefore the **first protein ingredient listed** when no percentages are given. This is a decision (see the scoring sheet); it can overrate a blend whose second source is much weaker.

## What the evidence says about the factors (for the sheet and the guide)

| Factor | Evidence | Strength |
|---|---|---|
| Protein needed per day | 0.83 g/kg/day for healthy Indian adults (P-E1-01, P-E1-04); 1.4–2.0 g/kg/day for most exercising people (P-E2-01); no further muscle gain above ~1.6 g/kg/day (P-E2-02) | strong |
| Do you need a powder at all | ICMR-NIN: protein powders are unnecessary for normal healthy life; get protein from food combinations (P-E1-02). ISSN: supplements are a practical way to meet intake, whole foods first (P-E2-01) | strong, and must be stated on the page |
| Protein quality by source | DIAAS (P-E1-03, P-E2-04); values D1 | strong for whey, casein, egg, soy, pea, rice; weak for yeast; none for mycoprotein |
| Label accuracy and contamination | India: 69.4% mislabelled for protein, 13.9% aflatoxins, 8.3% trace pesticides (plant products only) (P-E4-01) | one peer-reviewed study, 36 products, self-funded; the authors say a larger study is needed |
| Independent testing | NSF Certified for Sport verifies label content incl. protein, contaminants, banned substances, GMP (P-E4-04); Informed Sport / Choice test banned substances and impurities, not label content (P-E4-02, P-E4-03) | programme descriptions (E4) |
| Added sugar | WHO: free sugars < 10% of energy, ideally < 5% (P-E1-07); FSSAI makes "added sugars (g)" a mandatory label row (P-E1-05) | strong |
| Protein per serving | ISSN: 20–40 g, or 0.25 g/kg, per dose (P-E2-01) | moderate (sports context) |
| Heavy metals | US data modelled below risk thresholds; mass gainers highest, whey lowest (P-E2p-04) | weak (one modelling study, US market) |

## Evidence gaps (flagged for the owner)

| # | Gap | What was tried | Proposed handling |
|---|---|---|---|
| G1 | **Yeast protein quality.** Only one rat study (P-E2p-03), using the > 3 y pattern, not the regulatory one. No review or regulator value. | Europe PMC search for yeast protein DIAAS / PDCAAS | Score 50 (conservative placeholder, judgement), mark "limited independent data" on the page, or leave it null. **Owner decides.** |
| G2 | **Mycoprotein / fungal protein.** No E1/E2 DIAAS value fetched. | Europe PMC search (results were in-vitro or reviews without values) | Placeholder 50, or null. **Owner decides.** No product in the current fixtures uses it. |
| G3 | **NIH ODS** "Dietary Supplements for Exercise and Athletic Performance" fact sheet. | WebFetch and curl both got HTTP 403 (Cloudflare challenge) | Not cited. ISSN (P-E2-01) and Morton (P-E2-02) cover the same points. |
| G4 | **USP Verified** programme pages. | usp.org and quality-supplements.org: HTTP 403 | Not cited. The `usp` registry is not used for scoring until a page can be fetched and checked. |
| G5 | **FSSAI Nutraceutical Regulations 2022** (final gazette). Only the 2016 regulations' FAQ was fetched. | FSSAI site search results pointed to drafts and law-firm summaries (not used) | P-E1-06 (2016 regs FAQ) is cited for the category only. Re-check with the 2022 text before the guide is published. |
| G6 | **Proprietary blends.** No E1–E3 source says hidden blend amounts make a product worse, and none was found that bans them for protein supplements in India. | — | Drop "no proprietary blend" as a scored factor, or keep it as a **transparency judgement** with a small weight, clearly labelled. **Owner decides** (the draft sheet drops it). |
| G7 | **Indian limits for heavy metals in protein supplements.** Not found. | — | No heavy-metal factor. Covered only through certification (NSF tests heavy metals, P-E4-04). |
| G8 | **WHO/FAO/UNU 2007** protein requirements report (TRS 935) was not fetched. | — | Not needed: ICMR-NIN (P-E1-01) and EFSA (P-E1-04) give the same 0.83 g/kg figure. |
| G9 | **Protein density (g per 100 g)** as a quality signal: no source says it matters in itself. | — | It's a label fact (FSSAI per-100 g table). If kept, it's justified only indirectly (less powder per 20–40 g dose, P-E2-01). Labelled as judgement in the sheet. |

## Decisions

- **E2-p level.** C0 lists systematic reviews and position stands as E2. Single peer-reviewed primary studies are kept apart as E2-p and used only to cross-check E1/E2 values, never alone. The one exception is yeast protein (G1), which is why it's flagged instead of scored from evidence.
- **Europe PMC as the reader** for PubMed-indexed papers whose publisher pages block automated readers. The text is the same peer-reviewed record; the DOI is the citation.
- **Lower of two values** in D1, and the **FAO regulatory pattern** (6 mo–3 y), both to stay conservative.

## Changelog
- 2026-12-24: first version (Agent C, T10.0).
