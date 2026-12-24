# Agent B progress (phase-2-b)

Baseline: backend 80/80 pass (2026-12-24).

T9.1 | done | 2026-12-24 | commit 00e55a5 | tests 83/83 | decision: Category.visible has no default (unset = never computed, public queries treat it as visible via $ne:false) so existing categories don't 404 before the first recompute
T9.2 | done | 2026-12-24 | commit d4142f3 | tests 86/86 | 152 types (Knee/Back/Wrist/Ankle Supports kept as one type 'orthopaedic-supports'); in-memory dry run with the 16 v1 types: 158 creates, 16 re-parent updates; decision: Tier 2 groups seeded without types (FR-41); real-DB dry run left to T9.9
T9.3 | done | 2026-12-24 | commit 24eba0d | tests 89/89 | decision: indexable computed in services/categoryTree.js#recomputeIndexable (not pricing.js, Agent A's); a type counts as Tier 2 if it or its group is; refresh.js wiring left to orchestrator
T9.4 | done | 2026-12-24 | commit c6679bf | tests 95/95 | edited 3 existing lines in catalog.controller.js (categories, categoryIds, sitemapData filters) besides the appended block; decision: 'guides' = published articles of the type(s) (Article.kind not on this branch)
T9.5 | done | 2026-12-24 | commit 4dc9e57 | tests 95/95, build OK, lint OK | env: Turbopack rejects the node_modules junction ('points out of the filesystem root'); used fallback npm ci in frontend/; decision: footer lists Tier 1 groups only, Tier 2 groups shown in the menu under 'Other health topics'; keyboard/hover not checked in a real browser
T9.6 | done | 2026-12-24 | commit a24dd10 | tests 95/95, build OK, lint OK | checked against a local in-memory backend: group page cards/from-price/top pick, breadcrumb Home > Group > Type (+JSON-LD), hidden type 404, Tier 2 group+type 'noindex, follow', thin product 'noindex, follow', sitemap without hidden/Tier 2/thin; lib/seo.ts and sitemap.ts unchanged (breadcrumbLd already existed, sitemap filtering done in /sitemap-data); note: products of hidden types stay indexable and in the sitemap (spec silent)
