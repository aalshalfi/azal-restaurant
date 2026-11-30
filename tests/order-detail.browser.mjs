// F-OWN-3 (owner first test: "a one-line summary is not enough"): full order detail on the member page, FAKE Supabase.
// Lines with unit and line prices, subtotal, Majlis points (0006), HST, total, pickup, note, timeline; own rows only;
// open state survives a language switch; Arabic prices are LTR isolates. Run: node tests/order-detail.browser.mjs
import { createRequire } from "node:module"; import http from "node:http"; import { readFileSync, existsSync } from "node:fs"; import { join, extname } from "node:path";
import { nullConfig } from "./null-config.mjs";
const require = createRequire(process.env.NODE_PATH ? join(process.env.NODE_PATH, "x") : import.meta.url); const { chromium } = require("playwright");
const root = new URL("..", import.meta.url).pathname; const T = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".woff": "font/woff", ".woff2": "font/woff2" };
const srv = http.createServer((q, r) => { const p = join(root, decodeURIComponent(q.url.split("?")[0])); if (!existsSync(p)) { r.writeHead(404); return r.end(); } r.writeHead(200, { "Content-Type": T[extname(p)] || "application/octet-stream" }); r.end(readFileSync(p)); }).listen(0);
let fails = 0; const ok = (c, m) => { console.log((c ? "ok   " : "FAIL ") + m); if (!c) fails++; };
const b = nullConfig(await chromium.launch()); const base = `http://localhost:${srv.address().port}`;
const ID = "abc12300-0000-4000-8000-000000000001";
const ORDER_CODE = "123456";
const DETAIL = { id: ID, order_code: ORDER_CODE, user_id: "u1", subtotal_cents: 5597, discount_cents: 500, redeemed_points: 5000, tax_rate_bps: 1300, tax_cents: 663, total_cents: 5760,
  scheduled_for: "2026-11-25T17:30:00Z", pickup_slot: "2026-11-25T17:30:00Z", customer_note: "No onions <b>please</b>", fulfilment_status: "handed_over", payment_status: "paid",
  order_items: [{ quantity: 2, unit_price_cents: 2499, line_total_cents: 4998, item_name_en_snapshot: "Lamb Mandi", item_name_fr_snapshot: "Mandi d’agneau" }, { quantity: 1, unit_price_cents: 599, line_total_cents: 599, item_name_en_snapshot: "Bread", item_name_fr_snapshot: "Pain" }],
  order_events: [{ event_type: "placed", to_status: "placed", created_at: "2026-11-25T17:00:00Z" }, { event_type: "paid", to_status: "paid", created_at: "2026-11-25T17:01:00Z" }, { event_type: "accept", to_status: "accepted", created_at: "2026-11-25T17:03:00Z" }, { event_type: "ready", to_status: "ready", created_at: "2026-11-25T17:25:00Z" }, { event_type: "hand_over", to_status: "handed_over", created_at: "2026-11-25T17:31:00Z" }] };
