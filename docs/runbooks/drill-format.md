# DRAFT FOR CLAUDE'S REVIEW — Drill format (promotion rehearsal and rollback rehearsal, staging only)

Status: **draft, not adopted, not rehearsed.** Addition to `promotion-runbook.md` and `rollback-checklist.md` (PR #175). It closes the gap that no drill format exists (Requests #28 and #29, "Verify (Muse)"). Nothing here authorises a production change. Production is touched only as a **read** of its current head SHA.

Principle: **a drill produces the same evidence a real promotion or rollback would.** Every drill step below maps to a numbered step of the runbook it rehearses, and each records the same five things: **who, when, source SHA, checks performed, result.** A drill record that is missing any of them is not a drill record.

Notation follows the runbooks: **[GAP: …]** is a step the adopted text does not specify; **[OPEN: …]** needs Claude's decision. Placeholders such as `‹…›` are filled at drill time and are not invented here.

---

## 0. Rules for every drill

1. **Staging line and staging database only.** Targets are the `staging` branch, its mirror `aalshalfi/azal-restaurant-staging`, and the staging database. Do not fast-forward or revert `main`. Do not touch the production database. Reading production's current head SHA is the only permitted production access (#29).
2. A drill follows the real runbook rules unchanged: fast-forward only for promotion, a **revert commit** for rollback, never force-push, reset or cherry-pick (Clarification B, #29).
3. **A drill never approves a real release.** The "owner approval" step is rehearsed with a clearly labelled **DRILL approval** by the person playing the owner, quoting the short SHA. A real owner approval is never reused as a drill approval, and a drill approval never counts as a real one.
4. Logs and records carry labels and fingerprints only — never key material (#27, #28).
5. If a drill is run against a line other than the one actively used for real work, say so in the record. [GAP: how to avoid disturbing Claude's active `staging` branch — a dedicated drill branch and mirror, or a quiet window agreed in advance. Muse's 2026-12-05 note under #28/#29 records that no ad-hoc commit was pushed to the active `staging` branch for this reason.]
6. Every drill record is filed under its own request: promotion drills under **#28**, rollback drills under **#29** (the record location the runbooks already name).
7. A step is **PASS** only if its check was actually performed and the result observed. "Not performed" is a valid, honest entry; "assumed" is not.

## 1. Evidence line — written at every step

Each step below ends with this line, filled in at the moment the step is done:

```
step ‹id› | who ‹name/role› | when ‹date, time, timezone› | source SHA ‹full 40-char› | check ‹what was run or read› | result ‹PASS / FAIL / NOT PERFORMED + one-line observation›
```

- **who** — the person who performed the step (a model counts, with its name).
- **when** — the actual time the step finished, with timezone. [GAP: which timezone the records use; the repo's other logs state Toronto time.]
- **source SHA** — the full 40-character SHA the step acted on. The first step fixes the **drill candidate SHA**; later steps repeat it, or record the new SHA and **why** it changed.
- **check** — the exact command, page or run that was looked at, with a link or ID where one exists (CI run ID, workflow run, deployment ID).
- **result** — what was observed, not what was expected.

## 2. Header of a drill record (both kinds)

| Field | Value |
|---|---|
| Drill ID | ‹placeholder; format not decided — see the release-ID GAP in `promotion-runbook.md`› |
| Kind | promotion rehearsal / rollback rehearsal (code-only) / migration-recovery rehearsal |
| Filed under | #28 / #29 |
| Run by (who) | ‹name› |
| Started / finished (when) | ‹…› / ‹…› |
| Targets | staging line ‹SHA before›, mirror ‹repo›, staging database ‹label only› |
| Production head SHA read (read only) | ‹full SHA› read at ‹when› by ‹who› |
| Runbook versions used | ‹commit of `promotion-runbook.md` / `rollback-checklist.md`› |
| Outcome | PASS / FAIL / ABORTED, and the list of GAP or OPEN items the drill surfaced |

## 3. Promotion rehearsal (rehearses `promotion-runbook.md`)

Goal: one full rehearsal promotion between staging-grade targets, using the real record template end to end (#28 Verify). Rehearse the staging-to-"production" step against the **staging line**, as in rule 1 of section 0.

| Step | Rehearses runbook | Action | Evidence to record (beyond the section 1 line) |
|---|---|---|---|
| P1 | §1 Branch | Pick a **harmless** change on a feature branch (a documentation-only or comment-only change; no behaviour change). Merge it to the staging line. Before cutting the candidate, merge `main` into `staging`. | Branch name; the merge result; staging head SHA before and after. This SHA is the **drill candidate SHA**. |
| P2 | §2 Staging publication | Watch the mirror workflow run for that push. | Workflow run ID and link; mirror head SHA after the run (the **mirror publishing SHA**, distinct from the source SHA); whether the run failed closed or published. |
| P3 | §2 step 3 Fail-closed checks | Confirm the environment checks ran (production project, live-mode Stripe, allowlist). | Which checks ran and their result. Do **not** try to defeat a check on the real pipeline. [GAP: whether a deliberate failing-check drill is wanted, and on which target.] |
| P4 | §2 step 5 Migrations | State whether the candidate includes migrations. If none, record the word **"none"**. If any, apply them to the **staging database** and keep the proof. | Migration versions or "none"; apply proof (who applied, when, result). |
| P5 | §3 steps 1–3 Verification | Verify on the staging URL as a real customer along the agreed journey. Read `version.json` from the staging site. Record the CI and browser-test run IDs for the candidate SHA. | The journey steps actually walked (list them); `version.json` source SHA, build ID and environment label; whether it **equals the candidate SHA**; CI run ID and browser-test run ID, with links; payment/refund path result if in scope. [GAP: the enumeration of "the full journey" — record what was walked rather than claiming completeness.] |
| P6 | §4 Summary and record | Prepare the promotion summary (exact SHA, diff, risk, rollback path) and fill the **release record** with all fields from #28. | The completed record, with every field filled or explicitly marked "not applicable in a drill" with a reason. The rollback target (previous head SHA) must be a real SHA. |
| P7 | §5 Approval | The person playing the owner sends a **DRILL approval** naming the candidate's short SHA. | Approver, approval time, the short SHA quoted. A reply without the SHA is recorded as **not an approval** (the rule is rehearsed, not skipped). |
| P8 | §5 step 4 Void check | Rehearse the void: make a **second, harmless** commit on the staging line, or simulate it, and confirm the process stops and asks for re-verification. | The new SHA; the rule applied ("anything that changes after approval voids it"); the re-verification done. Skip only if it would disturb the active line, and record "NOT PERFORMED" with the reason. |
| P9 | §6 Pre-promotion checks | Re-run the checks: current line SHA re-fetched; candidate equals the tested SHA; ancestry (`main` / base is an ancestor of the candidate). | The commands run and their output; each check PASS or FAIL. [OPEN: the §4 amendment about docs-only drift. Record which rule was applied and the `git diff --quiet` result for the published site files if that rule is used.] |
| P10 | §6 step 5 Fast-forward | Fast-forward the **drill target line** to the candidate. No merge commit. | The command; before and after SHAs; confirmation that it was a fast-forward (no merge commit created). |
| P11 | §7 Health check | Read the published drill site's own config / `version.json`; assert project ref, payments mode and SHA match the record; load the menu from the intended backend. | The values read and compared; the deployment ID and config fingerprint (safe public identifiers only). |
| P12 | §7 step 2 / §8 Close | Run the post-publish smoke and close the record. | Smoke steps walked and result; **elapsed time from P1 to P12**; the filed record's location under #28. [GAP: the exact smoke steps, time limit and owner (see the runbook).] |

**A promotion drill passes** when P1–P12 each have a complete evidence line, the record has every field, and the rule checks (P7 no-SHA-no-approval, P8 void, P9 stop-on-drift) were rehearsed or explicitly marked NOT PERFORMED with a reason.

## 4. Rollback rehearsal — code-only (rehearses `rollback-checklist.md` §A)

Goal: the timed revert-commit drill on the staging line, with smoke results (#29 Verify). The revert path is **proven by doing it**.

| Step | Rehearses checklist | Action | Evidence to record |
|---|---|---|---|
| R1 | Start | Start the clock. Note the staging line head. | Start time; the **known-good target SHA** (the head the line should return to). |
| R2 | Setup | Land a **harmless, clearly labelled** "incident" commit on the staging line (for example a visible text change). Confirm it published. | The **incident commit SHA**; the mirror run ID; evidence that the staging site now shows the incident change. |
| R3 | A.1 Declare | Declare the incident and name who may start a rollback. | Declarer, rollback owner, time. [GAP: who may declare and start a rollback — record who did it in the drill.] |
| R4 | A.2 Revert | Create a **revert commit** returning the published tree to the known-good target. Never force-push, never reset, never move the line backwards. | The exact commands used; the **recovery (revert) commit SHA**; confirmation that history only moved forward. [GAP: the git procedure for reverting a range — record what was done as a draft procedure for review.] |
| R5 | A.3 Publish | Publish the revert commit to the staging line. | The push result; protections met or bypassed and how. [GAP: the emergency path through branch protection — record what blocked or allowed the push.] |
| R6 | A.4 Verify | Run the short verification checklist against the published staging site: `version.json` SHA and environment label; project ref; payments mode; the menu loads from the intended backend; the incident change is gone. | Each assertion and its result; the **post-rollback smoke result**. [GAP: the emergency checklist's contents — record what was actually checked.] |
| R7 | A.5 Record | Stop the clock. Record the five #29 items. | Incident commit SHA, known-good target SHA, recovery commit SHA, post-rollback smoke result, **elapsed time** (R1 to R6). |
| R8 | A.6 Afterwards | State where the corrected change would go back through the normal road. | The pointer to the `promotion-runbook.md` path used. [GAP: whether an emergency revert needs a record under the release's own request number.] |

**A rollback drill passes** when the tree on the staging line equals the known-good target (compare the tree, not the commit ID: the revert is a new commit), the line was never rewritten, the smoke passed, and all five #29 items plus the evidence lines are filed under #29.

## 5. Migration-recovery rehearsal (rehearses `rollback-checklist.md` §B)

Goal: one migration-recovery rehearsal on the **staging database** (#29 Verify). It rehearses the written recovery plan, not a production recovery.

| Step | Rehearses checklist | Action | Evidence to record |
|---|---|---|---|
| M1 | B plan | Pick a migration (a staging-applicable one, or a harmless test migration) and write its **recovery plan before apply**: forward-fix SQL or restore path, a **named owner**, a **stop condition**. | The plan text; the named owner; the stop condition; which side effects **cannot be undone** (for example emails already sent or Stripe refunds). |
| M2 | B plan | Capture the staging database's state before the apply, to compare later. | What was captured (labels, counts or hashes of safe identifiers; never personal data); when; by whom. |
| M3 | B apply | Apply the migration to the staging database. | Migration version; who applied; when; apply result. |
| M4 | B incident | Trigger the stop condition (simulated) and execute the recovery plan. | The condition hit; the steps run; the result; the stop-condition rule observed. |
| M5 | B compare | Compare the staging state after recovery with M2. | What matched and what did not, listed plainly. |
| M6 | B reconcile | Rehearse the **payments/refunds reconciliation** for the affected window (Stripe test-mode versus orders on staging). | Window used; the check run; what counted as "reconciled" in the drill. [GAP: the reconciliation procedure itself — queries, who reconciles, what counts as reconciled. Record what was done as a proposal.] |
| M7 | B irreversible | Declare anything irreversible in the record (for example an email already sent). | The declared items, or "none" with the reason. |

**A migration-recovery drill passes** when the plan existed before the apply, the recovery ran against the staging database only, irreversible items are declared, and the reconciliation step was performed or marked NOT PERFORMED with the reason.

## 6. After every drill

1. File the record under **#28** or **#29** with the header table, every evidence line, and the elapsed times.
2. List every **[GAP]** and **[OPEN]** the drill hit, with what was done instead. These feed Claude's review of the runbooks.
3. State plainly what was **not** performed or not verified.
4. Clean up: anything the drill created on the staging line or database stays visible in the record. If it is reverted, the revert is itself an evidence line. No history is rewritten to hide a drill.

## 7. What this drill format does not do

- It does not approve a release, promote to production, change production, or move `main`.
- It does not replace the first real production promotion, which stays a separate owner step.
- It does not define the missing runbook decisions (release ID format, journey enumeration, owner-approval channel, protection interaction). Where a drill needs one, it records what was done and files it as a GAP.
