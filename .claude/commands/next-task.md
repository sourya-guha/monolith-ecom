---
description: Implement the next unticked task from the Sanavia tasks.md, then stop for review
argument-hint: "[task id, e.g. T1.3 — optional]"
---

Implement exactly one task from `docs/specs/sanavia/v2/tasks.md` (v1 tasks, all done or launch-only, are in `docs/specs/sanavia/tasks.md`).

1. Find the task. If `$ARGUMENTS` names a task id, use that one. Otherwise use the first unticked `- [ ]` task. Read its **Files / Do / Verify** lines. Also read the parts of `docs/specs/sanavia/v2/design.md` and `v2/spec.md` that it refers to (W7–W12, FR-30+), and the v1 docs for W1–W6 / FR-1 to FR-29.
2. Check that you are on branch `phase-2` (or a branch made from it). If not, stop and say so.
3. Do only what that task describes. If something it needs is missing, or the task is unclear, stop and ask. Don't guess, and don't start the next task.
4. Run every **Verify** step and show the real output. If a check fails, fix it, or report the failure plainly.
5. Tick the box in tasks.md. If the work showed the design was wrong, update design.md or spec.md to match what was built.
6. Show `git status` and propose the commit message `<task id>: <title>`. Commit only if the user says to.
7. If the task is the last one of a phase (a "Phase N QA" task), say the phase is done, and wait for review.
