// Phase 1c browser checks: cancel, refund and points adjustment in the admin screens. Synthetic Supabase only.
// Run: node tests/admin-actions.browser.mjs
import { createRequire } from "node:module"; import http from "node:http"; import { readFileSync, existsSync } from "node:fs"; import { join, extname } from "node:path";
import { nullConfig } from "./null-config.mjs";
const require = createRequire(process.env.NODE_PATH ? join(process.env.NODE_PATH, "x") : import.meta.url); const { chromium } = require("playwright");
const root = new URL("..", import.meta.url).pathname; const T = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".woff2": "font/woff2" };
const srv = http.createServer((q, r) => { const p = join(root, decodeURIComponent(q.url.split("?")[0])); if (!existsSync(p)) { r.writeHead(404); return r.end(); } r.writeHead(200, { "Content-Type": T[extname(p)] || "application/octet-stream" }); r.end(readFileSync(p)); }).listen(0);
const b = nullConfig(await chromium.launch()); const base = `http://localhost:${srv.address().port}`;
let fails = 0; const ok = (c, m) => { console.log((c ? "ok   " : "FAIL ") + m); if (!c) fails++; };
const OID = "4d9d36ab-1111-4111-8111-111111111111";
const orderOf = (over) => Object.assign({ id: OID, order_code: 402913, user_id: "u1", branch_slug: "ottawa", fulfilment_status: "handed_over", payment_status: "paid", subtotal_cents: 2000, discount_cents: 0, redeemed_points: 0, tax_rate_bps: 1300, tax_cents: 260, total_cents: 2260, placed_at: "2026-11-20T10:00:00Z", contact_phone: null }, over);

