# DRAFT FOR CLAUDE'S REVIEW — Rollback checklist

Status: **draft, not adopted, not rehearsed.** Written by the Copilot coding agent on 2026-12-03 for Claude's review. Nothing here authorises a rollback or any production change.

Sources (nothing outside them is stated as a step):
- **PLT-5 / Item 1 clause 6**, adopted by the owner 2026-12-02 — `DEVELOPMENT-DEBATE.md`: "Emergency rollback: immediate return to the last known-good commit, with a short verification checklist; a code rollback is never assumed to reverse a migration or an external payment."
- **Request #29** (as amended) — `MUSE-REQUESTS.md`: rollback is a **new revert commit**, never a backward fast-forward, never force-push or reset; code rollback and data/payment recovery are separate procedures with separate evidence.
- Clarification B (no force-push, reset or cherry-pick) and the #28 record field "rollback target (previous production head SHA)".

Notation: **[GAP: …]** marks a step the adopted text does not specify.

---

## 0. Hard rules

1. Roll back by adding a **revert commit**. Never force-push. Never reset. Never move `main` backwards (#29).
2. A code rollback is **never assumed** to reverse a migration or an external payment (clause 6).
3. Code recovery and data/payment recovery are separate procedures with separate evidence (#29).
4. Production database changes still need the owner's direct word (clause 5).

## A. Code-only incident

Record these five items (#29 drill format):

- [ ] **Incident commit** — the SHA that introduced the problem.
- [ ] **Known-good target** — the rollback target from the release record (previous production head SHA, #28).
- [ ] **Recovery (revert) commit** — the new commit that restores the known-good state.
- [ ] **Post-rollback smoke result.**
- [ ] **Elapsed time.**

Steps:

1. Identify the incident commit and the known-good target. [GAP: who declares an incident and who may start a rollback — the text says "emergency rollback" without naming the decider.]
2. Create a **revert commit** that returns the published tree to the known-good target. [GAP: the exact git procedure for reverting a fast-forwarded range, and whether the revert is landed on `main` directly or via the staging line first. The adopted text says "revert commit" and "never force-push/reset" only.]
3. Publish the revert commit to `main`. [GAP: branch-protection interaction — `main` is fast-forward only and PR-only in Muse's design; the emergency path through those protections is not specified.]
4. Run the **short verification checklist** (clause 6) against the published site. [GAP: the checklist's contents. #27 clause 3 gives assertions to reuse — published config / `version.json` SHA, project ref, payments mode, menu loads from the intended backend — but the adopted text does not define the emergency list.]
5. Record the smoke result and the elapsed time. Record the recovery commit's SHA.
6. Afterwards, the corrected change goes back through the normal road in `promotion-runbook.md`. [GAP: whether an emergency revert itself needs a record under the release's request number.]

## B. Release with a migration or external side effects

Everything in A, **plus** (#29):

- [ ] **Before apply:** the migration's written recovery plan — forward-fix SQL or a restore path — with a **named owner** and a **stop condition**, rehearsed on the **staging database first**.
- [ ] The recovery plan states which side effects **cannot be undone** (e.g. emails already sent, Stripe refunds) — Claude's note under #29.
- [ ] **After any real incident:** payments/refunds state is **reconciled** (Stripe vs orders for the affected window) before the release is called recovered.
- [ ] Anything irreversible (an email already sent) is **declared irreversible** in the record.

[GAP: the reconciliation procedure itself (queries, who reconciles, what counts as "reconciled"); the restore path's mechanics (backup & recovery is the separate Item 2 / PLT-6, not part of Item 1).]

## C. What this checklist does not cover

- Reversing a migration on production — only via the written recovery plan and the owner's direct word.
- Reversing a Stripe payment or refund — separate procedure, separate evidence.
- Staging rollback drills (Request #29 Verify) — the drill records belong under #29, not here. The drill format (code-only revert drill R1–R8 and migration-recovery rehearsal M1–M7, with the evidence recorded at each step) is in `docs/runbooks/drill-format.md`.
