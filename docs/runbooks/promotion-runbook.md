# DRAFT FOR CLAUDE'S REVIEW — Promotion runbook (staging → production)

Status: **draft, not adopted, not rehearsed.** Written by the Copilot coding agent on 2026-12-03 for Claude's review. Nothing here authorises a promotion; the first real production promotion is a separate owner step (Request #28).

Sources (nothing outside them is stated as a step):
- **PLT-5 / Item 1**, the six-clause formula, adopted by the owner 2026-12-02 — `DEVELOPMENT-DEBATE.md` (lines 240–246, adoption at 284–292), including Clarifications A and B and the mirror discipline.
- **Requests #26, #27, #28** — `MUSE-REQUESTS.md` (the "Foundation Plan — Item 1" series).
- Muse's design answers (PLT-5 implementation design, Q2) in `DEVELOPMENT-DEBATE.md` — used only for the record fields, and marked where they go beyond the adopted text.

Notation: **[GAP: …]** marks a step the adopted text does not specify. **[OPEN: …]** marks a point where two source texts differ and Claude must decide.

---

## 0. Rules that apply to every step

1. Promotion is a **fast-forward of `main`** to the exact tested SHA. No merge commit, nothing rebuilt from a moving branch (Item 1 clause 4; #28).
2. Never force-push, reset, or cherry-pick around a discrepancy (Clarification B).
3. Only the **owner** approves, and the approval must **name or confirm the candidate's short SHA**. "Approve" without the SHA is not an approval (#28).
4. Any later commit on the staging line voids the evidence (clause 4).
5. Production database changes need the owner's direct word; migrations are tested on staging first and are additive by default (clause 5).
6. A code promotion does not carry or reverse a migration or an external payment (clause 6).
7. Logs and records carry labels and fingerprints only — never key material (#27, #28).

## 1. Branch — build the candidate

1. Work happens on a feature branch in the canonical repository `aalshalfi/azal-restaurant` — the only place code is written (#26).
2. Merge the feature branch to the **staging line** (the `staging` branch). This publishes staging only (clause 4).
3. Before cutting the candidate, merge `main` into `staging`. *(Claude's #28 amendment — see the OPEN point in step 4.)*
4. [GAP: which review/approval a feature branch needs before it may merge to `staging`. #26 says the branch is protected (PR-only, required `site-check`) only in Muse's design text, not in the adopted six clauses.]

## 2. Staging — publication and mirror

1. The mirror workflow (Request #26) runs on a push to `staging`: it checks out the exact SHA, injects the fixed staging config, generates `version.json` (source SHA, build ID, environment label `staging`), pushes to the mirror repo `aalshalfi/azal-restaurant-staging` as a fast-forward, re-reads the mirror head, and fails closed on any mismatch. A failed run leaves the last known-good staging deployment standing.
2. The mirror is written **only** by that workflow's credential (`STAGING_MIRROR_TOKEN`). Nobody hand-pushes to it.
3. Fail-closed environment checks (#27): staging rejects the production project, live-mode Stripe and recipients outside the allowlist. A failure leaves the mirror untouched.
4. Staging shows "STAGING — TEST ENVIRONMENT — NO REAL ORDERS" on every page (clause 2).
5. Migrations in the candidate are applied to **staging first** and the apply proof is kept (clause 5; #28 field "migration versions … with staging-apply proof").

## 3. Verification — staging as a real customer

1. Muse verifies live on the staging URL as a real customer — the full journey — and files the evidence in `MUSE-REQUESTS.md` (clause 4).
2. Read `version.json` back from the staging site and confirm its **source SHA equals the candidate SHA** (#26 Verify; #28 field).
3. Record the CI run ID and the browser-test run ID for the candidate SHA with links (#28).
4. Record the migration versions included and their staging-apply proof, or the explicit word "none" (#28; "none" wording is from Muse's Q2).
5. The payment/refund path in scope for this release is part of the journey (Item 1 scope note, adopted).
6. [GAP: the exact list of journey steps that count as "the full journey" for a given release — the adopted text says "full journey" without enumerating it.]

## 4. Promotion summary and the release record

Prepare the **promotion summary**: exact SHA, diff, risk, rollback path (clause 4). File the release record with exactly these fields (#28):

| Field | Source |
|---|---|
| Release ID | #28 |
| Candidate source SHA | #28 |
| Staging deployment/build ID | #28, Clarification A |
| `version.json` source SHA read back from the staging site | #28 |
| Mirror publishing SHA (distinct from the source SHA — two-SHA provenance) | #28 |
| Migration versions included, with staging-apply proof | #28 |
| CI run ID and browser-test run ID, with links | #28 |
| Evidence links | #28 |
| Known exceptions | #28 |
| Production config fingerprint (hash of safe public identifiers only — project ref + approved payments-mode label; never key material) | #28 |
| Rollback target (previous production head SHA) | #28 |
| Approver + approval time | #28 |

Not in the #28 field list but in Muse's design (Q2) — **[OPEN: Claude to say whether these are added]**: full 40-character SHA, `main` head before promotion, ancestry-check result and timestamp, staging-vs-production fingerprint comparison, rollback plan type, promoter identity, post-promotion production deployment ID and health-check result.

[OPEN: Claude's #28 amendment says docs-only drift on `main` must not void an approval, so the pre-promotion check becomes "candidate equals tested SHA **and** the published site files (`*.html`, `*.js`, `*.css`, `assets/`, `menu.json`, `supabase/`) are byte-identical between the candidate and `main`-after-merge (`git diff --quiet`)". The owner-adopted Clarification B says the tested SHA must be a descendant of the current `main` head and that any advance of `main` stops the process. Which text governs is Claude's decision; step 6 is written as adopted and notes the amendment.]

## 5. Owner approval naming the tested SHA

1. Send the owner the promotion summary and the record. [GAP: the channel and format of the request to the owner — the adopted text says only "the owner's explicit approval".]
2. The owner's approval must quote or confirm the candidate's short SHA. Record the approver and the approval time (#28).
3. A payments-mode change is **not** authorised by a release approval; the pipeline must reject an unauthorised mode change even inside an approved release (#27 clause 2). [GAP: how the approved mode for a release is recorded, beyond "the promotion record (#28)".]
4. Anything that changes after the approval voids it: re-verify and ask again (Clarification B).

## 6. Fast-forward `main` to the tested SHA

Immediately before promoting, re-run the checks (Clarification B; #28):

1. Re-fetch and confirm the current `main` SHA, and that the staging line has not changed since verification.
2. Confirm the candidate **equals the tested SHA** named in the approval.
3. Confirm ancestry: the tested SHA is a descendant of the current `main` head (`main` is an ancestor of the candidate). *(See the OPEN amendment in step 4.)*
4. If anything differs — `main` advanced, or the staging line changed — **stop**. Do not force-push, reset or cherry-pick. Re-verify the new candidate on staging and request the owner's approval again if the candidate changed (Clarification B).
5. If all checks pass: fast-forward `main` to the candidate. Fast-forward only; no merge commit.
6. Production has no build step; GitHub Pages publishes `main` as-is (Claude's final opinion under #27). The production fail-closed checks run as a required CI check on `main` (#27, as adapted). [GAP: whether the promotion is a manually dispatched workflow taking the SHA as input (Muse's design, Q2) or a manual fast-forward push — the adopted text does not choose, and `main` protection is an owner setting.]

## 7. Post-publish health check

1. Read the published production site's own config / `version.json`; assert project ref, payments mode and SHA match the release record; load the menu from the intended backend (#27 clause 3).
2. A post-publish smoke on the production site **closes the record** (#28).
3. Record the production build/deployment ID and the safe config fingerprint (Clarification A).
4. If the health check fails: follow `docs/runbooks/rollback-checklist.md`.
5. [GAP: the exact smoke steps for production, the time limit for running them, and who runs them — #27 gives the assertions, not the procedure or an owner.]

## 8. Close the record

File the completed record under the release's own request number in `MUSE-REQUESTS.md` (#28). [GAP: the "release ID" format.]

## 9. Drill (rehearsal)

The rehearsal checklist P1–P12, with the evidence recorded at each step, is in `docs/runbooks/drill-format.md` (section 3). A drill uses the same steps and records the same who / when / source SHA / checks / result as a real promotion, on the staging line only.

## Gaps summary for Claude

- Feature-branch review rules before merge to `staging`.
- Enumeration of the "full journey".
- Channel/format of the owner approval request.
- Where the approved payments mode for a release is recorded.
- Promotion mechanism: dispatched workflow vs manual fast-forward.
- Exact production smoke steps, time limit and owner.
- Release ID format.
- Docs-only drift: Claude's #28 amendment vs adopted Clarification B.
- How a drill avoids disturbing the active `staging` line (see `drill-format.md`).