async function open({ order, answers = {}, w = 390 }) {
  const p = await b.newPage({ viewport: { width: w, height: 900 } }); const calls = []; const errs = []; p.on("pageerror", (e) => errs.push(e.message));
  await p.route("**/supabase-config.js*", (r) => r.fulfill({ contentType: "text/javascript", body: 'window.AZAL_SUPABASE=Object.freeze({url:"https://fake.supabase.co",anonKey:"anon"});' }));
  await p.route("https://fake.supabase.co/**", (r) => {
    const req = r.request(), url = decodeURIComponent(req.url()), path = new URL(req.url()).pathname; const body = req.postData() ? JSON.parse(req.postData()) : null;
    const name = path.split("/").pop(); calls.push({ name, url, body });
    if (answers[name]) { const a = answers[name](body, calls.filter((c) => c.name === name).length); return r.fulfill(a && a.status ? { status: a.status, json: a.json } : { json: a }); }
    if (name === "azal_is_admin") return r.fulfill({ json: true });
    if (name === "user_roles") return r.fulfill({ json: [{ role: "admin" }] });
    if (name === "staff_branch_access") return r.fulfill({ json: [] });
    if (name === "azal_admin_customer_directory_page") return r.fulfill({ json: { rows: [{ user_id: "u1", display_name: "Amal", phone: "+16135550101", email: "amal@example.invalid", member_number: 10001, created_at: "2026-11-01T00:00:00Z", balance: 100, membership_status: "active", joined_at: "2026-11-01T00:00:00Z" }], total: 1, limit: 50, offset: 0 } });
    if (name === "azal_admin_team_list") return r.fulfill({ json: { members: [], invites: [], branches: [{ slug: "ottawa", name: "Ottawa" }], orders_accounts: [] } });
    if (name === "azal_admin_audit_recent") return r.fulfill({ json: [] });
    if (name === "azal_admin_customer_contact") return r.fulfill({ json: { user_id: "u1", display_name: "Amal", phone: "+16135550101", member_number: 10001, email: "amal@example.invalid" } });
    if (name === "azal_sales_report") return r.fulfill({ json: { totals: {}, rows: [] } });
    if (path === "/rest/v1/memberships" && url.includes("status=eq.active")) return r.fulfill({ json: [{ user_id: "u1" }], headers: { "content-range": "0-0/1", "access-control-expose-headers": "content-range" } });
    if (path === "/rest/v1/memberships") return r.fulfill({ json: [{ user_id: "u1", status: "active", joined_at: "2026-11-01T00:00:00Z" }] });
    if (path === "/rest/v1/profiles") return r.fulfill({ json: [{ id: "u1", display_name: "Amal", phone: "+16135550101", member_number: 10001, created_at: "2026-11-01T00:00:00Z" }] });
    if (path === "/rest/v1/branches") return r.fulfill({ json: [{ slug: "ottawa", name_en: "Ottawa" }] });
    if (path === "/rest/v1/orders" && url.includes("placed_at=gte.")) return r.fulfill({ json: [] });
    if (path === "/rest/v1/orders" && url.includes("order_items(")) return r.fulfill({ json: [{ ...order, customer_note: null, scheduled_for: null, order_items: [{ id: "i1", quantity: 1, item_name_en_snapshot: "Lamb Mandi", item_name_fr_snapshot: "Mandi", unit_price_cents: 2000, line_total_cents: 2000, order_item_options: [] }], order_events: [] }] });
    if (path === "/rest/v1/orders") return r.fulfill({ json: [order] });
    if (path === "/rest/v1/points_ledger") return r.fulfill({ json: url.includes("limit=8") ? [{ id: 9, entry_type: "adjustment", delta_points: 50, reason: "goodwill", created_at: "2026-11-29T12:00:00Z" }, { id: 8, entry_type: "earn", delta_points: 50, reason: "Order x", created_at: "2026-11-28T12:00:00Z" }] : [] });
    return r.fulfill({ status: 404, json: {} });
  });
  await p.addInitScript(() => { localStorage.setItem("azal-auth-v1", JSON.stringify({ access_token: "T", refresh_token: "R", expires_at: 4e12, user: { id: "admin", email: "admin@example.invalid" } })); window.__reloads = 0; });
  await p.goto(base + "/admin.html"); await p.waitForSelector(".admin-shell-nav"); await p.locator('.admin-shell-nav a[href="#more"]').click(); await p.waitForSelector(".admin-workspace");
  // Keep the page: count reloads instead of performing them.
  await p.evaluate(() => { const L = window.location; try { Object.defineProperty(L, "reload", { configurable: true, value: () => { window.__reloads++; } }); } catch { window.__noReloadStub = true; } });
  return { p, calls, errs };
}
async function openOrder(p) {
  await p.locator('.admin-shell-nav a[href="#orders"]').click();
  await p.waitForSelector('#adminScreen-orders [data-order-card="1"] button', { state: "attached" });
  await p.evaluate(() => document.querySelector('#adminScreen-orders [data-order-card="1"] button').click());
  await p.waitForSelector(".admin-order-detail .admin-actions-order", { timeout: 5000 }).catch(() => {});
  return p.locator(".admin-order-detail .admin-actions-order");
}
const status = (box) => box.locator(".admin-actions-status").textContent();

