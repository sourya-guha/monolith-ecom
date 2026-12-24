# Agent B progress (phase-2-b)

Baseline: backend 80/80 pass (2026-12-24).

T9.1 | done | 2026-12-24 | commit 00e55a5 | tests 83/83 | decision: Category.visible has no default (unset = never computed, public queries treat it as visible via $ne:false) so existing categories don't 404 before the first recompute
T9.2 | done | 2026-12-24 | commit d4142f3 | tests 86/86 | 152 types (Knee/Back/Wrist/Ankle Supports kept as one type 'orthopaedic-supports'); in-memory dry run with the 16 v1 types: 158 creates, 16 re-parent updates; decision: Tier 2 groups seeded without types (FR-41); real-DB dry run left to T9.9
