# Apply 0022 — dish options priced on the server, and Stripe Checkout in TEST MODE

**Operator:** the owner (or the project operator he names), on staging first. Nothing here is applied
from a branch, and nothing here touches live payments. Requires 0021 (place_order v4, the tip, `azal_receipt`).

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

No data is deleted and no existing column changes. Safe to re-run (CI applies it twice).

## Why it matters now (found while building this)

Today's `place_order` (v4) takes the same arguments but **silently ignores** an `options` list: a Half chicken
(+$8.40) would be charged as a Quarter. CI pins that (`tests/sql/options-ignored-pre0022.sql` prints 1555 on
the chain without 0022). The storefront also guards it: a cart with choices is never paid if the server's
subtotal differs from what the guest was shown.

## Order of application (staging)

1. `supabase/migrations/0022_options_and_stripe_test.sql`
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
     (`supabase/config.toml` sets `verify_jwt = false` for the webhook only; its guard is the Stripe signature).
   The function refuses any key that is not `sk_test_`/`rk_test_`, any live session and any live event.
5. Switch staging to Stripe test mode:
   `update public.app_settings set value = 'stripe_test', updated_at = now() where key = 'payments_mode';`
   Back to fake cards: `'test'`. Off: `'off'`.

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

Re-apply `place_order` and `azal_receipt` from 0021, and set `payments_mode` back to `test` or `off`. The new
columns and `payment_sessions` can stay; nothing reads them without 0022's functions.
