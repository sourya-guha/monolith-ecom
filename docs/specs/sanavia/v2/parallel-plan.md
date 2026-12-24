# Sanavia v2: Running the 3 workstreams in parallel

> Companion to [tasks.md](tasks.md). Status: draft 2026-12-24, waiting for the owner's go-ahead.
> Base: branch `phase-2` at commit `8e08276` (T8.0 done).

## 1. Who does what

Three agents work at the same time, each in its own **git worktree** (a separate copy of the repo on its own branch), so they can't overwrite each other's files. The orchestrator (the main Claude session) starts them, watches them, merges their branches and does the steps that need the owner.

| Agent | Branch | Tasks | Stops before |
|---|---|---|---|
| **A: Price tracking** | `phase-2-a` | T8.1 to T8.7 | T8.8 (production dry run and go-live) |
| **B: Category groups** | `phase-2-b` | T9.1 to T9.8 | T9.9 (production seed and go-live) |
| **C: Evidence, facts and scoring** | `phase-2-c` | T10.0 (evidence research), T10.2, T10.3, T10.4 (**draft only**), plus the model part of T10.1 | T10.1's importer/refresh changes, T10.4 approval, T10.5 onwards |

Not done in parallel, because they need the other branches merged first or need the owner:
- T10.1 importer and refresh wiring (needs A's `refresh.js`), T10.5 picks (needs B's `Category.picks`), T10.6, all of Phase 11.
- Every QA / go-live task (T8.8, T9.9, T10.7) and every owner approval.

## 2. File ownership (prevents merge conflicts)

Each file has one owner. An agent may only edit files it owns, or the "shared, append-only" ones under the rule given.

| File / area | Owner | Others |
|---|---|---|
| `models/PriceHistory.js`, `models/Offer.js`, `models/JobRun.js` | A | — |
| `services/pricing.js`, `services/offerUpsert.js`, `services/feeds/importFeed.js`, `services/feeds/refresh.js`, `services/feeds/stores.js`, `scripts/importFeeds.js` | A | — |
| `cron/jobs/priceRefresh.js`, `controllers/admin/jobs.controller.js`, `controllers/admin/offers.controller.js` | A | — |
| `frontend/app/components/product/PriceChart.tsx`, `PriceBadge.tsx`, `ProductCard`, `app/admin/prices/*` | A | — |
| `models/Category.js`: **top-level fields** (`kind`, `tier`, `visible`, `productCount`, `minPrice`, `scoring`, `picks`) | B | C edits only `scoreConfigSchema` |
| `models/Category.js`: **`scoreConfigSchema`** (`method`, `params`, `reference`) | C | — |
| `models/Product.js`: `indexable` | B | C adds `sourceHash`, `factSources`, `verifications`, `scoreCoverage` (separate lines). Store text is never a field. |
| `seed/categoryTree.js`, `services/categoryTree.js`, `scripts/seedCategoryTree.js`, `services/feeds/classify.js` | B | — |
| `cron/jobs/nightlyRecompute.js` | B | — |
| `frontend`: `Header*`, `Footer`, `lib/categories.ts`, `c/[slug]/*`, `app/page.tsx`, `sitemap.ts`, `lib/seo.ts`, `p/[slug]/page.tsx` (noindex line only), finder, admin pickers | B | A edits `p/[slug]/page.tsx` only for the chart and badge blocks |
| `services/scoring.js`, `services/feeds/facts/*`, `models/FactReview.js`, `scripts/extractFacts.js`, `docs/specs/sanavia/v2/scoring/*`, `docs/specs/sanavia/v2/evidence/*` | C | — |
| **Shared, append-only:** `routes/admin.routes.js`, `routes/public.routes.js`, `controllers/public/catalog.controller.js`, `cron/scheduler.js`, `frontend/app/lib/catalog.ts` | A and B | Add new routes / functions as **new blocks**; never reformat or reorder existing code. |
| `docs/specs/sanavia/v2/tasks.md` | everyone | Tick **only your own** task lines. |

If an agent needs to change a file it doesn't own, it doesn't. It writes the needed change in its handoff report (§6) and the orchestrator does it during the merge.

**Cross-agent dependencies, handled with stubs:**
- B's T9.3 says to recompute visibility after a price refresh, but `refresh.js` is on A's branch. B exports `recomputeVisibility()` and calls it from `nightlyRecompute` and the importer script only. The orchestrator adds the call to `refresh.js` at merge.
- C's scoring tests use plain category objects with `scoreConfig[].method`; they don't need B's fields.
- C's fact parser tests use fixtures taken from the saved feed dump (§3), not the database.

## 3. Setup for each agent (first 5 minutes)

1. The worktree is created by the orchestrator (`isolation: worktree`). First command: `git switch -c phase-2-<a|b|c>`.
2. Dependencies, without a long install: create junctions to the main repo's installed packages:
   `cmd /c mklink /J backend\node_modules c:\Users\soury\projects\ecom\backend\node_modules` (and the same for `frontend\node_modules`).
   Fallback if that fails: `npm ci` in that folder.
