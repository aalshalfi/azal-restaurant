# AZAL — what the owner must supply, and in what order

Written by Claude, 2026-11-29. This is the only list of things the site cannot finish without the
owner. Everything else is being built without asking him. Each item says what it unblocks and what
breaks if it is skipped.

**State as of 2026-11-29 17:30 Toronto.** The owner has applied 0019, 0018, 0020 and the
provisional menu seed to the hosted project, in that order, and reported every verification query
below as passing. One migration is now waiting: **0021** (section A4). Claude does not apply
migrations and does not hold service-role credentials.

---

## A. Database: the migrations, in order

A1, A2 and A3 are **done** (owner, 2026-11-29 14:07). A4 is the one outstanding.

The hosted project is `nrnkhnmlgkjytyryinlj`. Order matters.

### A1. `0019_order_code.sql` — ✅ applied

Adds `orders.order_code`: a persisted, unique, six-digit pickup code, plus a backfill, a
`between 100000 and 999999` check, a UNIQUE constraint and an immutability trigger.

**Why it is first:** the branches waiting to land read `order_code` in their PostgREST projections.
Until the column exists, a projection that names it returns HTTP 400, so the management order detail
and the kitchen ticket fail on the live site. Landing that code before this migration would take a
working site backwards.

Verify after applying:

```sql
select count(*) as orders, count(order_code) as coded,
       min(order_code) as lowest, max(order_code) as highest,
       count(*) - count(distinct order_code) as duplicates
  from public.orders;
```

Expect `coded = orders`, `duplicates = 0`, and both bounds inside 100000–999999.

### A2. `0018_claim_links_orders.sql` — ✅ applied

Adds `orders.guest_claimed_at`, rewrites `order_owner_present` as the five ownership states, adds a
claim-stamp immutability trigger, and lets a signed-in member claim their own paid guest orders once.

It is numbered before 0019 but must be applied **after** it, because 0019 is already going in first.
That is safe and rehearsed: 0018 touches neither `order_owner_present`'s dependencies in 0019 nor
`claim_guest_points`. See `docs/apply-0018.md`.

**What it fixes:** without the fifth ownership state, erasing a customer who had claimed guest orders
aborts with `23514` and rolls the whole erasure back — her phone number stays on the order. That is a
privacy defect, not a nicety.

Verify after applying:

```sql
select pg_get_constraintdef(oid) from pg_constraint where conname = 'order_owner_present';
select count(*) from pg_trigger where tgname = 'orders_keep_guest_claimed_at';
```

Expect five `or` branches, and one trigger.

### A3. `0020_menu_trilingual.sql` + `supabase/seed/azal-menu-provisional.sql` — ✅ applied

The menu schema already has everything else the site needs: per-branch `price_cents`, `available`
(the Sold Out switch), `sort_order`, `image_url`, categories and option groups, and public read
policies for anonymous visitors. The only gap is that `menu_items` holds `name_en` and `name_fr` but
no Arabic, while the site is EN/FR/AR. Claude will ship this migration with the menu change.

### A4. `0021_tip_and_hst.sql` — **outstanding; the tip and the receipt wait on it**

Adds `orders.tip_cents` / `orders.tip_bps` and `place_order` v4 (the tip computed on the server, on
the subtotal, added after the tax, never taxed), the two CHECKs that pin that in the table, the
receipt fields on `branches` (`hst_number`, `address_line`, `postal_code`, `public_phone`,
`name_ar`), `order_items.item_name_ar_snapshot`, `azal_receipt()` and `azal_set_branch_receipt_info()`.
It also fixes a real defect found on the way: the HST was computed in 32-bit arithmetic, so an order
around $7,150 or more raised `integer out of range` and could not be placed at all.

Until it is applied the page simply offers no tip and shows no receipt — it degrades silently, so
applying it is not urgent, but nothing of T-30 is live until it is.

Apply:

```sql
-- supabase/migrations/0021_tip_and_hst.sql
```

Verify after applying:

