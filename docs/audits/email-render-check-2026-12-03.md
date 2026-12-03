# Email render check — 2026-12-03

**Report only. Nothing was fixed. No email was sent, no provider or database was contacted.** Base: `origin/main` @ `458515e`.

## Headline

Against the adopted two-email contract (MUSE-REQUESTS.md #43) and the four named specifics, **main does not match yet**:

| Check | Result |
|---|---|
| Order code in the SUBJECT | **PASS** for every order email (all 6 order types, both staff and guest). Reservation emails use the booking code only, as designed (`RESERVATION_CONFIRMED` and `RESERVATION_REMINDER` subjects carry no code). |
| Tax line labelled "HST (13%)" | **FAIL.** Every template prints `HST` with no rate (`email-templates.mjs` `summary()` and `textSummary()`). The legacy `order-email.js` prints `Tax` / `Taxes`. |
| Payment line shows card brand + last 4 | **FAIL / cannot render.** No payment line exists in any template, and the payload has no card field. No `card_brand`/`last4` exists anywhere in the repo (templates, `azal_email_order_payload`, migrations). The data would have to be added to the payload first. |
| $0.00 option lines itemised, not dropped | **PARTIAL.** Every option is carried by name (all rows of `order_item_options`, including $0.00 ones, are stored by `0023` and aggregated by the payload) and shown under its dish. A $0.00 option is not dropped. But options show **names only, with no per-option price**, so a priced option and a $0.00 option look the same, and no "$0.00" is shown. If "itemised" means a priced line, this fails. |
| Two-email happy path (#43) | **FAIL.** The code still sends a third email, `ORDER_ACCEPTED`, on `placed → accepted/preparing` (`0033` trigger, `0035`). #43 removes it. The confirmation email itself promises it: "The kitchen usually accepts within a few minutes. We'll email you when they do." |

## Method

- Tool: Node `v26.13.0`; the repo's own `renderEmail()` from `supabase/functions/_shared/email-templates.mjs` and the legacy `order-email.js`. The script is in the appendix.
- Data: obviously fake (`Test Guest`, `Test Fattoush`, code `123456`, site `https://example.invalid/azal/`, fake tracking token). Prices are illustrative. Payloads were written to match what `azal_email_order_payload` (`0035`) and `azal_enqueue_removal` (`0029`) produce.
- The order payload field list was read from the SQL, not invented. Fields the SQL does not produce were not supplied.
- Full HTML and text of every sample: `docs/audits/email-render-samples-2026-12-03/` (`*.html`, `*.txt`).
- Times are Toronto time (January, EST). Fake times: placed 12:00, pickup 12:25, ready-by 12:30.

## Templates found

Everything is in `email-templates.mjs` (English only, `EMAIL_TYPES`), plus one legacy file.

| # | Type | Audience | Sent today? |
|---|---|---|---|
| 1 | `ORDER_CONFIRMED` | guest | yes (on `paid`) |
| 2 | `ORDER_ACCEPTED` | guest | yes (on accepted/preparing). #43 says remove. |
| 3 | `ORDER_READY` | guest | yes |
| 4 | `REMOVAL_PROPOSED` | guest | yes (0029, partial unavailability) |
| 5 | `ORDER_CANCELLED` | guest | yes, but held until the refund is posted |
| 6 | `NEW_ORDER` | restaurant | yes |
| 7–10 | `RESERVATION_CONFIRMED / REMINDER / CANCELLED / NOTICE` | guest, guest, guest, staff | yes (0037) |
| — | `order-email.js` `renderNewOrderEmail` (EN/FR) | staff | **No.** Not imported by the Edge Function or any page; only by `tests/order-email.test.mjs`. Rendered for completeness. |

No other templates exist in the repo: `supabase/config.toml` has no `[auth.email.template]`, and `admin-team-access` creates users with `email_confirm: true` and sends no mail itself. Supabase Auth mail (sign-up confirmation, password reset, invites) therefore uses the dashboard templates: **[NOT IN REPO]**, not checked.

## Per template

### 1. `ORDER_CONFIRMED` (guest) — subject `AZAL order 123456: we’ve got it`

Contract line: order code, concise item/option summary, pickup method, current promised time, amount paid, secure tracking link.

- **Renders:** code in subject, eyebrow, big pickup-code box; "Thank you. Your order is in."; "Ready at about 12:25 PM" (or "Pickup" for scheduled, with the day when it is not the order day); items with options; HST; tip; "Total paid"; "Track your order" button.
- **Wrong or missing:**
  - Tax label is `HST`, not `HST (13%)`.
  - No payment line (card brand + last 4).
  - Options have no price shown.
  - Copy promises an accepted email that #43 removes.
  - No subtotal line (items, HST, tip, total only).
  - "Pickup method" is only implied (a "Pickup"/"Ready at" row, branch name and "Show it at the counter"); there is no explicit sentence.
  - The shown time is `pickup_at` (the checkout estimate/slot), not the kitchen's promise.

```
Subject: AZAL order 123456: we’ve got it

AZAL · Order 123456
Thank you. Your order is in.
Ready at about: 12:25 PM
Pickup code: 123456
Track your order: https://example.invalid/azal/order.html?o=00000000-0000-0000-0000-000000000000&t=faketoken
2x Test Fattoush (Extra sumac, No tomato)  $24.00
1x Test Fries (Regular size)  $5.00
1x Test Tea  $3.00
HST: $4.16
Tip: $2.00
Total paid: $38.16

— AZAL
```

### 2. `ORDER_ACCEPTED` (guest) — subject `AZAL order 123456: ready by 12:30 PM`

- **Renders:** the promised time, the pickup code, a tracking button. Scheduled orders show their own slot (`pickup Wednesday, January 16, 1:00 PM`).
- **Wrong against #43:** this email should not exist. It is queued by the `0033` trigger for `placed → accepted/preparing`. It also has no receipt, so none of the four specifics apply.

```
Subject: AZAL order 123456: ready by 12:30 PM

AZAL · Order 123456
The kitchen is preparing your order.
Ready by: 12:30 PM
Pickup code: 123456
Track your order: https://example.invalid/azal/order.html?o=00000000-0000-0000-0000-000000000000&t=faketoken

— AZAL
```

### 3. `ORDER_READY` (guest) — subject `AZAL order 123456 is ready`

- **Renders:** code in a green box, "Show this code at the counter", the line `4 ITEMS · $38.16 PAID`, link. No receipt, no marketing, as #43 asks.
- **Notes:** "4 ITEMS" counts quantities (2+1+1). No payment line, no HST (correct for a non-receipt email). Pickup instructions are one sentence: "Come to the counter and show this code."

```
Subject: AZAL order 123456 is ready

AZAL · Order 123456
Ready for pickup.
Show this code at the counter: 123456
4 ITEMS · $38.16 PAID
Your order: https://example.invalid/azal/order.html?o=00000000-0000-0000-0000-000000000000&t=faketoken

— AZAL
```

### 4. `REMOVAL_PROPOSED` (guest) — subject `AZAL order 123456: please choose by 12:12 PM`

- **Renders:** affected item struck through, refund if continuing, new total, deadline, secure link, "no answer → cancel and refund in full".
- **Matches #43** (action-oriented, affected items, choices, one send per decision request).
- **Missing/odd:** the payload (0029) has no `branch_name`, so the eyebrow falls back to the default "Ottawa". The refund wording ("we refund") is a promise of a future refund, not a claim that it has happened, so it is honest. The reader sees no explicit second choice button; both choices are on the order page.

```
Subject: AZAL order 123456: please choose by 12:12 PM

AZAL · Order 123456
One item isn’t available.
- 1x Test Fries
If you continue, we refund $5.65. New total $32.51.
Choose by 12:12 PM: https://example.invalid/azal/order.html?o=00000000-0000-0000-0000-000000000000&t=faketoken
No answer by 12:12 PM? We cancel the whole order and refund it in full.

— AZAL
```

### 5. `ORDER_CANCELLED` (guest) — subjects `… was cancelled and refunded` / `… was cancelled`

- **Renders:** reason (or a default apology), a green refund box "Refunded to your card $38.16 … 5–10 business days", link.
- **Against #43:**
  - The trigger **holds** the cancellation email (`status = 'held'`, `awaiting_refund`) until `payment_status = 'refunded'` and the claim function never sends held rows. So a guest whose refund is slow or failed gets **no email at all**. #43 wants the cancellation sent with the refund shown honestly as initiated or pending.
  - The wording is "Refunded to your card" only after the refund is recorded, so it never over-claims. This part matches #43.
  - A cancelled order with no recorded refund amount renders no refund sentence at all (sample 2), so the guest is not told about the refund.
  - There is no separate refund-confirmation email and no merged-message logic beyond the single held row.
  - Rejection before acceptance uses this same template; `reason` carries `rejection_reason`. Its subject then says "cancelled", not "rejected".
  - Cancel/refund emails carry no HST or payment line.

```
Subject: AZAL order 123456 was cancelled and refunded

AZAL · Order 123456
Your order was cancelled.
Kitchen could not make it
Refunded to your card: $38.16. Your bank usually shows it within 5–10 business days.
Your order: https://example.invalid/azal/order.html?o=00000000-0000-0000-0000-000000000000&t=faketoken

— AZAL
```

```
Subject: AZAL order 123456 was cancelled

AZAL · Order 123456
Your order was cancelled.
Your order: https://example.invalid/azal/order.html?o=00000000-0000-0000-0000-000000000000&t=faketoken

— AZAL
```

### 6. `NEW_ORDER` (restaurant) — subject `New order 123456 · ASAP`

- **Renders:** code banner, ASAP/SCHEDULED badge, time, customer name and phone, note, items with options, HST, tip, total, "Open the kitchen screen".
- **Check results:** code in subject: yes. `HST (13%)`: no. Payment line: none. Options: names only. It is a staff alert and outside the guest two-email contract.
- **Note:** it carries the guest's phone number. Not assessed against the adopted design.

```
Subject: New order 123456 · ASAP

NEW ORDER 123456 · ASAP
Ready at about: 12:25 PM
Customer: Test Guest · 555-0100
Note: No onions please
2x Test Fattoush (Extra sumac, No tomato)  $24.00
1x Test Fries (Regular size)  $5.00
1x Test Tea  $3.00
HST: $4.16
Tip: $2.00
Total paid: $38.16
Kitchen screen: https://example.invalid/azal/staff.html

— AZAL
```

### 7–10. Reservation emails

- **Render correctly:** date, time, guests, booking code, manage/cancel link. `RESERVATION_NOTICE` is the staff copy.
- Contract: #43 says reservation emails are untouched; none of the order specifics apply (no tax, no payment line).
- Observation: `RESERVATION_CONFIRMED` and `RESERVATION_REMINDER` subjects do not contain the booking code.
- The reminder headline depends on a `now` field; the `0037` payload builder supplies it (`'now', now()`).

```
Subject: AZAL table for 4 · Thursday, January 17, 7:30 PM

AZAL · Your table is booked.
Date: Thursday, January 17
Time: 7:30 PM
Guests: 4
Booking code: AB12CD
Manage your booking: https://example.invalid/azal/reserve.html#reserveCancel

— AZAL
```

### Legacy `order-email.js` (not wired) — EN `New AZAL order #123456`, FR `Nouvelle commande AZAL #123456`

- Renders a bilingual staff NEW_ORDER with subtotal, unit price column, `Tax`/`Taxes`, total, and `Placed/Pickup` in `p.m.` style.
- `HST (13%)`: no. Payment line: none. Options: not shown at all (items have no options column).
- Not used by the sender; listed so nobody mistakes it for the live template.

```
Subject: New AZAL order #123456

AZAL — NEW ORDER #123456
A newly paid order is waiting for the kitchen.
Branch: Ottawa
Placed: Jan 15, 2030, 12:00 p.m.
Pickup: Jan 15, 2030, 12:25 p.m.

Item | Qty | Unit price | Line total
Test Fattoush | 2 | $12.00 | $24.00
Test Fries | 1 | $5.00 | $5.00
Test Tea | 1 | $3.00 | $3.00

Subtotal: $32.00
Tax: $4.16
Total paid: $38.16

Kitchen note: No onions please

Open kitchen queue: https://example.invalid/azal/staff.html
AZAL · info@azalrestaurant.com. Automated notification; the authenticated kitchen queue is the source of truth.
```

## Event matrix: sent today vs #43

| Event | #43 says | Code does |
|---|---|---|
| Paid | send confirmation | `ORDER_CONFIRMED` ✔ |
| Accepted/preparing | no email | `ORDER_ACCEPTED` sent ✘ |
| Ready | send ready | `ORDER_READY` ✔ |
| Handover / state changes | no email | none found ✔ |
| Pickup-time change | no email | none; `0035` only rewrites an unsent accepted payload ✔ |
| Cancelled | send, refund honestly initiated/pending | held until refund posted; silent meanwhile ✘ |
| Refund confirmed | confirmation, merged with cancellation if together | no separate template; only the released cancellation ✘ for a partial (removal) refund |
| Partial unavailability | one decision email | `REMOVAL_PROPOSED` ✔ |
| Rejected before accept | clear notice + honest refund status | `ORDER_CANCELLED`, same hold as above (partial) |

## NOT verified

- Rendering in real mail clients (Gmail, Outlook, Apple Mail), dark mode, images (the logo URL points at the site's `assets/email/` on the live host), or deliverability.
- The live payload from a real database: I built payloads from the SQL, not from a running Postgres. Field names, null handling and real rows may differ.
- What `ORDER_CONFIRMED` shows for a real option price or a real `line_total_cents`; the fake numbers are not computed by the database.
- Resend delivery, idempotency, bounces, and the allow-list.
- Supabase Auth email templates (dashboard): [NOT IN REPO].
- French or Arabic customer emails: the guest templates are English only by design; `LNG-3` language decisions were not re-checked.

## Appendix — render script (scratch, not committed under `tests/`)

```js
import fs from "node:fs";
import { createRequire } from "node:module";
const R = "<repo>/";
const { renderEmail, EMAIL_TYPES } = await import(R + "supabase/functions/_shared/email-templates.mjs");
const legacy = createRequire(import.meta.url)(R + "order-email.js");
const out = R + "docs/audits/email-render-samples-2026-12-03/";
fs.mkdirSync(out, { recursive: true });
const site = "https://example.invalid/azal/";
const order = {
  order_code: "123456", branch_name: "Ottawa", customer_name: "Test Guest", customer_phone: "555-0100", customer_note: "No onions please",
  asap: true, placed_at: "2030-01-15T17:00:00Z", pickup_at: "2030-01-15T17:25:00Z", ready_by: "2030-01-15T17:30:00Z", scheduled: false,
  items: [
    { name: "Test Fattoush", quantity: 2, options: ["Extra sumac", "No tomato"], line_total_cents: 2400 },
    { name: "Test Fries", quantity: 1, options: ["Regular size"], line_total_cents: 500 },
    { name: "Test Tea", quantity: 1, options: [], line_total_cents: 300 } ],
  subtotal_cents: 3200, discount_cents: 0, tax_cents: 416, tip_cents: 200, total_cents: 3816, refund_cents: 0, reason: "",
  track_path: "order.html?o=00000000-0000-0000-0000-000000000000&t=faketoken" };
const sched = { ...order, asap: false, scheduled: true, pickup_at: "2030-01-16T18:00:00Z", ready_by: "2030-01-16T18:00:00Z" };
const removal = { order_code: "123456", name: "Test Guest", items: [{ name: "Test Fries", quantity: 1, missing: true }], refund_cents: 565, new_total_cents: 3251,
  deadline: "2030-01-15T17:12:00Z", order_path: order.track_path };
const cancelled = { ...order, reason: "Kitchen could not make it", refund_cents: 3816 };
const resv = { code: "ab12cd", guest_name: "Test Guest", guest_phone: "555-0100", party_size: 4, starts_at: "2030-01-18T00:30:00Z", now: "2030-01-17T20:00:00Z", branch_name: "Ottawa" };
const cases = [
  ["ORDER_CONFIRMED-asap", "ORDER_CONFIRMED", order], ["ORDER_CONFIRMED-scheduled", "ORDER_CONFIRMED", sched],
  ["ORDER_ACCEPTED-asap", "ORDER_ACCEPTED", order], ["ORDER_ACCEPTED-scheduled", "ORDER_ACCEPTED", sched],
  ["ORDER_READY", "ORDER_READY", order], ["REMOVAL_PROPOSED", "REMOVAL_PROPOSED", removal],
  ["ORDER_CANCELLED-refunded", "ORDER_CANCELLED", cancelled], ["ORDER_CANCELLED-no-refund", "ORDER_CANCELLED", { ...cancelled, refund_cents: 0, reason: "" }],
  ["NEW_ORDER", "NEW_ORDER", order],
  ["RESERVATION_CONFIRMED", "RESERVATION_CONFIRMED", resv], ["RESERVATION_REMINDER", "RESERVATION_REMINDER", resv],
  ["RESERVATION_CANCELLED", "RESERVATION_CANCELLED", resv], ["RESERVATION_NOTICE", "RESERVATION_NOTICE", resv] ];
const summary = [];
for (const [name, type, data] of cases) {
  const m = renderEmail(type, data, { siteUrl: site });
  fs.writeFileSync(out + name + ".html", m.html); fs.writeFileSync(out + name + ".txt", `Subject: ${m.subject}\n\n${m.text}`);
  summary.push({ name, subject: m.subject, text: m.text, hasHSTpct: /HST \(13%\)/.test(m.html + m.text), hasCard: /(visa|mastercard|amex|card ending|\u2022\u2022\u2022\u2022|last ?4)/i.test(m.html + m.text), codeInSubject: m.subject.includes("123456") || m.subject.includes("AB12CD"), bytes: m.html.length });
}
for (const loc of ["en", "fr"]) {
  const m = legacy.renderNewOrderEmail({ ...order, order_number: "123456", order_id: "x",
    items: order.items.map((i) => ({ ...i, unit_price_cents: Math.round(i.line_total_cents / i.quantity) })), pickup_at: order.pickup_at }, { siteUrl: site, locale: loc });
  fs.writeFileSync(out + `LEGACY-NEW_ORDER-${loc}.html`, m.html); fs.writeFileSync(out + `LEGACY-NEW_ORDER-${loc}.txt`, `Subject: ${m.subject}\n\n${m.text}`);
  summary.push({ name: "LEGACY-" + loc, subject: m.subject, text: m.text, hasHSTpct: /HST \(13%\)/.test(m.html + m.text), hasCard: false, codeInSubject: m.subject.includes("123456") });
}
fs.writeFileSync("/tmp/emr/summary.json", JSON.stringify(summary, null, 1));
for (const s of summary) console.log(s.name, "|", s.subject, "| HST13:", s.hasHSTpct, "card:", s.hasCard, "code:", s.codeInSubject);
console.log(EMAIL_TYPES.join(","));
```
