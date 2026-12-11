# P2-3 — Founder +30% points earning: design and spec (review before implementation)

## Trace of current behavior (verified against the current migration chain)

- The member-facing promise exists in the EN/FR/AR translation catalogue in `script.js` as `authFounderNote`. The earning multiplier is not implemented in the verified earning paths.
- The immutable member number is stored in `public.profiles.member_number`. Migration `0013_member_number.sql` assigns it server-side, enforces uniqueness and a minimum of 10001, and rejects later changes through `azal_keep_member_number()`. The founder cohort is the member-number range **10001–10100**; eligibility must be derived server-side from this stored value, never from browser-supplied metadata.
- The principal member earning path is `public.staff_update_order(uuid,text)` in migration `0004_ordering_functions.sql`: when a paid order reaches `handed_over`, it computes the base award and inserts `public.points_ledger(user_id, order_id, event_key, entry_type, delta_points, reason)` with `event_key = 'earn:' || order_id` and `entry_type = 'earn'`. Guest orders create `points_claims`; `claim_guest_points()` in `0004` / `0018_claim_links_orders.sql` transfers the claim into the same earn ledger event after verified-email claim.
- The ledger's `event_key` is the idempotency key. The founder bonus must therefore use its own stable, unique event key and a distinct ledger row; it must not alter or duplicate the base earn row.
- Refund reversal is in `azal_admin_refund_effects()` from migration `0025_admin_cancel_refund_points.sql`; it currently finds the order's `earn` row and writes `earn_reversal:<order_id>` for the base amount. Kitchen rejection in `0012_kitchen_reject.sql` returns redeemed points but does not create an earn reversal. These paths must be considered explicitly before bonus activation.
- The owner/admin points adjustment path is `azal_admin_points_adjust()` in `0025`; it creates a separate `adjustment` row and is not an earning path.
- No migration or SQL test for the founder multiplier is included in this design PR. This document does not claim the feature is implemented.

## Proposed rule — requires Claude approval

1. **Eligibility:** founder eligibility is the server-side predicate `public.profiles.member_number between 10001 and 10100`, using the immutable number assigned by migration 0013. The predicate must query the profile row inside the trusted server function. Never trust a browser-supplied member number or client-side flag.
2. **Rate:** apply a 1.30 multiplier to the base points earned on eligible paid orders. Calculate once on the server using integer arithmetic and a documented rounding rule: `floor(base_points * 130 / 100)`. No client calculation may determine ledger entries.
3. **Timing:** create the base earning and founder bonus in the same server transaction as the normal order earning/settlement, at the same business event as the existing points award. Refund/reversal behavior must reverse the exact points actually granted, including the bonus, and remain idempotent.
4. **Ledger:** use a separate `points_ledger` row with `entry_type='earn'`, a stable distinct event key such as `founder_bonus:<order_id>`, and a reason that identifies the founder bonus. The existing ledger already supports the required columns; preserve the unique `event_key` idempotency rule. Do not add a new entry type without a demonstrated need.
5. **Receipt/history:** show the base points, founder bonus points, and total points separately on the order receipt/history. The bonus line appears only when a server response confirms that bonus was granted. No text promise is made to a non-founder.
6. **Retroactivity:** no retroactive bonus unless the owner explicitly approves a separate backfill plan. The default is prospective only after the rule is enabled.
7. **Eligibility changes:** member numbers are immutable under migration 0013; the 10001–10100 cohort therefore remains stable. Do not add a mutable client flag or manager-editable founder setting.

## Required server behavior to implement later

- One authoritative server function computes base points and bonus from trusted database state.
- It must lock or otherwise serialize the earning event, enforce idempotency, and create the ledger entries atomically.
- The client receives the exact awarded breakdown from the server and renders it; it never computes or submits the multiplier.
- Refund, cancellation, missing-item adjustment, and any points correction paths must reverse or adjust the actual ledger entries exactly once.
- Owner-only designation and any change are audited.

## SQL specification tests (required before implementation; not yet present)

The following behavior is the contract Claude should approve. These tests are specifications, not passing implementation evidence:

| Test | Fixture | Expected |
|---|---|---|
| Founder earns bonus | eligible founder, base award 100 | base 100 + bonus 30 = 130 |
| Non-founder unchanged | non-founder, base award 100 | exactly 100 |
| Client spoof rejected | non-founder supplies founder/member-number metadata | still exactly 100 |
| Duplicate settlement | same order settled twice | only one base + one bonus award |
| Concurrent settlement | two sessions settle same order | one effective award |
| Refund reversal | founder order earning 130, full refund | exactly 130 reversed, once |
| Partial refund | founder order with partial item refund | reversal follows existing proportional/line policy and includes bonus component; no over-reversal |
| Owner-only designation | staff/manager attempts to set founder | denied |
| Audit | owner designates founder | one audit record |
| Rounding | base award values around fractions | deterministic floor rule |

A concrete SQL test harness must be written against the actual award function and ledger schema only after Claude identifies those names and confirms the current migration chain. The tests must fail against today's unimplemented behavior and become ordinary passing assertions when the feature is built; they must not be represented as green by a TODO wrapper.

## Decision needed from Claude review

- Confirm actual server points-award function and all callers.
- Confirm the canonical founder flag and whether member numbers 10001–10100 are guaranteed never to be reassigned.
- Confirm the points award timing and the exact refund/partial-refund policy.
- Approve or replace the floor rounding rule.
- Confirm receipt/history data contract.
- Only after these are settled should an implementation task and executable SQL tests be filed.

## NOT verified

No migration or SQL test was added because the exact server award function and ledger schema have not yet been established from the complete migration chain. No points were granted or reversed. No UI or payment behavior changed.