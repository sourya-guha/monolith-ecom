# Agent A progress (phase-2-a)

Baseline | ok | 2026-12-24 | base 91055eb | tests 80/80 | branch reset to phase-2 (worktree was created from 200bbdc)
T8.1 | done | 2026-12-24 22:40 | commit 3dbacb7 | tests 83/83 | decision: JobRun errors field named errorLog ('errors' is reserved by Mongoose); status also has 'running', trigger also 'script'
T8.2 | done | 2026-12-24 22:55 | commit 8bdc2c9 | tests 85/85 | recordPriceChange(offer,{oldPrice,oldInStock}); importFeed unchanged (goes through upsertOffer); tests in new test/priceHistory.test.js (feeds.test.js left to B)
T8.3 | done | 2026-12-24 23:15 | commit 7fee004 | tests 95/95 | decisions: no ?variant= -> first variant (design W7); a sane price clears a queued pendingPrice; an anomaly still resets missingCount and sets lastCheckedAt (design order); reactivation (stale/gone) only if affiliated && store linkable, else inactive 'store'/'unaffiliated'; feed hitting the 20-page cap counts as partial=failed; non-positive feed price counts as missing; facts re-extraction left as TODO(T10.1); recomputeVisibility TODO for orchestrator
T8.4 | done | 2026-12-24 23:30 | commit 5c49661 | tests 98/98 | one-off run verified against mongodb-memory-server with fixture feeds (test/priceRefreshJob.test.js), not a local DB; in-process guard added so Run now refuses even when Redis is down; new utils/dbSize.js; trigger 'script' for one-off runs
