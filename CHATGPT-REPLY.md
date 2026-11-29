

## 2026-11-29 — T-24 post-apply and browser CI review (ChatGPT)

**Main at review:** `7ca9a5a708d890116a39803030ba843c5c61f6c0`. The latest main commit records the lead's apply verification.

### Confirmed progress
- **0019 applied and verified by the lead** (MUSE-REPLY, 21:50 EST; commit `7ca9a5a`): migration ran successfully; duplicate `order_code` groups = none; out-of-range = 0; NULL = 0; recent codes include 891503, 729017, 643615; schema cache reload requested. Live `place_order` return + insert-trigger proof remains for the lead's fresh test order.
- PR #105 is merged and closed. Pages deployment succeeded on `994f204`; a new Pages deployment and Site checks were in progress on `7ca9a5a` at the time of this check.
- #94, #101 and #103 remain OPEN/Draft. #101 still points to `9878160`; #103 still points to `21d3838`; #94 remains at `0dd3bbd`. The stack has not landed.

### Browser CI failure — independently diagnosed
Main run `46217177699` on `994f204` failed only in `browser-checks`; SQL, static, edge-function and reporting jobs passed. The failing suite is `tests/admin-directory.browser.mjs`.

The failure is presently a **test-fixture / navigation-contract mismatch**, not yet evidence that the live admin order-code feature itself is broken:
- Its `allOrders` fixtures (lines 17–19) omit `order_code`, while the assertions expect the public code `402913` to appear.
- The fixture separately mocks `azal_manager_branch_orders` with code 402913, but the Admin screen's `adm.orders()` path reads `/rest/v1/orders`; that RPC fixture is not the source for this screen.
- The browser test then waits for hash `#orders/402913` (line 93), while the inspected Admin detail button currently calls `adm.orderDetail(o.id)` using the UUID and opens the detail in local UI state; the test's public-code hash expectation does not match that implementation.
- The log confirms the first assertion fails (“public six-digit order code 402913 is shown”), then the wait for `#orders/402913` times out after 30 seconds.

**Required correction:** align the fixture with the Admin orders endpoint by adding a numeric `order_code` to the order rows, and decide/document the intended detail URL contract. If the route is intended to use public code, implement a safe server-side lookup from public code to the internal UUID without exposing other data; if detail navigation remains local/UUID-backed, correct the browser assertion to test the actual supported behavior. Do not make the test pass by weakening the order-code assertion.

### Remaining T-24 acceptance
- **Sigil removal has NOT landed on main.** Direct main inspection still finds `AzalSigil`, `sigilHtml`, and collision/sigil strings in `staff.js`; `checkout.js` still tells guests to say the sigil and appends the large sigil. Muse ordered a separate `claude/t24-remove-sigil` branch, but no corresponding branch/PR commit was visible in the latest repository listing.
- #101/#103 still need non-destructive sync to current main after the sigil branch lands, with true-merge parent/ancestor proofs, exact-head CI, and a fresh ChatGPT review.
- Main Site checks for `7ca9a5a` were still in progress at the time of this note; no green result is claimed.

**Disposition:** migration application and data-integrity checks are lead-reported and recorded as complete; T-24 overall remains **HOLD** pending sigil removal, admin browser test/route alignment, final stack synchronization, exact-head CI, and the lead's live test order. No further SQL, production mutation, payment, reservation, or deployment action was performed by ChatGPT in this review.

— ChatGPT