{ // Handed over and paid: Refund, test mode said plainly, reason required, one key per form.
  const { p, calls, errs } = await open({ order: orderOf({}), answers: { azal_admin_order_refund: (body) => ({ order_id: OID, payment_status: "refunded", fulfilment_status: "handed_over", duplicate: false, test_mode: true }) } });
  const box = await openOrder(p);
  ok(await box.locator(".admin-actions-open").textContent() === "Refund", "handed over + paid: a Refund button, no Cancel");
  await box.locator(".admin-actions-open").click();
  ok(/Test mode: no money moves/.test(await box.textContent()) && /\$22\.60/.test(await box.textContent()), "the form says Test mode, no money moves, and the amount");
  ok(/Points earned on this order are taken back/.test(await box.textContent()), "the form says the earned points are taken back");
  await box.locator('button[type="submit"]').click(); await p.waitForTimeout(150);
  ok(/Enter a reason/.test(await status(box)) && !calls.some((c) => c.name === "azal_admin_order_refund"), "no reason: refused before anything is sent");
  await box.locator('textarea[name="reason"]').fill("Cold food"); await box.locator('button[type="submit"]').click(); await p.waitForTimeout(300);
  const c = calls.find((x) => x.name === "azal_admin_order_refund");
  ok(c && c.body.p_order === OID && c.body.p_reason === "Cold food" && /^[0-9a-f]{32}$/.test(c.body.p_key), "sends the order, the reason and a 32-hex request key");
  ok(/Order 402913 refunded \(test\)/.test(await status(box)), "says refunded (test) only after the server confirms");
  ok(errs.length === 0, "no script errors: " + errs.join(" | "));
  await p.close(); }

{ // Open and paid with redeemed points: Cancel and refund; a Stripe order is refused and nothing is claimed; retry keeps the key.
  const { p, calls } = await open({ order: orderOf({ fulfilment_status: "preparing", redeemed_points: 100, discount_cents: 100, tax_cents: 247, total_cents: 2147 }),
    answers: { azal_admin_order_cancel: (body, n) => n === 1 ? { status: 400, json: { message: "refund_requires_provider" } } : { order_id: OID, payment_status: "refunded", fulfilment_status: "cancelled", duplicate: true } } });
  const box = await openOrder(p);
  ok(await box.locator(".admin-actions-open").textContent() === "Cancel and refund", "open + paid: Cancel and refund");
  await box.locator(".admin-actions-open").click();
  ok(/100 redeemed points go back/.test(await box.textContent()), "the form says the redeemed points go back");
  await box.locator('textarea[name="reason"]').fill("Out of lamb");
  ok(/The customer will see: Cancelled\. “Out of lamb”/.test(await box.locator(".admin-actions-preview").textContent()), "preview shows what the customer will read");
  await box.locator('button[type="submit"]').click(); await p.waitForTimeout(300);
  ok(/paid through Stripe/.test(await status(box)) && await box.locator('button[type="submit"]').isEnabled(), "Stripe-paid: plain refusal, nothing shown as done, can retry");
  await box.locator('button[type="submit"]').click(); await p.waitForTimeout(300);
  const keys = calls.filter((x) => x.name === "azal_admin_order_cancel").map((x) => x.body.p_key);
  ok(keys.length === 2 && keys[0] === keys[1], "a retry from the same form reuses the same request key");
  ok(/already done: nothing changed/.test(await status(box)), "a duplicate answer is reported as such");
  await p.close(); }

{ // Closed states: nothing to click.
  for (const [over, text, label] of [[{ fulfilment_status: "handed_over", payment_status: "refunded" }, /Refunded\./, "refunded"], [{ fulfilment_status: "cancelled", payment_status: "unpaid" }, /Cancelled: nothing more to do/, "cancelled unpaid"], [{ fulfilment_status: "handed_over", payment_status: "unpaid" }, /no longer possible/, "handed over unpaid"]]) {
    const { p } = await open({ order: orderOf(over) }); const box = await openOrder(p);
    ok(text.test(await box.textContent()) && await box.locator(".admin-actions-open").count() === 0, label + ": a note, no button");
    await p.close();
  }
  const { p } = await open({ order: orderOf({ fulfilment_status: "cancelled", payment_status: "paid" }) }); const box = await openOrder(p);
  ok(await box.locator(".admin-actions-open").textContent() === "Refund", "rejected by the kitchen but still paid: Refund is offered");
  await p.close(); }