```sql
select count(*) from pg_constraint where conname in ('order_total_consistent','order_tax_excludes_tip');
select public.azal_tip_rates();
select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
 where n.nspname = 'public' and p.proname = 'place_order';
```

Expect `2`, `{0,1000,1500,1800,2000}`, and exactly **1** `place_order` (0021 drops the old
nine-argument signature on purpose: two overloads would make every PostgREST call ambiguous).

### A5. The HST registration number — **one statement, after A4**

A receipt for a taxable supply in Canada must carry the supplier's GST/HST registration number.
`branches.hst_number` starts empty and only accepts the canonical form `123456789RT0001`, so nothing
invented can ever be printed. While it is empty the receipt says the number is pending.

Run this once, signed in as the owner Admin account (`info@azalrestaurant.com`), filling in the real
values. Everything but the number may be left out and added later:

```sql
select public.azal_set_branch_receipt_info(
  'ottawa',
  '123456789RT0001',          -- the real HST number; spaces and lower case are accepted and cleaned
  '<street address>',
  '<postal code>',
  '<public phone>',
  '<Arabic name of the restaurant>');
```

It refuses anything that is not a registration number, and writes the change to `admin_audit_log`.

Verify:

```sql
select slug, hst_number, address_line, postal_code, public_phone, name_ar from public.branches;
```

---

## B. Real-world facts — the site cannot stop calling itself illustrative without these

Until these arrive the site keeps its "illustrative" notices, because printing invented facts for a
real restaurant would be wrong.

| Needed | Used for |
|---|---|
| Street address | Home, Visit card, footer, receipts, Google listing |
| Opening hours per weekday | Pickup time slots, reservation slots, "open now" |
| Phone number | Header, receipts, reservation confirmations |
| **HST / GST registration number** | **Legally required on every receipt in Ontario** |
| Final dish list, Arabic names, final prices | The menu rows themselves |
| Real food photography | Every photo today is stock and labelled "not AZAL's own" |
| Legal operating name and business address | Refund and privacy policies, payment account |

**The tax number is the one that is not optional.** A receipt that charges 13% HST in Ontario must
show the registration number of the business collecting it.

---

## C. Payment — keys and one decision

Claude will build the integration and ship it **switched off**. To turn it on:

1. **Stripe — settled** (owner, 2026-11-29). Nothing further is needed on this point.
2. **Keys.** Give the *publishable* key for the site and put the *secret* key and the
   *webhook signing secret* in Supabase Edge Function secrets. **Never paste a secret key into the
   repository or into chat.** Claude will not store one.
3. **Account facts** the provider requires: legal business name, business address, bank account for
   payouts. These go to the provider directly, not to Claude.
4. **Go-live authorisation**, in writing, once a test-mode order has been placed and refunded
   end to end.

Until step 4, ordering stays in test mode and the site says so plainly.

---

## D. Reservations — apply and authorise

`0005_reservations.sql` is written but **not applied**, and `reservation-config.js` ships
`bookingEnabled: false`, `goLiveAuthorized: false`.

Needed from the owner: apply 0005, confirm real opening hours and real table capacity (the current
50 seats / 10 per party / 11:00–21:00 are Muse's placeholders), and authorise go-live. A confirmation
email also needs a sending domain and an SMTP or provider credential — that is an owner account.

---

## E. What Claude is doing meanwhile, without waiting

- Landing the finished kitchen and order-identity work the moment A1 is applied.
- Rebuilding the storefront menu to read from the database as the single source, and retiring the
  synthetic `a2a10000-…` id mapping that currently pretends sample rows are the menu.
- Building the payment integration behind a switch.
- Building the reservation flow behind the existing switch.
- Building the management write surfaces: menu and prices, Sold Out, reservations, and member points
  with an audit trail.

---

## F. The one thing to be careful about

Pushing **any** commit to `main` triggers the GitHub Pages deployment, including a documentation-only
commit. There is no separate "deploy" step to forget or to hold back. So the rule is simple: nothing
reaches `main` unless it is meant to be live.
