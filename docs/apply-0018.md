# Apply 0018 — T-03 claimed guest orders enter the member's history

**Operator:** Muse / authorized lead only, on staging first. Requires 0015 (order_owner_present with guest_identity_scrubbed) and 0004 (claim_guest_points).

**What it does:** adds `orders.guest_claimed_at`; widens `order_owner_present` so a member-owned order may keep its guest name/email when stamped; `claim_guest_points()` now also links the caller's own paid guest orders (same verified email, `user_id IS NULL`, not unpaid, not scrubbed) exactly once and returns `orders_linked`. Points logic is unchanged. No data is deleted; guest fields stay for audit. Safe to re-run.

**Check after apply (J3):** guest order → handed over → register with the same email → "Your orders" lists it and the points are in the balance.

**Rollback:** re-apply the previous `claim_guest_points()` from 0004; linked orders keep their owner. Do not restore the old constraint while stamped rows exist.
