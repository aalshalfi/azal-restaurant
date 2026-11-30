# Apply 0023 — dish options priced on the server, and Stripe Checkout in TEST MODE

**Operator:** the owner (or the project operator he names). Nothing here is applied from a branch, and nothing
here touches live payments. Requires 0021 (place_order v4, the tip, `azal_receipt`) and **0022** (the test-payment
guard, PR #127).

**Order (owner, 2026-11-29):** PR #127 merges first and keeps the number 0022; this migration is 0023 and is applied
after it. Each apply goes to **staging first**; production only on the owner's explicit word, as a separate step.
0023's preflight refuses to run if 0022's guard is missing.

## What it does

1. **Options and extras.** `place_order` v5 (same signature as v4) accepts an optional `options` list on each
   cart line: `[{"option_id": "<uuid>", "quantity": 1..20}]`. Every choice is checked against the dish's own
   groups (required, min, max, the option's own maximum, active, offered at this branch) and priced from
   `branch_option_prices`. The browser never states a price. `order_items.unit_price_cents` is the price of one
   dish as configured; `order_item_options` records the choices for one dish, now with `option_id`, the Arabic
   name and the group name. `azal_receipt` lists the choices under each dish; the kitchen screen shows them.
2. **Stripe Checkout, test mode only.** `payments_mode` gains a third value, `stripe_test`. In that mode the
   fake-card `pay_order_test` is refused, and the guest pays on Stripe's own hosted page, so no card number
   ever touches this site or this database. New: `payment_sessions` (no client access), `azal_payments_mode()`
   (public), `azal_stripe_begin()` (the caller's own order only), `azal_stripe_session_record()` and
   `azal_stripe_mark_paid()` (service role only). A payment is accepted only for the session recorded for that
   order, at exactly the order's total, in CAD, from a test-mode event, once per Stripe event id.

3. **0022's one-way latch knows Stripe test mode.** 0022 latches a database for good when `payments_mode`
   becomes anything but `off`/`test`, or when a provider other than `azal-test` writes a payment event. Left
   alone, switching staging to `stripe_test` would latch staging permanently (reason `payments_mode:stripe_test`)
   and switch its fake-card tests off for good. 0023 treats `stripe_test` as test, and in return Stripe test mode
   obeys the latch: `azal_stripe_test_allowed()` refuses on a latched database, on one tagged
   `azal.environment = 'production'`, and once a real provider has written a payment event. `azal_payments_mode()`
   now reports what the guest will actually get, so a refused mode shows "Payments are off". A live provider or
   `payments_mode = 'live'` still latches.

No data is deleted and no existing column changes. Safe to re-run (CI applies it twice).

## Why it matters now (found while building this)

Today's `place_order` (v4) takes the same arguments but **silently ignores** an `options` list: a Half chicken
(+$8.40) would be charged as a Quarter. CI pins that (`tests/sql/options-ignored-pre0023.sql` prints 1555 on
the chain without 0023). The storefront also guards it: a cart with choices is never paid if the server's
subtotal differs from what the guest was shown.

## Order of application (staging)

0. `supabase/migrations/0022_test_payments_guard.sql` (PR #127), if staging does not have it yet
1. `supabase/migrations/0023_options_and_stripe_test.sql`
2. `supabase/seed/azal-menu-options.sql` — the owner's option data from MENU-DATA.md, keyed by dish slug.
   Run it **after** the menu seed (real or provisional). Rows for a dish the menu does not carry are skipped.
3. Payments stay where they are (`off` or `test`) until step 5.

## Stripe test mode (only with the owner's own Stripe account, test keys only)

4. In the Stripe Dashboard **in Test mode**:
   - Developers → API keys: copy the **test** secret key (`sk_test_…`).
   - Developers → Webhooks → Add endpoint: `https://<project-ref>.supabase.co/functions/v1/stripe-webhook`,
     events `checkout.session.completed` and `checkout.session.async_payment_succeeded`. Copy its signing
     secret (`whsec_…`).
   - Put both in **Supabase Edge Function secrets** (never in the repository, never in chat):
     `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, and `AZAL_SITE_ORIGINS` (the site's origin, for example
     `https://aalshalfi.github.io`, comma-separated if more than one).
   - Deploy: `supabase functions deploy stripe-checkout` and `supabase functions deploy stripe-webhook`
     (`supabase/config.toml` sets `verify_jwt = false` for both: the webhook's guard is the Stripe signature; the checkout's
     guard is the allowed Origin plus `azal_stripe_begin` running as the caller, since guests carry the non-JWT publishable key).
   The function refuses any key that is not `sk_test_`/`rk_test_`, any live session and any live event.
5. Check staging is not latched: `select locked, reason from public.azal_payments_lock;` returns `false`.
   Never switch production to Stripe test mode. Then switch staging:
   `update public.app_settings set value = 'stripe_test', updated_at = now() where key = 'payments_mode';`
   Back to fake cards: `'test'`. Off: `'off'`. None of these latch staging; the latch stays `false`.

## Check after apply (J1 with options)

Menu → Chicken Mandi → Choose options → Half, Fried Onions, 2 × Extra Sahawiq → the button shows the price →
cart shows the choices → checkout as a guest → "Continue to secure payment" → Stripe's page → card
`4242 4242 4242 4242`, any future date, any CVC → back on the menu: "Paid … Pickup code …" and a receipt with the
choices → staff screen shows the choices under the dish → accept → ready → hand over → the points claim exists.
In Stripe (test mode) the payment shows the same total.

## Known limits (stated, not hidden)

- **Refunds are not wired to Stripe yet.** In `stripe_test` mode the kitchen's Cancel on a PAID order answers
  `refund_requires_provider` (0006, unchanged), and Reject-with-reason (0012) cancels the order but leaves it
  paid, as it always has. Either way the refund is made in the Stripe test Dashboard for now. Wiring a
  Stripe refund to Cancel/Reject is the next step. A payment that arrives for an order cancelled meanwhile is recorded as `payment_needs_refund` in
  the order's timeline and never marks it paid.
- A guest who pays after the order's 15-minute hold has lapsed is still marked paid (the money moved); the
  timeline records `late: true`.
- Shared tray links carry dishes, not their choices: a shared configured dish opens as its menu version.
- The member order-history page lists dishes without their choices (the receipt and kitchen show them).

## Rollback

Set `payments_mode` back to `test` or `off` **first** (with 0023's latch functions gone, `stripe_test` would latch
the database), then re-apply `place_order` and `azal_receipt` from 0021 and the four latch functions from 0022. The new
columns and `payment_sessions` can stay; nothing reads them without 0023's functions.