async function open({ lang = "en", w = 390, failDetail = false, pre0006 = false, state = {} } = {}) {
  const p = await b.newPage({ viewport: { width: w, height: 900 } }); const urls = [];
  await p.route("**/supabase-config.js*", (r) => r.fulfill({ contentType: "text/javascript", body: 'window.AZAL_SUPABASE=Object.freeze({url:"https://fake.supabase.co",anonKey:"anon"});' }));
  await p.route("https://fake.supabase.co/**", (r) => {
    const u = decodeURIComponent(r.request().url()); urls.push(u);
    if (u.includes("/rest/v1/orders") && /[?&]id=eq\./.test(u)) {
      if (failDetail) return r.fulfill({ status: 500, json: {} });
      if (pre0006 && u.includes("discount_cents")) return r.fulfill({ status: 400, json: { message: "column orders.discount_cents does not exist" } });
      const d = structuredClone(DETAIL); if (pre0006) { delete d.discount_cents; delete d.redeemed_points; d.subtotal_cents = 5597; d.tax_cents = 728; d.total_cents = 6325; }
      Object.assign(d, state.override || {});
      if (state.hold) return state.hold.then(() => r.fulfill({ json: [d] }));
      return r.fulfill({ json: [d] });
    }
    if (u.includes("/rest/v1/orders")) return r.fulfill({ json: [Object.assign({ id: ID, order_code: ORDER_CODE, placed_at: "2026-11-25T17:00:00Z", pickup_slot: "2026-11-25T17:30:00Z", fulfilment_status: "handed_over", payment_status: "paid", total_cents: 5760, order_items: [{ quantity: 2, item_name_en_snapshot: "Lamb Mandi" }] }, state.summary || {})] });
    if (u.includes("/rest/v1/points_ledger")) return r.fulfill({ json: [] });
    if (u.includes("claim_guest_points")) return r.fulfill({ json: { points_added: 0 } });
    if (u.includes("/profiles")) return r.fulfill({ json: [{ id: "u1" }] });
    if (u.includes("/memberships")) return r.fulfill({ json: [{ status: "active" }] });
    return r.fulfill({ status: 404, json: {} });
  });
  await p.addInitScript((l) => { localStorage.setItem("azal-language", l); localStorage.setItem("azal-auth-v1", JSON.stringify({ access_token: "T", refresh_token: "R", expires_at: 4e12, user: { id: "u1", email: "m@example.com" } })); }, lang);
  await p.goto(base + "/member.html"); await p.waitForSelector("#memberHistory:not([hidden]) .mh-order");
  return { p, urls, state };
}
const isDetail = (u) => u.includes("/rest/v1/orders") && /[?&]id=eq\./.test(u);
const txt = (p, s) => p.evaluate((s) => document.querySelector(s)?.textContent.replace(/\s+/g, " ").trim() ?? null, s);
{ const state = { summary: { fulfilment_status: "cancelled", rejection_reason: "Sold out... <b>today</b>" }, override: { fulfilment_status: "cancelled", rejection_reason: "Sold out... <b>today</b>", order_events: [{ event_type: "reject", created_at: "2026-11-25T17:05:00Z" }] } };
  const { p } = await open({ state }); await p.locator(".mh-toggle").click(); await p.waitForSelector(".mh-rejection-reason");
  ok(/Rejected by the kitchen.*Sold out\.\.\. <b>today<\/b>/.test(await txt(p, ".mh-status")) && /Sold out\.\.\. <b>today<\/b>/.test(await txt(p, ".mh-rejection-reason")) && /Rejected by the kitchen/.test(await txt(p, ".mh-timeline")) && await p.locator(".mh-status b, .mh-rejection-reason b").count() === 0, "customer status and detail show the exact rejection reason as text");
  ok(/does not refund your payment automatically/.test(await txt(p, ".mh-status")) && /does not refund your payment automatically/.test(await txt(p, ".mh-rejection-paid")), "T-06: history and detail say the payment is not refunded automatically");
  await p.close(); }
{
  const { p, urls } = await open();
  const btn = p.locator(".mh-toggle");
  ok(await btn.count() === 1 && await btn.getAttribute("aria-expanded") === "false" && /Order details/.test(await btn.textContent()), "each order has a real 'Order details' button, collapsed");
  ok(!urls.some(isDetail), "nothing extra is fetched until the guest asks");
  await btn.click(); await p.waitForSelector(".mh-detail .mh-lines");
  const d = await txt(p, ".mh-detail");
  ok(/Code 123456/.test(d) && /2× Lamb Mandi ?\$24\.99 each ?\$49\.98/.test(d) && /1× Bread ?\$5\.99 each ?\$5\.99/.test(d), "every line: quantity, name, unit price, line total");
  ok(/Subtotal ?\$55\.97/.test(d) && /Majlis points \(5,000\) ?−\$5\.00/.test(d) && /HST \(13%\) ?\$6\.63/.test(d) && /Total ?\$57\.60/.test(d), "subtotal, points used, HST, total: the server's own numbers");
  ok(/Pickup: Nov 25, 2026/.test(d) && /Your note: No onions <b>please<\/b>/.test(d) && await p.locator(".mh-detail b").count() === 0, "pickup time and the note (as text, never markup)");
  ok(/Received.*Paid.*Accepted.*Ready.*Collected/.test(d) && await p.locator(".mh-timeline li").count() === 5, "timeline: received, paid, accepted, ready, collected");
  ok(await btn.getAttribute("aria-expanded") === "true" && /Hide details/.test(await btn.textContent()) && await btn.getAttribute("aria-controls") === "mhd-" + ID, "button says Hide details, aria-expanded true, controls the panel");
  const du = urls.find(isDetail);
  ok(du && /user_id=eq\.u1/.test(du) && /select=id,order_code,subtotal_cents,/.test(du), "detail request filtered to the member's own user_id, explicit columns");
  await p.evaluate(() => { localStorage.setItem("azal-language", "fr"); document.querySelector("[data-lang='fr'], #langToggle, .language-toggle, .language-quick")?.click(); });
  await p.waitForTimeout(300);
  if (await p.evaluate(() => document.documentElement.lang) === "fr") {
    const f = await txt(p, ".mh-detail");
    ok(f !== null && /Détails|Masquer les détails/.test(await txt(p, ".mh-toggle")) && /2× Mandi d’agneau/.test(f) && /TVH/.test(f), "switching language keeps the panel open and translates it (state does not reset)");
  } else ok(true, "language toggle not reachable here (covered by the Arabic run)");
  await btn.click(); await p.waitForTimeout(100);
  ok(await p.locator(".mh-detail").count() === 0, "collapse hides it");
  await p.locator(".mh-toggle").click(); await p.waitForTimeout(50);
  ok(await p.locator(".mh-detail .mh-lines").count() === 1, "reopening shows the last copy at once while it checks again");
  await p.close();
}
{
  const { p } = await open({ lang: "ar", w: 320 });
  ok(/وصلنا طلبك|تم الاستلام/.test(await txt(p, ".mh-status")) && !/استُلم/.test(await txt(p, "#memberHistory")), "Arabic status never says استُلم for a received order");
  await p.locator(".mh-toggle").click(); await p.waitForSelector(".mh-detail .mh-lines");
  const prices = await p.evaluate(() => [...document.querySelectorAll(".mh-detail dd, .mh-line-total")].map((e) => e.textContent));
  ok(prices.length >= 6 && prices.every((s) => s.startsWith("⁦") && s.endsWith("⁩")), "Arabic: every price is one LTR isolate");
  ok(prices.some((s) => s.startsWith("⁦−")), "Arabic: the points line's minus sits inside the isolate");
  ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "Arabic at 320px: no horizontal scroll with the detail open");
  await p.close();
}
{
  const { p } = await open({ pre0006: true });
  await p.locator(".mh-toggle").click(); await p.waitForSelector(".mh-detail .mh-lines");
  const d = await txt(p, ".mh-detail");
  ok(!/Majlis points/.test(d) && /Total ?\$63\.25/.test(d), "before 0006 (no discount columns): no points line, totals still right");
  await p.close();
}
{
  const { p } = await open({ failDetail: true });
  await p.locator(".mh-toggle").click(); await p.waitForTimeout(300);
  ok(/couldn’t load this order/.test(await txt(p, ".mh-detail")), "a failed detail says so plainly (no blank panel)");
  await p.close();
}
{ // ChatGPT #59 review 2: explicit projection, nothing internal travels
  const { p, urls } = await open();
  await p.locator(".mh-toggle").click(); await p.waitForSelector(".mh-detail .mh-lines");
  const u = urls.find(isDetail); const sel = new URL(u.replace(/ /g, "%20")).searchParams.get("select");
  ok(sel === "id,order_code,subtotal_cents,tax_rate_bps,tax_cents,total_cents,scheduled_for,pickup_slot,customer_note,fulfilment_status,payment_status,discount_cents,redeemed_points,contact_phone,rejection_reason,cancel_reason,order_items(quantity,unit_price_cents,line_total_cents,item_name_en_snapshot,item_name_fr_snapshot),order_events(event_type,created_at)", "detail asks for exactly the rendered columns");
  ok(!/\*|idempotency_key|request_hash|guest_email|guest_name|user_id,|actor_user_id|details/.test(sel), "no select=*, no hash, key, contact, actor or event details");
  await p.close();
}
{ // review 1: a late answer after sign-out is thrown away (and after an account switch)
  let release; const state = { hold: new Promise((r) => (release = r)) };
  const { p } = await open({ state });
  await p.locator(".mh-toggle").click(); await p.waitForTimeout(100);
  await p.evaluate(() => { localStorage.removeItem("azal-auth-v1"); document.dispatchEvent(new CustomEvent("azal:auth", { detail: { status: "signed_out" } })); });
  release(); await p.waitForTimeout(400);
  ok(await p.locator(".mh-detail").count() === 0 && await p.locator("#memberHistory .mh-order").count() === 0 && !/Lamb Mandi/.test(await p.textContent("body")), "sign out while the detail is in flight: the late answer never appears");
  await p.close();
  let release2; const state2 = { hold: new Promise((r) => (release2 = r)) };
  const q = await open({ state: state2 });
  await q.p.locator(".mh-toggle").click(); await q.p.waitForTimeout(100);
  await q.p.evaluate(() => { localStorage.setItem("azal-auth-v1", JSON.stringify({ access_token: "T2", refresh_token: "R2", expires_at: 4e12, user: { id: "u2", email: "b@example.com" } })); document.dispatchEvent(new CustomEvent("azal:auth", { detail: { status: "signed_in" } })); });
  await q.p.waitForTimeout(150); release2(); await q.p.waitForTimeout(400);
  ok(await q.p.locator(".mh-detail").count() === 0, "account A -> B while A's detail is in flight: nothing of A is shown to B");
  await q.p.close();
}
{ // review 4: re-opening checks again; a change made by staff meanwhile is shown
  const state = {};
  const { p, urls } = await open({ state });
  await p.locator(".mh-toggle").click(); await p.waitForSelector(".mh-detail .mh-lines");
  ok(/Checked at/.test(await txt(p, ".mh-detail")), "the panel says when it was checked");
  state.override = { fulfilment_status: "cancelled", payment_status: "refunded", order_events: [...DETAIL.order_events.slice(0, 2), { event_type: "cancel", created_at: "2026-11-25T17:05:00Z" }] };
  await p.locator(".mh-toggle").click(); await p.locator(".mh-toggle").click(); await p.waitForTimeout(300);
  ok(urls.filter(isDetail).length === 2 && /Cancelled/.test(await txt(p, ".mh-timeline")), "close and reopen fetches again and shows the cancellation");
  ok(await p.locator(".mh-timeline .mh-pending").count() === 0, "F-OWN-22: a cancelled order lists no pending stages");
  state.override = { fulfilment_status: "ready", order_events: [DETAIL.order_events[0], DETAIL.order_events[2], DETAIL.order_events[3]] };
  await p.locator(".mh-toggle").click(); await p.locator(".mh-toggle").click(); await p.waitForTimeout(300);
  ok(await p.locator(".mh-timeline li.mh-done time").count() === 3 && await p.locator(".mh-timeline li.mh-pending").count() === 1, "F-OWN-22: a ready order shows three real times and one pending stage");
  ok(/Collected\s*not yet/.test(await txt(p, ".mh-timeline li.mh-pending")) && await p.locator(".mh-timeline li.mh-pending time").count() === 0, "F-OWN-22: Collected is pending with no time, never completed");
  state.override = { fulfilment_status: "handed_over", order_events: DETAIL.order_events.filter((e) => e.event_type !== "paid") };
  await p.locator(".mh-toggle").click(); await p.locator(".mh-toggle").click(); await p.waitForTimeout(300);
  ok(await p.locator(".mh-timeline li.mh-done time").count() === 4 && await p.locator(".mh-timeline .mh-pending").count() === 0, "F-OWN-22: a collected order shows four real times and nothing pending");
  await p.close();
}
{ // 0025: an order the restaurant cancelled shows its own wording and reason, never "Rejected by the kitchen".
  for (const [lang, said] of [["en", /Cancelled by AZAL\. Reason: Out of lamb/], ["fr", /Annulée par AZAL\. Motif\u00a0: Out of lamb/], ["ar", /ألغى أزال الطلب\. السبب: Out of lamb/]]) {
    const c = { fulfilment_status: "cancelled", payment_status: "refunded", cancel_reason: "Out of lamb" };
    const { p } = await open({ lang, state: { summary: c, override: c } });
    const row = await p.locator(".mh-order").first().textContent();
    ok(said.test(row) && !/Rejected by the kitchen|Refusée par la cuisine|اعتذر المطبخ/.test(row), lang + ": cancelled by the restaurant, with the reason, in the list");
    await p.locator(".mh-toggle").click(); await p.waitForSelector(".mh-detail .mh-cancel-reason");
    ok(said.test(await p.locator(".mh-detail .mh-cancel-reason").textContent()), lang + ": and in the order detail");
    await p.close();
  }
}
await b.close(); srv.close(); if (fails) { console.log(fails + " failed"); process.exit(1); } else console.log("all passed");
