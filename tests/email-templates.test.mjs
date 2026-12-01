// AZAL email templates (0033 sender): every email renders, escapes what it is given, and keeps the facts right.
import { test } from "node:test";
import assert from "node:assert/strict";
import { renderEmail, EMAIL_TYPES, money, timeOf } from "../supabase/functions/_shared/email-templates.mjs";

const T = (h, m) => new Date(Date.UTC(2026, 11, 4, h + 5, m)).toISOString(); // Toronto is UTC-5 in December
const order = {
  order_code: 762593, branch_name: "Ottawa", asap: true, placed_at: T(15, 52), pickup_at: T(16, 10), ready_by: T(16, 5),
  items: [{ name: "Lamb Mandi", quantity: 1, options: ["Extra rice"], line_total_cents: 2499 }, { name: "Adeni Chai", quantity: 2, line_total_cents: 798 }],
  subtotal_cents: 3297, tax_cents: 429, tip_cents: 300, total_cents: 4026, track_path: "order.html?o=abc&t=" + "f".repeat(64),
};
const booking = { code: "K7M2Q9XP", branch_name: "Ottawa", guest_name: "Sara", party_size: 4, starts_at: T(19, 30) };
const SITE = "https://example.invalid/azal/";

test("every type renders subject, html and text with AZAL in it", () => {
  for (const t of EMAIL_TYPES) {
    const data = t.startsWith("RESERVATION") ? booking : { ...order, refund_cents: 4026, new_total_cents: 3000, deadline: T(16, 2) };
    const m = renderEmail(t, data, { siteUrl: SITE });
    assert.ok(m.subject.length > 5 && m.subject.length <= 160, t);
    assert.match(m.html, /^<!doctype html>/, t);
    assert.match(m.html, /alt="AZAL"/, t);
    assert.ok(m.text.includes("AZAL"), t);
  }
});

test("order emails carry the six-digit code in subject and body", () => {
  for (const t of ["ORDER_CONFIRMED", "ORDER_ACCEPTED", "ORDER_READY", "ORDER_CANCELLED", "NEW_ORDER", "REMOVAL_PROPOSED"]) {
    const m = renderEmail(t, { ...order, deadline: T(16, 2) }, { siteUrl: SITE });
    assert.ok(m.subject.includes("762593"), t);
    assert.ok(m.html.includes("762593") && m.text.includes("762593"), t);
  }
});

test("an order without a valid code is refused, not sent with a blank", () => {
  assert.throws(() => renderEmail("ORDER_CONFIRMED", { ...order, order_code: null }), /order_code_required/);
  assert.throws(() => renderEmail("ORDER_CONFIRMED", { ...order, order_code: 12345 }), /order_code_required/);
  assert.throws(() => renderEmail("NOPE", order), /unknown_email_type/);
});

test("names, notes and reasons are escaped (no HTML injection)", () => {
  const evil = '<img src=x onerror=alert(1)>"&';
  const m = renderEmail("NEW_ORDER", { ...order, customer_name: evil, customer_note: evil, items: [{ name: evil, quantity: 1, options: [evil], line_total_cents: 100 }] }, { siteUrl: SITE });
  assert.ok(!m.html.includes("<img src=x"));
  assert.ok(m.html.includes("&lt;img src=x onerror=alert(1)&gt;&quot;&amp;"));
  const c = renderEmail("ORDER_CANCELLED", { ...order, reason: evil, refund_cents: 1 }, { siteUrl: SITE });
  assert.ok(!c.html.includes("<img src=x"));
});

test("links stay on the site: a payload cannot point the button elsewhere", () => {
  const m = renderEmail("ORDER_CONFIRMED", { ...order, track_path: "https://evil.invalid/x" }, { siteUrl: SITE });
  assert.ok(!m.html.includes("evil.invalid"));
  const n = renderEmail("ORDER_CONFIRMED", { ...order, track_path: "//evil.invalid/x" }, { siteUrl: SITE });
  assert.ok(!n.html.includes("evil.invalid"));
  const b = renderEmail("ORDER_CONFIRMED", { ...order, track_path: "/\\evil.invalid/x" }, { siteUrl: SITE });
  assert.ok(!b.html.includes("evil.invalid"));
  const ok = renderEmail("ORDER_CONFIRMED", order, { siteUrl: SITE });
  assert.ok(ok.html.includes(`href="${SITE}order.html?o=abc&amp;t=${"f".repeat(64)}"`));
});

test("money and Toronto times are right; prices are isolated from the text direction", () => {
  assert.equal(money(4026), "$40.26");
  assert.equal(timeOf(T(16, 5)), "4:05 PM");
  const m = renderEmail("ORDER_CONFIRMED", order, { siteUrl: SITE });
  assert.ok(m.html.includes("<bdi>$40.26</bdi>"));
  assert.ok(m.html.includes("<bdi>4:10 PM</bdi>"));
  assert.ok(m.html.includes("Tip for the kitchen"));
  assert.ok(m.text.includes("Total paid: $40.26"));
});

