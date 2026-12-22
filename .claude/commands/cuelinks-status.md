---
description: Refresh live Cuelinks campaign data and report which stores Sanavia can link to
---

1. From `backend/`, run `node scripts/cuelinks-campaigns.js`. It writes `backend/data/campaigns-all.json` and `campaigns-health.csv`. The data folder is gitignored.
2. Compare the results with the store list in `docs/specs/sanavia/spec.md` §8 and report:
   - stores whose status changed (open, approved, pending, not_applied),
   - new open campaigns in health, fitness, sleep, wearables and home health, with commission %, cookie and 90-day EPC,
   - stores in the "paused" list that are now accepting requests.
3. If the user asks you to apply to campaigns, call `POST /pub_api/v3/campaigns/:id/request_access`, one campaign at a time. Stop at the first 429 (the daily limit). Never apply to the excluded categories in CLAUDE.md.
4. Offer to update spec.md §8. Never print or log `CUELINKS_API_KEY`.
