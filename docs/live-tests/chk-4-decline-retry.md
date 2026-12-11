# CHK-4 — staging payment decline and retry test plan

**Scope:** documentation and read-only verification queries. Staging only. No code, database, Stripe settings, or production changes are made by this document.

## Safety and prerequisites

- Use only the AZAL staging site and the Stripe **test** environment. Confirm the Stripe Dashboard account picker says the staging sandbox/test environment before beginning.
- Never enter real card details. Stripe explicitly prohibits testing in live mode with real payment details.
- Use a fresh guest email alias for each independent checkout and record the generated checkout/session identifier.
- Use a valid future expiry (for example 12/34), any three-digit CVC, and any value for other fields unless the test case says otherwise.
- First read `public.azal_payments_mode()` in staging. The in-page `test` mode uses AZAL's three-card client allow-list (4242…4242, 4000…0002 and 4000…9995). Stripe 3DS scenarios are run only in `stripe_test` mode through hosted Stripe Checkout. In `test` mode, 3DS cases are **not applicable**; they are not blocked tests. Do not switch modes, bypass the allow-list, or alter code as part of this runbook.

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

1. Read `select public.azal_payments_mode();` in staging. If the result is `test`, record this section as **NOT APPLICABLE — hosted Stripe 3DS is not part of the in-page test-card flow**, and do not enter 3DS cards there.
2. If the result is `stripe_test`, run three independent new hosted Checkout sessions: 3DS-required-success, 3DS-required-declined, and 3DS-lookup-error. The custom in-page `TEST_CARDS` allow-list does not govern this hosted Stripe Checkout path.
3. For success, complete the authentication challenge in the Stripe test UI. Confirm the user returns to the same checkout and receives one order only after the server confirms payment.
4. For declined and lookup-error cases, confirm the user sees a safe failure state, no paid order is created, and retrying with the baseline card does not duplicate the order.

## Database verification

Run these read-only queries in the **staging** SQL editor. The repository schema uses `public.payment_sessions`, `public.payment_events`, and `orders.payment_status`; it does **not** use `public.payments` or `orders.checkout_session_id`. Record the observed `payment_sessions.session_id` and order ID. Do not paste customer email or personal data into the report.

### 1. Payment session and amount

```sql
select order_id, session_id, amount_cents
from public.payment_sessions
where session_id = '<SESSION_ID>';
```

Expected: the session is associated with the intended order and the expected amount. A missing row is not a pass; record the exact outcome and stop before assuming a session-to-order relationship.

### 2. Payment events and webhook idempotency

```sql
select order_id, provider, provider_event_id, event_type, amount_cents, received_at
from public.payment_events
where order_id = '<ORDER_ID>'
order by received_at, provider_event_id;
```

Expected: one effective payment-success transition. For a webhook replay, the same `provider_event_id` must be deduplicated by the database uniqueness rule; the replay must not create a second effective transition or change the order a second time. Compare the event rows before and after replay. Do not manufacture a new provider event ID when testing a replay.

### 3. Authoritative order state

```sql
select id, payment_status, fulfilment_status, total_cents, placed_at
from public.orders
where id = '<ORDER_ID>';
```

Expected after a successful payment: `payment_status = 'paid'`. After a failed/declined attempt: the order must not become paid. The order state is authoritative; a browser return URL is not proof of payment.

### 4. Session and event consistency

```sql
select ps.order_id, ps.session_id, ps.amount_cents,
       o.payment_status,
       count(pe.provider_event_id) as event_count,
       count(distinct pe.provider_event_id) as distinct_provider_events
from public.payment_sessions ps
join public.orders o on o.id = ps.order_id
left join public.payment_events pe on pe.order_id = o.id
where ps.session_id = '<SESSION_ID>'
group by ps.order_id, ps.session_id, ps.amount_cents, o.payment_status;
```

Expected: exactly one session row for the observed session; event counts reflect the actual attempts, while duplicate delivery of one provider event ID does not increase the distinct-event count or cause a second state transition. Investigate multiple sessions or conflicting amounts rather than declaring a pass.

### Payment mode distinction

- `test`: AZAL's in-site test-card flow. It is guarded by the application's `TEST_CARDS` allow-list and is not a Stripe-hosted 3DS checkout.
- `stripe_test`: Stripe-hosted Checkout in Stripe test mode. Stripe 3DS test cards belong to this path only.
- Read the configured mode using the existing `public.azal_payments_mode()` function in staging; do not infer it from the page label or card number:

```sql
select public.azal_payments_mode();
```

If the result is `test`, do not run Stripe-hosted 3DS cases through the in-site allow-list. If it is `stripe_test`, proceed only through the hosted Stripe Checkout integration. Never switch modes or alter secrets as part of this test.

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
- In `stripe_test`, all three hosted 3DS cases are executed and their outcomes recorded. In `test`, the 3DS section is reported as not applicable, not blocked and not passed.
- No real card, live key, production database, or production endpoint is used.
- Muse records staging results in the numbered MUSE-REQUESTS log.

## NOT verified by this document

No staging checkout was executed; no SQL was run; no Stripe test transaction was initiated. The table and column names in the read-only SQL examples were checked against repository migrations, but the deployed staging schema and payment mode were not independently queried in this documentation-only change.

## References

- Stripe testing overview and test cards: https://docs.stripe.com/testing
- Stripe decline handling: https://docs.stripe.com/declines
