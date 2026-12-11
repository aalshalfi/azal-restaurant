# P1-9 part 1 — background job records and heartbeat design

**Status:** design only. No migration, runtime instrumentation, alert delivery, schedule, or settings change is included in this task.

## 1. Existing system traced

The current operational model already has durable domain queues and scheduled workers:
- Customer email delivery uses `order_outbox`, claimed and recorded by `azal_email_claim` / `azal_email_result`, with the `email-sender` Edge Function and `azal-email-sender` pg_cron job (see `docs/apply-0033.md`).
- Stripe refunds use `refund_requests`, claimed and recorded by `azal_refund_claim` / `azal_refund_result`, with the `stripe-refund` Edge Function and `azal-stripe-refund` pg_cron job (see `docs/apply-0034.md`).
- Database backup and monitoring schedules also need to be included in the eventual inventory; this document does not assume their exact deployed names or cadence without reading the live staging schedule.

The queue tables describe business work, not the health and outcome of every worker invocation. A separate operational ledger is needed so a worker that runs and claims zero rows is distinguishable from a worker that never ran.

## 1A. Additional durable queues and existing worker entry points

The inventory must include these existing business queues as well as the order/refund queues:

- **Printing:** `public.print_jobs` is claimed and settled through `public.azal_print_claim` and `public.azal_print_settle` (migration `0046_print_jobs.sql`). The run record should count claimed print jobs and their final outcomes without storing ticket/customer payloads in `metadata`.
- **Reservation email:** `public.reservation_outbox` is claimed through `public.azal_reservation_email_claim` (migration `0037_reservation_emails.sql`). Count claimed/sent/failed/skipped reservation messages separately from order-email work. Preserve the existing outbox idempotency and retry semantics.
- **Order email:** `order_outbox` / `azal_email_claim` / `azal_email_result` remain the existing email sender path (0033).
- **Refunds:** `refund_requests` / `azal_refund_claim` / `azal_refund_result` remain the existing refund path (0034).

Do not merge these business queues into `job_runs`: the operational ledger records worker invocations; the domain queues remain the source of truth for individual business work items.

## Why `cron.job_run_details` is not the operational ledger

`cron.job_run_details` records execution of scheduled SQL commands. It does not provide the domain-level count of items claimed, sent, printed, refunded, or failed, nor does it prove that the worker's business effects were reconciled. It is also not the application-facing, RLS-governed operational record proposed here. Retain it as useful scheduler evidence, but do not treat it as a substitute for per-invocation `job_runs` rows and queue-derived counters.

## 2. Proposed `public.job_runs` table

One row per invocation (including scheduled no-op invocations).

| Column | Type / rule | Purpose |
|---|---|---|
| `id` | bigint identity PK | Stable run identifier |
| `job_name` | text not null | Stable allow-listed worker name |
| `run_key` | text not null | Invocation identifier / idempotency key |
| `trigger` | text not null check | `cron`, `manual`, `retry`, `webhook`, `backup` |
| `started_at` | timestamptz not null | Server timestamp at start |
| `heartbeat_at` | timestamptz not null | Last confirmed progress |
| `finished_at` | timestamptz null | Null while running |
| `status` | text not null check | `running`, `succeeded`, `partial`, `failed`, `timed_out` |
| `items_seen` | integer not null default 0 | Work items examined |
| `items_succeeded` | integer not null default 0 | Completed items |
| `items_failed` | integer not null default 0 | Failed items |
| `error_code` | text null | Sanitized stable error code |
| `error_summary` | text null | Redacted, bounded diagnostic |
| `metadata` | jsonb not null default '{}' | Non-sensitive safe context only |
| `created_at` | timestamptz not null default now() | Insert timestamp |

Constraints/indexes:
- Unique `(job_name, run_key)` to make start recording idempotent.
- Check `finished_at is null` only while running, and finished statuses have a finish time.
- Non-negative counters; `items_succeeded + items_failed <= items_seen` where the worker's accounting permits it.
- Index `(job_name, started_at desc)`, `(status, heartbeat_at)`.
- No customer names, email, phone, addresses, order payloads, card data, secrets, auth headers, or raw provider responses in metadata/errors.

## 3. Which workers write a run

Every worker writes exactly one run row:
1. `email-sender`: one invocation row; counters from claimed/sent/failed outbox items.
2. `stripe-refund`: one invocation row; counters from claimed/succeeded/failed refund requests.
3. Backup job: one invocation row with backup identifier, size/checksum metadata only, and verification outcome; never include storage credentials or backup contents.
4. Monitoring/health scheduled job: one invocation row; counters for checks and failures.
5. Every other pg_cron job discovered in staging: add it to the allow-list and instrument it before declaring the inventory complete.
6. Any future scheduled job, retry worker or manually triggered maintenance worker must use the same wrapper. Webhook handlers are not cron workers; if their execution needs operational tracking, use trigger `webhook` with a distinct stable name.

A run starts before claiming work. Heartbeat is updated after each bounded batch or meaningful checkpoint, not per individual row. Completion writes final counters and status in a transaction where possible.

## 4. Run health and missed-run detection

There is no database watchdog or in-database scheduler for missed runs. The independent watcher is **Healthchecks.io**, as directed by the owner in MUSE-REQUESTS #35–#36.