{ // Points: preview, below-zero block, category shown to the member, note internal.
  const { p, calls, errs } = await open({ order: orderOf({}), answers: { azal_admin_points_adjust: (body) => ({ entry_id: 10, user_id: "u1", delta: body.p_delta, balance: 100 + body.p_delta, duplicate: false }) } });
  { /* phones: with Bookings live, Customers sits under More (approved concept 2026-12-01) */ const cl = p.locator('.admin-shell-nav a[href="#customers"]'); if (await cl.isVisible()) await cl.click(); else { await p.locator('.admin-shell-nav a[href="#more"]').click(); await p.locator('a.admin-more-customers').click(); } }
  await p.locator('#adminScreen-customers .admin-record[data-user-id="u1"] .admin-customer-open').click();
  await p.waitForSelector(".admin-customer-detail .admin-actions-points");
  const box = p.locator(".admin-customer-detail .admin-actions-points");
  await p.waitForFunction(() => /Adjusted · Goodwill · \+50/.test(document.querySelector(".admin-actions-ledger")?.textContent || ""), null, { timeout: 3000 }).catch(() => {});
  ok(/Adjusted · Goodwill · \+50/.test(await box.locator(".admin-actions-ledger").textContent()), "latest ledger entries are listed, an adjustment with its category");
  await box.locator(".admin-actions-open").click();
  await box.locator('input[name="delta"]').fill("−150");
  ok(/Balance 100 → -50/.test(await box.locator(".admin-actions-preview").textContent()) && await box.locator('button[type="submit"]').isDisabled(), "a debit below zero is previewed and blocked");
  await box.locator('input[name="delta"]').fill("25"); await box.locator('select[name="category"]').selectOption("missed_points"); await box.locator('textarea[name="note"]').fill("Forgot to scan");
  ok(/Balance 100 → 125/.test(await box.locator(".admin-actions-preview").textContent()), "the resulting balance is previewed");
  await box.locator('button[type="submit"]').click(); await p.waitForTimeout(300);
  const c = calls.find((x) => x.name === "azal_admin_points_adjust");
  ok(c && c.body.p_user === "u1" && c.body.p_delta === 25 && c.body.p_category === "missed_points" && c.body.p_note === "Forgot to scan" && /^[0-9a-f]{32}$/.test(c.body.p_key), "sends member, delta, category, internal note and a request key");
  ok(/New balance 125/.test(await status(box)), "says the new balance from the server");
  ok(/Points balance: 125/.test(await p.locator('.admin-customer-detail .admin-record[data-user-id="u1"]').textContent()), "the customer line shows the new balance at once, without a reload");
  await box.locator(".admin-actions-open").click();
  ok(await box.locator('form button[type="button"]').textContent() === "Cancel", "the points form closes with Cancel, not an order wording");
  await box.locator('form button[type="button"]').click();
  const btn = await box.locator(".admin-actions-open").boundingBox();
  ok(btn && btn.height >= 44, "the control is at least 44px tall");
  ok(await p.evaluate(() => document.documentElement.scrollWidth <= 390), "no horizontal scroll at 390");
  await p.locator(".admin-customer-detail > button").click();
  ok(await p.locator('#adminScreen-customers .admin-record[data-user-id="u1"] .admin-actions-points').count() === 0, "back in the directory: the points controls are gone");
  ok(errs.length === 0, "no script errors: " + errs.join(" | "));
  await p.close(); }

{ // Muse, request #2: an order placed while signed in as the Admin was labelled "Guest". The contact RPC hides team
  // accounts by design (0015), so the detail now says it is a team account instead of calling it a guest.
  const { p } = await open({ order: orderOf({ user_id: "admin", fulfilment_status: "cancelled", payment_status: "refunded" }), answers: { azal_admin_customer_contact: () => null } });
  await openOrder(p);
  const t = await p.locator(".admin-order-detail").textContent();
  ok(/Team account/.test(t) && !/Customer: Guest/.test(t), "an order on a team account says so, not Guest");
  await p.close(); }

await b.close(); srv.close();
if (fails) { console.log(fails + " failing"); process.exit(1); } else console.log("all passed");
