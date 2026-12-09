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

## 4. Heartbeat and missed-run detection

A watchdog runs every minute:
- **Stale running:** `status='running'` and `heartbeat_at < now() - allowed_runtime` → mark `timed_out`, finish timestamp, alert.
- **Missing invocation:** expected schedule has no run whose `started_at` falls within schedule interval + grace → alert even though no row exists for the missing run.
- **Repeated failures:** 3 consecutive failed/partial runs, or a failure ratio above the job-specific threshold → alert.
- **Recovery:** next successful run closes the active incident with a recovery event; do not erase earlier failed rows.

Schedule expectations must be explicit configuration (job name, cadence, grace, max runtime, severity), not inferred from observed frequency. A run with zero items and status succeeded is healthy, not a missed run.

## 5. Alert delivery to owner

Use a separate durable `job_alerts` outbox or reuse a suitable existing notification outbox only after confirming its schema and retry guarantees. Alert lifecycle: `open → acknowledged → resolved`. Deduplicate by `(job_name, incident_type, time_bucket)`; include job, last success, last heartbeat, failure count, and a safe run link/ID.

Delivery target is the owner's explicitly configured alert channel (email first, then an optional secondary channel). Address/phone/channel must come from protected settings, never hard-coded. Secrets live in Supabase Vault / Edge Function secrets. Never place alert destination values in logs. A failed alert delivery itself creates an alerting failure and is retried through the outbox.

## 6. RLS and privileges (for Claude's migration spec)

- Enable RLS on `job_runs` and `job_alerts`; revoke anon/authenticated table access.
- Worker writes only through narrow `security definer` functions granted to service_role, with fixed search_path and explicit validation.
- Management can read operational health through an audited, branch/role-limited RPC; ordinary staff cannot read error summaries or global job health.
- No client-side writes; no user-supplied `job_name` outside an allow-list.
- Audit alert acknowledgement and configuration changes.

## 7. Staging failure drills and proof

| Drill | Deliberate staging-only failure | Expected evidence |
|---|---|---|
| Worker crash | Cause a test worker invocation to exit after run start | Run remains running, watchdog marks timed_out, owner alert opens |
| Missed cron | Disable one staging cron job for two intervals | No run appears in expected window; missed-run alert opens |
| Provider failure | Configure a test-only invalid provider credential in staging secret store, run one test item | Failed item counter, sanitized error code, retry behavior and alert |
| Partial batch | Force one item to fail while another succeeds | status partial; exact counters; no lost queue item |
| Alert transport failure | Use a deliberately invalid staging-only alert destination | Alert remains queued/retrying; alert-delivery failure is visible |
| Recovery | Restore the staging worker/secret/schedule | Next success is recorded; incident changes to resolved; history remains |
| Duplicate invocation | Submit same run_key twice | One run row due to unique constraint; no duplicate business side effect |
| Sensitive-data guard | Put a synthetic canary string in a deliberately rejected test payload | Canary absent from job_runs metadata, error_summary and logs |

All drills must use staging-only test data and secrets. Do not test by disabling production jobs or altering production alert destinations.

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
5. Add watchdog and alert outbox; test deliberate failure and recovery on staging.
6. Muse verifies staging drills and attaches evidence.
7. Production apply and alert routing remain separately owner-gated.

## NOT verified

No live staging cron inventory was read; no worker code was changed; no migration was created or applied; no heartbeat or alert was executed. Exact backup/monitoring job names, cadence and current alert destinations remain to be confirmed from staging and the repository's complete schedule definitions.