3. No `.env` in the worktree, and agents never read or copy one (blocked by settings anyway). Tests use `mongodb-memory-server`; nothing touches the production or local database.
4. Baseline: run the backend test suite once before changing anything and record the result (expected: 80 pass). If the baseline already fails, stop and report: the problem isn't yours.
5. Agent C only:
   - **Evidence (T10.0) follows the evidence policy in spec.md §3.3 C0:** most trusted sources first (E1 government/regulators, E2 systematic reviews and society position stands, E3 standards/registries, E4 independent testing). Every URL is fetched (via the `web-fetch` agent) and confirmed to say what it's cited for, with a short quote. Brand/store pages, forums, Wikipedia and AI summaries are never sources. If a source can't be fetched, it isn't cited; the gap is written down instead.
   - **Label-panel fixtures (T10.2):** taken from the feed dump in `C:/Users/soury/AppData/Local/Temp/claude/s/318564090944/scratchpad/raw.json`, trimmed to the label rows plus some marketing sentences as negative tests, saved under `backend/test/fixtures/protein/`. Test fixtures only; nothing goes to a database.

## 4. How each agent works

- One task at a time, in the order of tasks.md. For each task: implement → run its **Verify** steps → tick the box → **commit** `<task id>: <title>` with the Co-Authored-By line. Small commits mean nothing is lost if an agent stops.
- After each task, append one line to `docs/specs/sanavia/v2/progress/<a|b|c>.md`:
  `T8.3 | done | 2026-12-24 15:10 | commit abc123 | tests 92/92 | notes…`
  This file is the resume point (§5).
- Tests: `cd backend && node --test --test-concurrency=1 test/*.test.js` (never bare `node --test`: it picks up `backend/test.js`). Frontend tasks also run `npm run build` and `npm run lint` in `frontend/`.
- Never: push, merge, touch `main`, run scripts with `--commit` against any real database, read `.env`, edit or commit `backend/test.js`, add a new npm dependency (list it in the report instead), copy text or scores from other sites.

## 5. Fallbacks: never stuck, never half-done

| Situation | What the agent does |
|---|---|
| A check fails | Fix and retry. **After 3 failed attempts at the same failure**, stop that task: `git stash` or revert the uncommitted part, log it as `blocked` with the error, and move on to the next task that doesn't depend on it. |
| The task is unclear or the design looks wrong | Choose the option closest to spec.md, note it as `decision:` in the progress file and the report. If the choice would change behaviour the owner sees (prices, scores, what's indexed), mark it `blocked: needs owner` instead and move on. |
| Needs a file owned by another agent | Don't edit it. Stub or skip that part, log it under "for the orchestrator". |
| Junction / install / build tooling fails | Try the fallback in §3 once. If still failing, report `blocked: environment` and stop (don't hack around it). |
| A test is slow or hangs | Every test command runs with a timeout (`timeout 590`). A hang counts as a failure (row 1). |
| Running out of context or time | Finish or revert the current task (never leave uncommitted half-work), update the progress file, write the report. |
| A source is paywalled, won't load, or no E1–E3 source exists for a value | Don't cite it and don't fill the gap with a weaker source. Write the gap into the evidence file ("no trusted source found for X"), score that factor conservatively or drop it, and flag it for the owner. |
| A task depends on a blocked task | Skip it, mark it `skipped (depends on Tx.y)`. |

**Orchestrator fallbacks**
- **An agent dies or returns early:** its worktree and commits stay. The orchestrator starts a new agent on the same worktree branch with: "read `progress/<x>.md` and `git log`, continue from the first task not marked done".
- **Two agents report the same shared-file need:** the orchestrator makes the change once at merge.
- **An agent's work is wrong:** its branch is not merged; the specific commit is reverted or redone. Nothing reaches `phase-2` until it passes §7.
- **Deadline guard:** A is the priority (2027-01-07). If B or C threaten A's merge, A is merged and shipped on its own first.

## 6. Handoff report (each agent's final message)

```
Agent: A | Branch: phase-2-a | Last commit: <sha>
Done:     T8.1 … (each with its commit)
Blocked:  T8.x — reason, error, what was tried
Skipped:  T8.y — depends on T8.x
Decisions: anything chosen where the design was silent
For the orchestrator: shared-file changes needed, cross-branch wiring
For the owner: questions only the owner can answer
Tests: backend N/N · frontend build OK/FAIL · lint OK/FAIL
```

## 7. Merge and integration (orchestrator, after all three report)

1. Merge into `phase-2` in this order: **A**, then **B**, then **C**. After each merge: full backend tests, frontend build and lint. Resolve conflicts in the append-only files by keeping both blocks.
2. Integration wiring:
   - call `recomputeVisibility()` at the end of the price refresh (B → A);
   - `PriceChart` and badges also on the group page cards if B's design wants them;
   - T10.1 importer/refresh changes (save descriptions), now that `refresh.js` exists.
3. Full checks on the merged branch: all tests, build, lint, a local run of the refresh against fixture feeds, the seed dry run on a local database, `extractFacts --type protein-powder` dry run with its hit rate.
4. Report to the owner: what was built, what was blocked, decisions to confirm, the protein scoring sheet draft for approval.
5. **Stop.** Production steps (T8.8, T9.9) happen only on the owner's go-ahead, in this order: A first (deadline), then B.

## 8. What the owner gets asked, and when

| When | Question |
|---|---|
| After the merge (§7.4) | Approve going live with price tracking (T8.8) |
| Same time | Approve the category seed dry-run output and go-live (T9.9) |
| Same time | Review the protein scoring sheet draft (T10.4) |
| Any time an agent logs `blocked: needs owner` | That specific decision |
