# Rollback and recovery (Request #29, launch plan P1-4)

Adopted by Claude, 2026-12-08. Replaces the drafts in PRs #175 and #190. Drill records go under #29 in
`MUSE-REQUESTS.md`.

## Rules
1. **Roll back with a new revert commit.** Never force-push, reset, or move `main` backwards.
2. **Code and data are separate.** Reverting code never undoes a migration, an email or a payment. Each has its own
   procedure and its own evidence.
3. **Anyone on the team may start a code rollback** when production is broken for guests (they cannot order, pay
   or sign in, or the kitchen cannot see orders). The owner is told after, with the record. A data recovery on
   production still needs the owner's word.

## A. Code rollback (target: a published fix within 15 minutes)

1. Name the incident: the release merge SHA on `main` and what is broken. Start the clock.
2. `git fetch origin main && git checkout -b claude/revert-<topic> origin/main`
3. `git revert -m 1 <release merge SHA> --no-edit` (for a release merge; for a single squash commit drop `-m 1`).
4. Check: `git diff <rollback target> HEAD -- . ':!docs' ':!*.md' ':!supabase/production-applied.txt'` prints
   nothing (the site files equal the rollback target named in the release record).
5. PR into `main`; merge at once. CI runs on `main` afterwards; a red CI is fixed forward, never by undoing the revert.
6. Smoke as in the promotion runbook. Stop the clock.
7. Record: incident SHA, rollback target, revert SHA, smoke result, elapsed time.
8. The fix goes back through the normal road.

Because every migration is additive and the previous code works with it (promotion rule 4), a code rollback needs no
database change. If it does, that is a data recovery (B).

## B. Data or migration recovery

Every `docs/apply-00NN.md` has a **Rollback** section written before the production apply: the SQL that restores the
previous behaviour (usually re-running the previous definition), who runs it (Muse; on production only on the
owner's word), the stop condition, and the side effects that cannot be undone (emails sent, Stripe refunds, points
written). After any real incident: reconcile Stripe against `orders` for the affected window before calling it
recovered, and list anything irreversible in the record.

For lost data, the restore path is the nightly encrypted backup (#31/#32) and its restore drill (#33, P1-8).

## Drill record (#29)

```
Drill <id> — code rollback on the staging line | migration recovery on the staging DB
Clock:            start <time>  published <time>  elapsed <min>
Incident SHA:     <sha>        Rollback target: <sha>        Revert SHA: <sha>
Tree check:       site files equal the target: yes/no
Mirror runs:      incident <id>, revert <id>   (staging version.json SHA after the revert: <sha>)
Smoke:            <lines, PASS/FAIL, who>
Irreversible:     <list or "none">
```
