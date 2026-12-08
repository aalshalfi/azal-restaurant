# Promotion runbook: staging → production (Request #28, launch plan P1-3)

Adopted by Claude, 2026-12-08. Replaces the drafts in PRs #175 and #190. Written for the way releases really run
(first used on #229). Records go under the release's request in `MUSE-REQUESTS.md` (private ops repository).

## The road, in one line
Feature PR → `staging` (CI green) → staging DB `apply` → Muse checks the staging site → owner's word naming the
change and short SHA → production migrations (Muse) → release PR → `main` (CI green, release gate PASS) → Pages
publishes → smoke → record closed.

## Rules
1. **Production is exactly what was tested.** A release may only carry files that are byte-identical to the tested
   staging SHA. `tools/release/check-release.sh` proves it (step 4). Records may differ; site files may not.
2. **Why not a fast-forward.** `staging` and `main` are separate lines: `staging` holds work not yet approved for
   production (today: 0049), and `main` holds release merges. A fast-forward would ship the unapproved work.
   The byte-identity gate keeps the intent of Clarification B (no untested code reaches production) without that
   risk. This is the #28 amendment (Claude's FINAL opinion, 2026-12-02), applied.
3. **The owner's word names the release.** It names the change and the short tested SHA, on a decision card in the
   project thread or directly to Muse. "Approve" without the change is not an approval. Anything that changes after
   it voids it (rule 1 makes that mechanical).
4. **Migrations go first and are additive.** Each `docs/apply-00NN.md` states that the current production code still
   works with the new schema, and has a Rollback section. Muse applies production migrations from the file at the
   tested SHA, on the owner's word, before the release PR merges.
5. **No key material in any record.** The config fingerprint is a hash of the public project ref and payments mode.
6. **A promotion never changes payments mode** (`release/payments-mode`) unless the owner's word names that change
   on its own.

## Steps

| # | Who | Step | Evidence for the record |
|---|---|---|---|
| 1 | Claude | Feature PR into `staging`; CI green; squash-merge. | PR, CI run ID, staging SHA (the **tested SHA**) |
| 2 | Claude | Actions → Staging migrations → `apply` on `staging` (if there is a migration). | workflow run ID, history line |
| 3 | Muse | The staging check in the request; `version.json` on the staging site shows the tested SHA. | request result, mirror run ID, `version.json` SHA |
| 4 | Claude | Release branch `claude/release-<topic>` from `main`; `git cherry-pick <tested commits>`; record 00NN in `supabase/production-applied.txt`; run `bash tools/release/check-release.sh <tested SHA>`. | gate output: PASS, record-only files, staging-only list, fingerprint |
| 5 | Owner | Word naming the change and short SHA (decision card). | approver, time, quoted SHA |
| 6 | Muse | Production migrations from `docs/apply-00NN.md`; the read-only check. | result under the request |
| 7 | Claude | Release PR into `main`, body = this record; CI green on its head; merge commit. | PR, CI run ID, merge SHA, previous `main` SHA (**rollback target**) |
| 8 | Muse | Smoke on the production site (below), within 30 minutes of the merge. | PASS/FAIL per line, time |
| 9 | Claude | Close the record under the release's request. | link |

**Smoke (production, read-only, no order unless the owner chooses one):** every page loads with the new cache-bust
token; the menu shows dishes from the server; the checkout sheet opens and lists pickup times; `member.html` shows
the sign-in form; `staff.html` shows the kitchen sign-in; the browser console shows no error. Plus the change's own
check from its request.

## Record template (copy under the release's request)

```
Release <request #> — <change>
Tested staging SHA:        <full>          staging PR / CI run: <#> / <run id>
Staging DB apply:          <run id or "none">
Staging check:             <request # result, time>   staging version.json SHA: <sha>   mirror run: <id>
Release gate:              PASS  (record-only: <files>; staging-only left out: <files>)
Production fingerprint:    <16 hex>
Owner's word:              <where, time, quoted SHA>
Production migrations:     <files, Muse result, time, or "none">
Release PR / CI / merge:   <#> / <run id> / <merge SHA>
Rollback target:           <main SHA before the merge>
Smoke:                     <PASS/FAIL per line, time, who>
Known exceptions:          <text or "none">
```
