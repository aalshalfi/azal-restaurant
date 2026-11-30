# Brief: email and notifications — complete spec (owner, 2026-11-30)

**Owner's instruction (2026-11-30 18:32–18:38 Toronto):** after the work currently in hand,
the email and the notifications are the next build, and they must be completed in full
(«لازم يتمها كامل»). This brief is the complete idea, A to Z, in front of the builder before
he starts, so nothing is built twice. Queue rule unchanged: finish what is in hand first.

## The problem today

Every email the system generates sits in `order_outbox` in state `blocked`
('sender_disabled'). No customer has ever received an order email. The sender was never
built. Under the owner's one-connected-system principle, an event that does not reach its
recipient is a failure.

## What is already ready (owner's side, complete)

- Resend account created under the owner's GitHub (free tier, 3,000 emails/month).
- Domain **azalrestaurant.com** verified on Resend (DKIM + SPF records at GoDaddy,
  verified 2026-11-30 17:11 Toronto). Sending region us-east-1.
- `RESEND_API_KEY` placed by the owner in the PRODUCTION project's Edge Function
  secrets (verified present by name, 2026-11-30 17:21 Toronto). The key never passes
  through chat or any file.

## Sending identities

- Customer order mail: **From "AZAL" <order@azalrestaurant.com>** (the branch Orders
  identity the owner adopted for orders, 2026-11-30).
- Restaurant alerts: **To info@azalrestaurant.com** (the Admin address).
- Account mail (verification, recovery): the same Resend identity, via Supabase Auth
  custom SMTP. Note for the builder: Auth's SMTP password field needs the API key
  pasted in the dashboard — that paste is an owner step; file it as a request when the
  build is ready for it, do not work around it.

## Every event type — all of them, not a subset

The sender drains the whole `order_outbox`; any event type found there is in scope.
Known types and the owner's requirements:

1. **Order confirmation (customer)** — on placement, after payment: order code, items,
   totals, pickup time, and the tracking link (`order.html?o=…&t=…`, 0031).
2. **Kitchen-accepted notice (customer)** — when the kitchen accepts: the promised
   ready-by time and the tracking link.
3. **New-order alert (restaurant)** — to info@azalrestaurant.com on placement: order
   code, items, total, ASAP/scheduled, pickup time.
4. **Removal-decision email (customer)** — the 0029 REMOVAL_PROPOSED event: what is
   unavailable, the refund if they continue, the new total, the decision link (the
   tracking view holding the choice), and the 10-minute answer deadline stated
   plainly. For a guest this email is the only door — its delivery is critical.
5. **Account emails** — verification after registration and password recovery, sent
   from the Azal identity (route above), with the site's own wording, not Supabase
   defaults.

Language: English (the site is English-only by the owner's decision). Every email
carries the restaurant name AZAL and the order code where an order is involved.

## Mechanics required

- Reads `RESEND_API_KEY` from the Edge Function secrets; no key in code or repo.
- Drains `blocked`/queued outbox rows to sent; a failed send stays visible with its
  error and is retried without ever sending twice (idempotent per event).
- Failures surface in Management (an operator can see an email did not go out).
- No marketing mail, no lists — transactional only.

## Acceptance (live-tested one by one, as a real customer)

Each flow is proven separately by placing real test orders/accounts on the published
site and seeing the email arrive:

1. Place an order → confirmation arrives at the customer's address.
2. Kitchen accepts → the accepted notice arrives with the promised time.
3. The same order → the restaurant alert arrives at info@azalrestaurant.com.
4. Kitchen proposes a removal on a guest order → the decision email arrives; its link
   opens the tracking view with the choice inside.
5. Register a new account → the verification email arrives from the Azal identity.
6. Request password recovery → the recovery email arrives.

## Gates

- Building and staging tests: free, per the standing staging rule.
- Deploying the sender function to PRODUCTION is a production deploy: the owner's
  word, filed as a numbered request when the build is ready — the same gate as
  migrations.