- Each critical periodic worker writes its invocation to `job_runs`: start before claiming work, update `heartbeat_at` after a bounded batch or meaningful checkpoint, and write its final counters and status.
- A worker sends its own Healthchecks success ping **only after the business work and the successful `job_runs` completion have committed**. Never ping before commit, from a finally block, or after a failed/partial run.
- A crash, failed run, or missing scheduled invocation produces no success ping. Healthchecks applies the configured interval and grace period and alerts the owner directly when that check goes down.
- A run with zero claimed items is healthy when the invocation completed successfully and committed; the worker still sends its success ping.
- The Management status card reads the durable `job_runs` records. It displays a row still in `running` beyond its allowed runtime as stale, alongside its last heartbeat and run details; it does not mark the row timed out or send an alert.
- Expected cadence, grace and max runtime are configured in the Healthchecks account for each critical worker, using the actual staging schedule inventory. Do not invent job names or add any Healthchecks ping URL or secret to this repository.

A subsequent committed successful run updates `job_runs` and sends the next success ping; Healthchecks then records recovery. Earlier failed/stale run rows remain available for audit.
 
## 5. Owner alerts — Healthchecks.io only

Healthchecks.io is the sole missed-run watcher and owner-alert path. Configure one check per critical periodic worker and let Healthchecks notify the owner directly when a success ping is missed. The app does not create a second alert outbox, alert lifecycle, acknowledgement workflow, or fallback alert sender.

The Healthchecks account, check intervals, grace periods, notification destinations and delivery verification are owner-side configuration. This repository contains no ping URLs, notification URLs, destination addresses, tokens or secrets. A worker's ping is issued only after the corresponding successful database commit; the absence of that ping is the signal Healthchecks monitors.

## 6. RLS and privileges (for Claude's migration spec)

- Enable RLS on `job_runs`; revoke anon/authenticated table access.
- Worker writes only through narrow `security definer` functions granted to service_role, with fixed search_path and explicit validation.
- Management can read operational health through an audited, branch/role-limited RPC; ordinary staff cannot read error summaries or global job health.
- No client-side writes; no user-supplied `job_name` outside an allow-list.
- Audit any Management configuration changes to the operational status view or worker policy.

## 7. Staging failure drills and proof

| Drill | Deliberate staging-only failure | Expected evidence |
|---|---|---|
| Worker crash | Cause a test worker invocation to exit after run start | The `job_runs` row remains `running` with an aging heartbeat; the next expected Healthchecks ping is missed and the check goes down, alerting the owner directly |
| Missed cron | Disable one staging cron job for two intervals | No new successful run/ping appears; the Healthchecks check goes down and alerts the owner |
| Provider failure | Configure a test-only invalid provider credential in staging secret store, run one test item | Failed item counter and sanitized error code are committed; no success ping is sent; Healthchecks check goes down at its configured threshold |
| Partial batch | Force one item to fail while another succeeds | `status='partial'`; exact counters; no lost queue item; no success ping for a run that did not fully succeed |
| Recovery | Restore the staging worker/secret/schedule and let a complete run commit | New successful `job_runs` row and post-commit Healthchecks ping; Healthchecks records recovery; previous run history remains |
| Duplicate invocation | Submit same `run_key` twice | One run row due to unique constraint; no duplicate business side effect |
| Sensitive-data guard | Put a synthetic canary string in a deliberately rejected test payload | Canary absent from `job_runs` metadata, error summary and logs |
| Healthchecks alert path | Use the Healthchecks test facility or a staging check with a deliberately missed ping | Owner confirms receipt through the configured Healthchecks destination; no ping URL or destination secret is added to the repository |

All drills must use staging-only test data and secrets. Do not test by disabling production jobs or altering production alert destinations. Never deliberately invalidate the owner's real Healthchecks notification destination to test delivery.

## 9. Coordination and monitoring dependencies

This design is the database/run-record portion of the owner's monitoring sequence in `aalshalfi/azal-ops/MUSE-REQUESTS.md`:

- **#34 (M1):** durable run records for critical jobs — email sender, refund processor and Stripe webhook, with success recorded only after commit and queue backlog-age measures.
- **#35 (M2):** independent watcher and admin status-card feed. Claude objected to placing a minute-level watcher in Muse's scheduled runtime; the owner ruled for direct Healthchecks monitoring instead. The admin card reads the durable run records.
- **#36 (M3):** Healthchecks dead-man's switch and direct owner alert path. The Healthchecks account's owner-side setup/login and destination verification are separate prerequisites; do not embed ping URLs or destination secrets in this repository.
- **#37 (M4):** alert thresholds, routing, suppression and deliberate-failure proofs, including backup-export heartbeat and recovery evidence.

The backup worker is in the critical monitoring set in #34–#37 as **backup export**. Its exact deployed schedule/job name and cadence must be confirmed from the staging schedule inventory before adding an allow-list entry; do not invent a cron name. The same applies to monitoring/health jobs.

## 8. Implementation order

1. Inventory every staging cron job and its owner, schedule, timeout and queue.
2. Claude reviews this design and produces the migration/RPC spec.
3. Build schema + security functions on a branch; SQL tests for RLS, run lifecycle, idempotency, stale detection and redaction.
4. Instrument one worker at a time (email, refund, backup, monitoring); preserve existing queue semantics.
5. Add the post-commit Healthchecks success ping to each critical worker; test a missed ping and recovery on staging. The Management card reads `job_runs` and highlights stale `running` rows.
6. Muse verifies staging drills and attaches evidence.
7. Production apply and alert routing remain separately owner-gated.

## NOT verified

No live staging cron inventory was read; no worker code was changed; no migration was created or applied; no Healthchecks ping or owner alert was executed. Exact backup-export job name and cadence, and owner-side Healthchecks checks/destinations, remain to be confirmed. No ping URL or destination secret is stored here.
