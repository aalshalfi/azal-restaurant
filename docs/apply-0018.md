# Apply 0018 — T-03 claimed guest orders enter the member's history

**Operator:** authorized project operator / owner only, on isolated staging first. Muse is not an active approver. Requires 0015 (order_owner_present with guest_identity_scrubbed) and 0004 (claim_guest_points).

**What it does:** adds `orders.guest_claimed_at`; rewrites `order_owner_present` as the five ownership states an order can be in; adds the `orders_keep_guest_claimed_at` trigger so the claim stamp may be set once and never cleared or moved; `claim_guest_points()` now also links the caller's own paid guest orders (same Auth-confirmed email, `user_id IS NULL`, `payment_status IN ('paid','refunded')`, not scrubbed) exactly once and returns `orders_linked`. The function checks `auth.users.email_confirmed_at` and requires it to match the JWT email before claiming points or linking orders. No data is deleted; guest fields stay for audit. Safe to re-run.

**Why the fifth state matters (fixed 2026-11-29):** 0015's erasure sets `guest_identity_scrubbed = (user_id is null)`, so a *claimed* order that is later anonymized keeps its owner and claim stamp while losing its guest name, email, phone and note. The first version of this migration had no state for that, so `azal_admin_anonymize_customer_server` aborted with `23514` and the **entire erasure rolled back** — a customer who had claimed her guest orders could never be anonymized again, and her phone number stayed on the order. Reproduced and then fixed on a fresh PostgreSQL 16; `tests/sql/claim-history-behaviour.sql` now pins all five states, both erasure paths and the stamp's immutability.

**Order of application:** production already has 0019, which is numbered after this one, so 0018 will normally be applied to a database that already carries `order_code`. That is safe and is what CI now exercises: 0019 touches neither `order_owner_present` nor `claim_guest_points`. CI applies 0018 twice to prove idempotency.

**Migration-history HOLD:** CI proves SQL behavior by applying 0019 before 0018 with direct `psql` on a disposable PostgreSQL 16 database. It does **not** prove that Supabase CLI's remote migration-history reconciliation will apply a missing 0018 after 0019 is already recorded. Do not run `supabase db push`, `migration repair`, or a manual shared-database apply until the exact supported operator procedure has been reproduced against a disposable clone of the target migration history and reviewed. Never mark 0018 applied before its SQL has actually succeeded.

**Check after apply (J3):** guest order → handed over → register with the same email → "Your orders" lists it and the points are in the balance.

**Rollback:** re-apply the previous `claim_guest_points()` from 0004; linked orders keep their owner. Do not restore the old constraint while stamped rows exist.
