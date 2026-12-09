# CHK-4 — staging payment decline and retry test plan

**Scope:** documentation and read-only verification queries. Staging only. No code, database, Stripe settings, or production changes are made by this document.

## Safety and prerequisites

- Use only the AZAL staging site and the Stripe **test** environment. Confirm the Stripe Dashboard account picker says the staging sandbox/test environment before beginning.
- Never enter real card details. Stripe explicitly prohibits testing in live mode with real payment details.
- Use a fresh guest email alias for each independent checkout and record the generated checkout/session identifier.
- Use a valid future expiry (for example 12/34), any three-digit CVC, and any value for other fields unless the test case says otherwise.
- The existing AZAL checkout currently maps only three test card numbers in the browser: 4242…4242, 4000…0002 and 4000…9995. Do not assume a Stripe 3DS card is accepted by this custom allow-list. The 3DS scenario is **blocked until the current staging checkout path is confirmed to accept a Stripe 3DS test PaymentMethod/card**; do not bypass the allow-list or alter code as part of this test.

## Official Stripe test values

Source: https://docs.stripe.com/testing (checked 2026-12-09).

| Scenario | Card number | Expected Stripe result |
|---|---|---|
| Successful baseline | 4242 4242 4242 4242 | Payment succeeds |
| Generic decline | 4000 0000 0000 0002 | `card_declined`, `generic_decline` |
| Insufficient funds | 4000 0000 0000 9995 | `card_declined`, `insufficient_funds` |
| 3DS required, successful challenge | 4000 0000 0000 3220 | Authentication must be completed for payment to succeed |
| 3DS required, declined after authentication | 4000 0084 0000 1629 | Authentication required; then `card_declined` |
| 3DS lookup processing error | 4000 0084 0000 1280 | Authentication lookup error; payment declined |

Stripe says 3DS redirects do not occur for payments created directly in the Dashboard; use the integration's own front end or an API call. For AZAL, use the staging front end if its payment integration accepts the relevant test card.

## Runbook

For each case, begin with an empty cart and note the UTC timestamp, guest email alias, checkout/session ID (if created), and browser result.

### A. Successful baseline

1. Open https://staging.azalrestaurant.com/menu.html.
2. Add one inexpensive item and continue through checkout.
3. Pay with the successful baseline card above.
4. Confirm the guest reaches the normal order confirmation/tracking path and that exactly one order is created for this checkout session.
5. Record the order ID and payment ID for the SQL checks below.

### B. Generic decline

1. Start a new checkout with a new email alias.
2. Enter the generic-decline card.
3. Submit once. Confirm the page communicates failure and does not display a paid/confirmed order.
4. Without creating a new cart or session, retry once with the successful baseline card if the interface offers retry.
5. Confirm the retry results in one order and one successful payment at most; the declined attempt must not create a second order or a second successful payment row.

### C. Insufficient funds

Repeat B using the insufficient-funds card. Confirm the same invariants. Capture the displayed decline message and the Stripe test Dashboard failure code.

### D. 3DS success / decline / lookup error

1. First verify that the checkout's current card entry path accepts a Stripe 3DS test card. The existing browser allow-list may reject it before Stripe; if so, record **BLOCKED BY CLIENT TEST-CARD ALLOW-LIST** and stop this section.
2. If accepted, run three independent new sessions: 3DS-required-success, 3DS-required-declined, and 3DS-lookup-error.
3. For success, complete the authentication challenge in the Stripe test UI. Confirm the user returns to the same checkout and receives one order only after the server confirms payment.
4. For declined and lookup-error cases, confirm the user sees a safe failure state, no paid order is created, and retrying with the baseline card does not duplicate the order.

## Database verification

Run these read-only queries in the **staging** SQL editor after each scenario. Replace the literal session placeholder with the exact checkout/session ID observed in the browser/network trace. Do not paste customer email or personal data into the report.

### 1. One order per checkout session

```sql
select checkout_session_id, count(*) as order_count,
       array_agg(id order by created_at) as order_ids
from public.orders
where checkout_session_id = '<SESSION_ID>'
group by checkout_session_id;
```

Expected after a successful retry: one row, `order_count = 1`. After a terminal decline with no successful retry: no order row. If the schema uses a different persisted idempotency/session column, stop and record the actual schema field; do not guess or change schema.

### 2. Payment rows for the order

```sql
select order_id, count(*) as payment_rows,
       count(*) filter (where status in ('succeeded','paid')) as successful_rows
from public.payments
where order_id = '<ORDER_ID>'
group by order_id;
```

Expected: at most one successful payment row for the order. If the deployed schema uses a different payment table/status vocabulary, inspect the existing schema and record the correct read-only equivalent; do not mutate it.

### 3. Checkout and payment event audit

```sql
select event_type, provider_event_id, created_at
from public.payment_events
where order_id = '<ORDER_ID>'
order by created_at;
```

Expected: one effective success transition for the order; repeated webhook delivery must not create another order or another successful payment. If this table/column is absent in the staging schema, record that exact fact rather than treating the query failure as a pass.

### 4. Order status and total

```sql
select id, payment_status, fulfilment_status, total_cents, placed_at
from public.orders
where id = '<ORDER_ID>';
```

Expected for success: paid status and the ordinary placed/accepted flow. For failed attempts: no paid order.

## Cart and return-path checks

For every failed payment:
- Cart contents remain available for a retry (or the page clearly explains why a new checkout is required).
- The retry returns to the same checkout/order flow and does not silently empty the cart before success.
- Browser back/forward and refresh do not turn a failed payment into a success state.
- A success return URL alone is never treated as proof of payment; the server-side order/payment state is authoritative.

## Evidence to record

For each run, record: scenario, timestamp, session ID, order ID if any, payment row count, successful payment row count, final page state, cart retained (yes/no), return path correct (yes/no), Stripe test Dashboard outcome, and any mismatch. Redact guest email and all personal data.

## Completion criteria

- All three decline/retry scenarios pass the order/payment idempotency checks.
- The 3DS section passes only if the staging integration actually supports the test flow; otherwise it remains explicitly blocked by the current front-end allow-list and must not be reported as passed.
- No real card, live key, production database, or production endpoint is used.
- Muse records staging results in the numbered MUSE-REQUESTS log.

## NOT verified by this document

No staging checkout was executed; no SQL was run; no live Stripe test transaction was initiated; the schema names in the read-only SQL examples must be checked against the deployed staging schema before use. The existing client-side test-card allow-list was observed in `checkout.js`, and 3DS compatibility is not assumed.

## References

- Stripe testing overview and test cards: https://docs.stripe.com/testing
- Stripe decline handling: https://docs.stripe.com/declines
