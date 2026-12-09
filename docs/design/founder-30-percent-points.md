# P2-3 — Founder +30% points earning: design and spec (review before implementation)

## Trace of current behavior

- The member-facing promise exists in the EN/FR/AR translation catalogue in `script.js` as `authFounderNote`: founding members earn 30% extra points on every order, for life, with a note that the bonus begins when the full Majlis points program opens.
- `auth.js` derives founder status from the immutable-looking member number range 10001–10100 (`isFounder`).
- The promise is intentionally hidden today: `FOUNDER_BONUS_SHOWN = false`; the source comment says the +30% earning system is not built yet and the note must remain hidden until it is.
- Current account points are read as the sum of `points_ledger.delta_points`. The visible founder badge is separate from the earning calculation.
- I found no founder multiplier in the client-side points read path or in the order/points behavior evidence inspected for this task. This is not proof that no server-side rule exists anywhere: the authoritative server function that awards points and the full migration chain must be inspected by Claude before implementation.

## Proposed rule — requires Claude approval

1. **Eligibility:** a member is a founder only when the server-side membership/profile record has a permanent founder designation assigned by the owner (or an explicit immutable member-number range confirmed by Claude from the schema). Do not trust a browser-supplied member number or a client-side flag.
2. **Rate:** apply a 1.30 multiplier to the base points earned on eligible paid orders. Calculate once on the server using integer arithmetic and a documented rounding rule: `floor(base_points * 130 / 100)`. No client calculation may determine ledger entries.
3. **Timing:** create the base earning and founder bonus in the same server transaction as the normal order earning/settlement, at the same business event as the existing points award. Refund/reversal behavior must reverse the exact points actually granted, including the bonus, and remain idempotent.
4. **Ledger:** prefer a separately identifiable ledger row for the bonus (e.g. `FOUNDER_BONUS`) rather than obscuring the base award. Each row must reference the order and be unique per order + earning component. If the existing ledger model cannot represent this safely, Claude must specify a schema extension.
5. **Receipt/history:** show the base points, founder bonus points, and total points separately on the order receipt/history. The bonus line appears only when a server response confirms that bonus was granted. No text promise is made to a non-founder.
6. **Retroactivity:** no retroactive bonus unless the owner explicitly approves a separate backfill plan. The default is prospective only after the rule is enabled.
7. **Eligibility changes:** founders retain lifetime eligibility once designated. A manager cannot remove founder status through ordinary staff permissions. Any exceptional correction is owner-only and audited.

## Required server behavior to implement later

- One authoritative server function computes base points and bonus from trusted database state.
- It must lock or otherwise serialize the earning event, enforce idempotency, and create the ledger entries atomically.
- The client receives the exact awarded breakdown from the server and renders it; it never computes or submits the multiplier.
- Refund, cancellation, missing-item adjustment, and any points correction paths must reverse or adjust the actual ledger entries exactly once.
- Owner-only designation and any change are audited.

## SQL specification tests (intentionally NOT implemented yet)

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