# Agent A progress (phase-2-a)

Baseline | ok | 2026-12-24 | base 91055eb | tests 80/80 | branch reset to phase-2 (worktree was created from 200bbdc)
T8.1 | done | 2026-12-24 22:40 | commit 3dbacb7 | tests 83/83 | decision: JobRun errors field named errorLog ('errors' is reserved by Mongoose); status also has 'running', trigger also 'script'
T8.2 | done | 2026-12-24 22:55 | commit 8bdc2c9 | tests 85/85 | recordPriceChange(offer,{oldPrice,oldInStock}); importFeed unchanged (goes through upsertOffer); tests in new test/priceHistory.test.js (feeds.test.js left to B)
