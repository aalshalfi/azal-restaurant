# Runbook check-query sweep, 2026-12-03

Docs-only task. **Result: no runbook text needed fixing; no document was changed.** This note records the sweep.

## Method

- `grep -rniE 'position\s*\('` and `grep -rnE '\.position\b'` over `docs/`, root `*.md` and `supabase/`. The only runbook hit is `docs/apply-0040.md:17`, and it is already the unqualified form `position('slot_full' in pg_get_functiondef(...))`. The qualified form that caused SQL error 42601 (reported in `MUSE-REQUESTS.md:1063`) appears in no runbook now.
- Built a local throwaway Postgres 16.15 with migrations 0001–0040 (`tests/sql/fresh-db.sh full`), then ran every read-only ```` ```sql ```` block in `docs/*.md` (36 blocks) plus `docs/apply-0004-checks.sql` and `docs/supabase-verify.sql` against it.

## Findings

- 32 blocks and both `.sql` files ran without error. This proves they parse and execute, not that each returns the value the runbook expects.
- 4 blocks errored, none a defect in the check itself:
  - `docs/apply-0034.md` block 1: `schema "vault" does not exist`. Supabase's Vault is absent from the local stub; it needs a real Supabase project.
  - `docs/apply-0035.md` block 1 and `docs/apply-0036.md` block 1: contain placeholders (`<order id>`, `<code>`) to be filled in by the operator.
  - `docs/owner-readiness.md` block 4: `not_admin`, it must run as the signed-in admin.
- Not checked: any check run on real Supabase (SQL editor behaviour differs from psql), and blocks that write data.
