# SQL behaviour suites, local run, 2026-12-03

Report only. No migration or test was changed. No cloud project, credential or Stripe was used.

## Method

- Throwaway local PostgreSQL 16.15 (Ubuntu apt), `127.0.0.1`, databases created and dropped by the harness.
- Migrations 0001 (`docs/schema-reference/0001_azal_staging_baseline.sql`) and `supabase/migrations/0002`–`0040` applied in order by `tests/sql/fresh-db.sh full`. **Every migration applied cleanly.**
- `bash tests/sql/run-suites.sh` (4m04s), then the inline SQL steps of `.github/workflows/site-check.yml`, extracted verbatim and run locally, then `run-races.sh` and the 0018 rehearsals.
- Supabase CLI 3.5.0 (npm) was installed in `/tmp` only for the CLI-history rehearsal; it talks to the local DB only.
- Not run: the browser suites, the Deno type-check jobs, the staging bootstrap job, and CI itself.

## Result

| Step / file | Result | Detail |
|---|---|---|
| `tests/sql/run-suites.sh` (all suites in `tests/sql/`) | **passed** | 63 PASS lines, 0 FAIL, "PASS: every SQL behaviour suite" |
| `points-redeem-behaviour.sql` | passed | CI step "points redemption" |
| `admin-directory-behaviour.sql` | passed | CI step T-08 |
| `admin-team-access-behaviour.sql` | passed | CI step T-14 |
| `claim-history-behaviour.sql` | passed | CI step T-03 |
| `admin-scope-behaviour.sql`, `reporting-backfill-fixtures.sql`, `reporting-aggregation-behaviour.sql`, `kitchen-reject-behaviour.sql`, `menu-source-behaviour.sql`, `tip-receipt-behaviour.sql`, `options-stripe-behaviour.sql` | passed | CI steps T-25/26 reporting (incl. 0017 fail-closed and 0021/0023 pricing checks) |
| `run-races.sh` (two-session races) | passed | 15 PASS, 0 FAIL |
| `rehearse-0018-data-shapes.sh` | passed | 0018 validates every pre-existing order shape |
| `rehearse-0018-cli-history.sh` | passed | rc=0; "history has 0019 but is missing 0018" and "CLI recorded both 0018 and 0019" |

Check counts inside `run-suites.sh`: review 50, ordering 80, reservations 66, profile 23, contact-phone 14, order-detail 4, member-number 12, tip-receipt 77, menu-manager 42, cancel-refund 51, menu-repair 9, pause-ready-by 25, asap-reject 13, partial 39, auto-ready 31, tracking 35, scheduled-slot 30, email-sender 39, stripe-refunds 30, email-fixes 19, reservation-emails 31, reservation-host 31, offers-reorder 27, track-options 5, no-slot-cap 6, pay-guard 37, pay-live-mode 3, pay-guard-on-live 2. Pinning runs for 0022, 0026 and 0028–0040 also passed.

## Totals

- Failed: **0**. Could not run: **0** of the files above.
- Caveat: the first CLI-history attempt failed only because the `supabase` binary was missing; it passed once the CLI was installed in the sandbox.
- Caveat: results for the inline CI steps were read from logs (`PASS:` summary lines, no `FAIL` assertion lines), not from a harness summary.
