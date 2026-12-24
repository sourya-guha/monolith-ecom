# Agent B progress (phase-2-b)

Baseline: backend 80/80 pass (2026-12-24).

T9.1 | done | 2026-12-24 | commit 00e55a5 | tests 83/83 | decision: Category.visible has no default (unset = never computed, public queries treat it as visible via $ne:false) so existing categories don't 404 before the first recompute