test("a long dish name is not cut off mid-word in a way that hides the price", () => {
  const long = "Slow-roasted lamb haneeth with saffron rice, roasted almonds and house sahawiq on the side";
  const m = renderEmail("ORDER_CONFIRMED", { ...order, items: [{ name: long, quantity: 1, line_total_cents: 3999 }] }, { siteUrl: SITE });
  assert.ok(m.html.includes(long.slice(0, 80)));
  assert.ok(m.html.includes("<bdi>$39.99</bdi>"));
});

test("the removal email states the deadline, the refund and the new total", () => {
  const m = renderEmail("REMOVAL_PROPOSED", { ...order, items: [{ name: "Adeni Chai", quantity: 2, line_total_cents: 798 }], refund_cents: 902, new_total_cents: 3124, deadline: T(16, 2), order_path: "order.html?o=abc&t=" + "a".repeat(64) }, { siteUrl: SITE });
  assert.match(m.subject, /choose by 4:02 PM/);
  assert.ok(m.html.includes("<bdi>$9.02</bdi>") && m.html.includes("<bdi>$31.24</bdi>"));
  assert.ok(m.text.includes("We cancel the whole order and refund it in full."));
  assert.ok(m.html.includes("a".repeat(64)));
});

test("a cancellation with no recorded refund never says it was refunded", () => {
  const m = renderEmail("ORDER_CANCELLED", { ...order, refund_cents: 0 }, { siteUrl: SITE });
  assert.ok(!/refund/i.test(m.subject));
  assert.ok(!m.html.includes("Refunded to your card"));
  const r = renderEmail("ORDER_CANCELLED", { ...order, refund_cents: 4026 }, { siteUrl: SITE });
  assert.ok(r.html.includes("Refunded to your card") && r.subject.includes("refunded"));
});

test("the restaurant alert says ASAP or the scheduled time", () => {
  assert.match(renderEmail("NEW_ORDER", order, { siteUrl: SITE }).subject, /ASAP/);
  assert.match(renderEmail("NEW_ORDER", { ...order, asap: false }, { siteUrl: SITE }).subject, /pickup 4:10 PM/);
});

test("a scheduled order for another day names the day", () => {
  const m = renderEmail("ORDER_CONFIRMED", { ...order, asap: false, pickup_at: T(40, 0) }, { siteUrl: SITE });
  assert.ok(/Saturday, December 5, 4:00 PM/.test(m.html), "day shown");
});

test("accepted email: the kitchen's time; never 'ready by soon'", () => {
  const m = renderEmail("ORDER_ACCEPTED", order, { siteUrl: SITE });
  assert.match(m.subject, /ready by 4:05 PM$/);
  const none = renderEmail("ORDER_ACCEPTED", { ...order, ready_by: null }, { siteUrl: SITE });
  assert.ok(!/soon/.test(none.subject), none.subject);
});

test("accepted email for a scheduled order shows its slot and day", () => {
  const m = renderEmail("ORDER_ACCEPTED", { ...order, scheduled: true, ready_by: T(35, 30) }, { siteUrl: SITE });
  assert.match(m.subject, /pickup Saturday, December 5, 11:30 AM/);
  assert.ok(m.html.includes("Pickup") && m.html.includes("The kitchen accepted your order."));
});

// Owner finding 2026-12-01 (order 315466): the kitchen's removal payload (0029) names lines "name_en" and carries
// no new total; the email showed a bare struck-through "1×" and "New total $0.00".
test("the removal email names each unavailable dish from the kitchen's own payload", () => {
  const p = { order_id: "6f1c0b6e-1111-4222-8333-444455556666", order_code: "315466", name: "Amal", refund_cents: 2824, deadline: T(16, 2),
    items: [{ id: "a", name_en: "Lamb Mandi", name_fr: "Mandi d'agneau", quantity: 1, line_total_cents: 2499 },
            { id: "b", name_en: "Hummus", name_fr: "Houmous", quantity: 2, line_total_cents: 1198 }],
    order_path: "order.html?o=6f1c0b6e-1111-4222-8333-444455556666&t=" + "b".repeat(64) };
  const m = renderEmail("REMOVAL_PROPOSED", p, { siteUrl: SITE });
  assert.ok(m.html.includes("1× Lamb Mandi") && m.html.includes("2× Hummus"));
  assert.ok(m.text.includes("- 1x Lamb Mandi") && m.text.includes("- 2x Hummus"));
  assert.ok(m.html.includes("2 items aren’t available."));
  assert.ok(!m.html.includes("New total") && !m.text.includes("New total"), "no total is invented when the payload has none");
  assert.ok(m.html.includes("<bdi>$28.24</bdi>"));
});
