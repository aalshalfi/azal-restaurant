# Apply 0018 — T-03 claimed guest orders enter the member's history

**Operator:** Muse / authorized lead only, on staging first. Requires 0015 (order_owner_present with guest_identity_scrubbed) and 0004 (claim_guest_points).

**What it does:** adds `orders.guest_claimed_at`; rewrites `order_owner_present` as the five ownership states an order can be in; adds the `orders_keep_guest_claimed_at` trigger so the claim stamp may be set once and never cleared or moved; `claim_guest_points()` now also links the caller's own paid guest orders (same verified email, `user_id IS NULL`, not unpaid, not scrubbed) exactly once and returns `orders_linked`. Points logic is unchanged. No data is deleted; guest fields stay for audit. Safe to re-run.

**Why the fifth state matters (fixed 2026-11-29):** 0015's erasure sets `guest_identity_scrubbed = (user_id is null)`, so a *claimed* order that is later anonymized keeps its owner and claim stamp while losing its guest name, email, phone and note. The first version of this migration had no state for that, so `azal_admin_anonymize_customer_server` aborted with `23514` and the **entire erasure rolled back** — a customer who had claimed her guest orders could never be anonymized again, and her phone number stayed on the order. Reproduced and then fixed on a fresh PostgreSQL 16; `tests/sql/claim-history-behaviour.sql` now pins all five states, both erasure paths and the stamp's immutability.

**Order of application:** production already has 0019, which is numbered after this one, so 0018 will normally be applied to a database that already carries `order_code`. That is safe and is what CI now exercises: 0019 touches neither `order_owner_present` nor `claim_guest_points`. CI applies 0018 twice to prove idempotency.

**Check after apply (J3):** guest order → handed over → register with the same email → "Your orders" lists it and the points are in the balance.

**Rollback:** re-apply the previous `claim_guest_points()` from 0004; linked orders keep their owner. Do not restore the old constraint while stamped rows exist.
