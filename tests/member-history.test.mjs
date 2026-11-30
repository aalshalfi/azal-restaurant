import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
const require = createRequire(import.meta.url);
const H = require("../member-history.js");
const CFG = { url: "https://x.supabase.co", anonKey: "anon" };
const S = { access_token: "T", user: { id: "u-1" } };

test("reads only the signed-in member's own orders and ledger (explicit user_id filter), newest first", async () => {
  const urls = [];
  const h = H.createHistory({ config: CFG, getSession: async () => S, fetch: async (u, o) => { urls.push([decodeURIComponent(u), o.headers.Authorization]); return { ok: true, json: async () => (u.includes("points_ledger") ? [{ delta_points: 120 }, { delta_points: -50 }] : []) }; } });
  const d = await h.load();
  assert.equal(d.total, 70);
  assert.match(urls[0][0], /\/rest\/v1\/orders\?select=id,order_code,placed_at,pickup_slot,fulfilment_status,payment_status,total_cents,rejection_reason,cancel_reason,order_items\(/);
  assert.match(urls[0][0], /&user_id=eq\.u-1&order=placed_at\.desc&limit=20$/);
  assert.match(urls[1][0], /\/rest\/v1\/points_ledger\?select=id,entry_type,delta_points,created_at,order_id,reason&user_id=eq\.u-1&order=created_at\.desc,id\.desc&limit=500&offset=0$/);
  assert.ok(urls.every(([, a]) => a === "Bearer T"));
});

test("signed out or no config: nothing is fetched", async () => {
  let n = 0;
  const f = async () => { n++; return { ok: true, json: async () => [] }; };
  assert.equal(await H.createHistory({ config: CFG, getSession: async () => null, fetch: f }).load(), null);
  assert.equal(H.createHistory({ config: { url: null, anonKey: null }, fetch: f }).enabled, false);
  assert.equal(n, 0);
});

test("history renders with textContent only; member page loads it after checkout.js", () => {
  const src = readFileSync(new URL("../member-history.js", import.meta.url), "utf8");
  assert.doesNotMatch(src, /innerHTML/);
  const h = readFileSync(new URL("../member.html", import.meta.url), "utf8");
  const v = h.match(/script\.js\?v=([\w-]+)"/)[1];
  assert.ok(h.indexOf(`checkout.js?v=${v}`) < h.indexOf(`member-history.js?v=${v}`));
});

test("V3 cups = collected paid orders (earn rows minus reversals), never negative; number shown separately", () => {
  assert.equal(H.cupsFrom([]), 0);
  assert.equal(H.cupsFrom([{ entry_type: "earn" }, { entry_type: "earn" }, { entry_type: "redeem" }]), 2);
  assert.equal(H.cupsFrom([{ entry_type: "earn" }, { entry_type: "earn_reversal" }]), 0);
  assert.equal(H.cupsFrom([{ entry_type: "earn_reversal" }]), 0);
  const src = readFileSync(new URL("../member-history.js", import.meta.url), "utf8");
  assert.match(src, /if \(!document\.querySelector\("#authCardPoints"\)\) p\.append\(el\("p", "mh-balance", L\("total"/, "the exact balance line still renders when no card shows the balance (F-OWN-24: once per page)");
});


test("balance and cups use the WHOLE ledger (paged), even past the 50 rows shown; reversal on a later page counts", async () => {
  const rows = [];
  for (let i = 0; i < 61; i++) rows.push({ id: 1000 - i, entry_type: "earn", delta_points: 10 });
  rows.push({ id: 1, entry_type: "earn_reversal", delta_points: -10 });     // row 62, beyond 50 and across a page boundary
  const urls = [];
  const h = H.createHistory({ config: CFG, pageSize: 25, getSession: async () => S, fetch: async (u) => {
    urls.push(decodeURIComponent(u));
    if (u.includes("/orders")) return { ok: true, json: async () => [] };
    const off = Number(/offset=(\d+)/.exec(decodeURIComponent(u))[1]);
    return { ok: true, json: async () => rows.slice(off, off + 25) };
  } });
  const d = await h.load();
  assert.equal(d.entries, 62);
  assert.equal(d.cups, 60);
  assert.equal(d.total, 600);
  assert.equal(d.ledger.length, 50, "only 50 rows listed");
  assert.equal(urls.filter((u) => u.includes("points_ledger")).length, 3, "3 pages of 25 read to exhaustion");
});

test("ledger beyond the safety cap fails visibly instead of showing a partial balance", async () => {
  const h = H.createHistory({ config: CFG, pageSize: 50000, getSession: async () => S, fetch: async (u) => ({ ok: true, json: async () => (u.includes("/orders") ? [] : Array.from({ length: 50000 }, () => ({ entry_type: "earn", delta_points: 1 }))) }) });
  await assert.rejects(h.load(), { code: "error" });
});

test("F-OWN-3: detailView keeps the server's own numbers and a readable timeline", () => {
  const v = H.detailView({ id: "x", subtotal_cents: 5597, discount_cents: 500, redeemed_points: 5000, tax_rate_bps: 1300, tax_cents: 663, total_cents: 5760, scheduled_for: "2026-11-25T17:30:00Z", customer_note: "No onions",
    order_items: [{ quantity: 2, unit_price_cents: 2499, line_total_cents: 4998, item_name_en_snapshot: "Lamb Mandi", item_name_fr_snapshot: null }],
    order_events: [{ event_type: "placed", created_at: "a" }, { event_type: "paid", created_at: "b" }, { event_type: "note_edit", created_at: "c" }, { event_type: "hand_over", created_at: "d" }] });
  assert.deepEqual([v.subtotal, v.discount, v.points, v.tax, v.total, v.rateBps], [5597, 500, 5000, 663, 5760, 1300]);
  assert.deepEqual(v.lines, [{ q: 2, en: "Lamb Mandi", fr: "Lamb Mandi", unit: 2499, line: 4998 }], "a missing French name falls back to English, never blank");
  assert.deepEqual(v.timeline.map((t) => t.step), ["placed", "paid", "handed_over"], "unknown event types are skipped, not shown raw");
  const old = H.detailView({ id: "y", subtotal_cents: 599, tax_rate_bps: 1300, tax_cents: 78, total_cents: 677, pickup_slot: "2026-11-25T17:30:00Z" });
  assert.deepEqual([old.discount, old.points, old.pickup, old.note, old.lines.length, old.timeline.length], [0, 0, "2026-11-25T17:30:00Z", null, 0, 0], "before 0006: no discount; pickup falls back to the slot");
});

test("member history: Arabic never calls a received order 'استُلم', and Arabic prices are LTR isolates", () => {
  const src = readFileSync(new URL("../member-history.js", import.meta.url), "utf8");
  assert.match(src, /st_placed: "وصلنا طلبك"/);
  assert.doesNotMatch(src, /"استُلم"/);
  assert.match(src, /lang\(\) === "ar" \? "\\u2066" \+ s\.replace\(\/\\u200f\/g, ""\) \+ "\\u2069" : s/);
});

test("ChatGPT #59 review 3: inherited names are never timeline steps", () => {
  const v = H.detailView({ id: "z", subtotal_cents: 1, tax_rate_bps: 1300, tax_cents: 0, total_cents: 1,
    order_events: ["constructor", "toString", "__proto__", "hasOwnProperty", "valueOf", "mystery", "placed"].map((t) => ({ event_type: t, created_at: "x" })) });
  assert.deepEqual(v.timeline.map((t) => t.step), ["placed"]);
});

test("ChatGPT #59 review 2: the detail projection is an explicit allow-list", () => {
  assert.equal(H.DETAIL_COLS, "id,order_code,subtotal_cents,tax_rate_bps,tax_cents,total_cents,scheduled_for,pickup_slot,customer_note,fulfilment_status,payment_status");
  assert.doesNotMatch(readFileSync(new URL("../member-history.js", import.meta.url), "utf8"), /select=\*/);
});

test("T-24: member codes come only from the persisted six-digit numeric field", () => {
  assert.equal(H.code({ order_code: "123456" }), "123456");
  assert.equal(H.code({ id: "9f3c2a10-0000" }), "");
  assert.equal(H.detailView({ id: "x", order_code: "123456" }).code, "123456");
});

test("T-02: the order's mobile is part of the detail, and asked for explicitly", () => {
  assert.equal(H.detailView({ id: "p", subtotal_cents: 1, tax_rate_bps: 1300, tax_cents: 0, total_cents: 1, contact_phone: "+13439990002" }).phone, "+13439990002");
  assert.equal(H.detailView({ id: "q", subtotal_cents: 1, tax_rate_bps: 1300, tax_cents: 0, total_cents: 1 }).phone, null);
  assert.match(readFileSync(new URL("../member-history.js", import.meta.url), "utf8"), /",discount_cents,redeemed_points,contact_phone,rejection_reason"/);
});

test("rejection reason and event survive the customer detail projection", () => {
  const v = H.detailView({ rejection_reason: "Sold out", order_events: [{ event_type: "reject", created_at: "2026-11-25T17:05:00Z" }] });
  assert.equal(v.reason, "Sold out");
  assert.equal(v.timeline[0].step, "rejected");
});

test("F-OWN-22: unreached stages are pending with no time; terminal orders list none", () => {
  const ev = (...types) => types.map((t, i) => ({ event_type: t, created_at: "2026-11-25T17:0" + i + ":00Z" }));
  const base = { id: "p", subtotal_cents: 1, tax_rate_bps: 1300, tax_cents: 0, total_cents: 1 };
  const ready = H.detailView({ ...base, order_events: ev("placed", "accept", "ready") }).stages;
  assert.deepEqual(ready.map((s) => [s.step, !!s.at]), [["placed", true], ["accepted", true], ["ready", true], ["handed_over", false]]);
  const fresh = H.detailView({ ...base, order_events: ev("placed") }).stages;
  assert.deepEqual(fresh.map((s) => [s.step, !!s.at]), [["placed", true], ["accepted", false], ["ready", false], ["handed_over", false]]);
  const done = H.detailView({ ...base, order_events: ev("placed", "accept", "ready", "hand_over") }).stages;
  assert.equal(done.filter((s) => s.at).length, 4); assert.equal(done.filter((s) => !s.at).length, 0);
  const paidGap = H.detailView({ ...base, order_events: ev("placed", "paid", "ready") }).stages.map((s) => s.step);
  assert.deepEqual(paidGap, ["placed", "paid", "accepted", "ready", "handed_over"], "a skipped stage is pending in its own place");
  // "reject" joins this list when T-06 (main) merges into the stack: withPending already treats "rejected" as terminal.
  for (const end of ["cancel"]) assert.equal(H.detailView({ ...base, order_events: ev("placed", end) }).stages.some((s) => !s.at), false);
});
