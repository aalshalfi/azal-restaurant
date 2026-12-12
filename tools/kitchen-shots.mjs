// Kitchen screen pictures for review (before/after). Fake Supabase only: it never reaches a real project.
// Run: node tools/kitchen-shots.mjs <site-dir> <out-dir>   (needs playwright, as the browser suites do)
import { createRequire } from "node:module"; import http from "node:http"; import { readFileSync, existsSync, mkdirSync } from "node:fs"; import { join, extname, resolve } from "node:path";
const require = createRequire(process.env.NODE_PATH ? join(process.env.NODE_PATH, "x") : import.meta.url); const { chromium } = require("playwright");
const root = resolve(process.argv[2] || "."), out = resolve(process.argv[3] || "kitchen-shots"); mkdirSync(out, { recursive: true });
const T = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".woff2": "font/woff2", ".png": "image/png", ".jpg": "image/jpeg" };
const srv = http.createServer((q, r) => { const p = join(root, decodeURIComponent(q.url.split("?")[0])); if (!existsSync(p)) { r.writeHead(404); return r.end(); } r.writeHead(200, { "Content-Type": T[extname(p)] || "application/octet-stream" }); r.end(readFileSync(p)); }).listen(0);
const port = srv.address().port; const b = await chromium.launch();
const ago = (m) => new Date(Date.now() - m * 60000).toISOString(), ahead = (m) => new Date(Date.now() + m * 60000).toISOString();
const item = (q, en) => ({ quantity: q, item_name_en_snapshot: en, item_name_fr_snapshot: en });
const orders = () => [
  { id: "n1", order_code: "418203", pickup_slot: null, user_id: "m1", contact_phone: "+16135550101", customer_note: "Less spice please", fulfilment_status: "placed", placed_at: ago(6), total_cents: 3590, order_items: [item(1, "Lamb Mandi"), item(1, "Hummus")] },
  { id: "n2", order_code: "418207", pickup_slot: null, user_id: null, contact_phone: "+16135550102", customer_note: null, fulfilment_status: "placed", placed_at: ago(1), total_cents: 1890, order_items: [item(1, "Chicken Mandi")] },
  { id: "c1", order_code: "418190", pickup_slot: null, user_id: "m2", customer_note: null, fulfilment_status: "accepted", placed_at: ago(14), ready_by: ahead(12), total_cents: 6120, order_items: [item(2, "Haneeth Lamb"), item(1, "Maraq")], order_events: [{ to_status: "accepted", created_at: ago(8) }] },
  { id: "c2", order_code: "418185", pickup_slot: null, user_id: null, customer_note: null, fulfilment_status: "preparing", placed_at: ago(40), ready_by: ago(6), total_cents: 2450, order_items: [item(1, "Fahsa")], order_events: [{ to_status: "accepted", created_at: ago(36) }] },
  { id: "c3", order_code: "418172", pickup_slot: null, user_id: "m3", customer_note: null, fulfilment_status: "preparing", placed_at: ago(70), ready_by: ago(18), total_cents: 8900, order_items: [item(1, "Family Mix Mandi")], order_events: [{ to_status: "accepted", created_at: ago(65) }] },
  { id: "r1", order_code: "418160", pickup_slot: null, user_id: "m1", customer_note: null, fulfilment_status: "ready", placed_at: ago(55), ready_by: ago(20), total_cents: 1450, order_items: [item(2, "Adeni Chai")], order_events: [{ to_status: "accepted", created_at: ago(50) }] },
  { id: "r2", order_code: "418101", pickup_slot: null, user_id: null, customer_note: null, fulfilment_status: "ready", placed_at: ago(2990), ready_by: ago(2950), total_cents: 980, order_items: [item(1, "Hummus")], order_events: [{ to_status: "accepted", created_at: ago(2984) }] },
];
const board = { stations: [{ name: "Kitchen tablet", printer: "Star TSP143IIIBI", status: "offline", last_seen_at: ago(9) }], jobs: [
  { job_id: 1, order_id: "c1", kind: "order", reprint_no: 0, state: "printed", printed_at: ago(8), created_at: ago(8) },
  { job_id: 2, order_id: "c2", kind: "order", reprint_no: 0, state: "queued", position: 1, created_at: ago(5) },
  { job_id: 3, order_id: "c3", kind: "order", reprint_no: 0, state: "queued", position: 2, created_at: ago(4) }] };
const NOWB = Date.now(); const bAt = (m) => new Date(NOWB + m * 60000).toISOString();
const bookings = [
  { id: "k1", code: "AAAA2345", name: "Sara M.", phone_last4: "0111", party: 4, starts_at: bAt(-40), status: "seated", created_at: bAt(-600), events: [{ to: "seated", at: bAt(-36) }] },
  { id: "k2", code: "BBBB2345", name: "Omar K.", phone_last4: "4821", party: 2, starts_at: bAt(25), status: "confirmed", created_at: bAt(-300), events: [] },
  { id: "k3", code: "CCCC2345", name: "Hana A.", phone_last4: "0133", party: 6, starts_at: bAt(70), status: "confirmed", created_at: bAt(-600), events: [] }];

async function open({ width, height, signedIn = true, hash = "" }) {
  const page = await b.newPage({ viewport: { width, height }, deviceScaleFactor: 1 });
  const list = orders();
  await page.addInitScript(() => { window.AZAL_LANGUAGES_OPEN = false; });
  await page.route("**/supabase-config.js*", (r) => r.fulfill({ contentType: "text/javascript", body: 'window.AZAL_SUPABASE=Object.freeze({url:"https://fake.supabase.co",anonKey:"anon"});' }));
  await page.route("**/reservation-config.js*", async (r) => { const body = (await (await r.fetch()).text()).replace(/bookingEnabled: (true|false)/, "bookingEnabled: true").replace(/goLiveAuthorized: (true|false)/, "goLiveAuthorized: true"); r.fulfill({ contentType: "text/javascript", body }); });
  await page.route("https://fonts.googleapis.com/**", (r) => r.abort());
  await page.route("https://fake.supabase.co/**", async (r) => {
    const u = decodeURIComponent(r.request().url());
    if (u.includes("azal_staff_my_branches")) return r.fulfill({ json: ["ottawa"] });
    if (u.includes("azal_staff_can_access")) return r.fulfill({ json: true });
    if (u.includes("azal_print_board")) return r.fulfill({ json: board });
    if (u.includes("azal_staff_today_summary")) return r.fulfill({ status: 404, json: {} });
    if (u.includes("azal_host_bookings")) return r.fulfill({ json: { branch: "ottawa", timezone: "America/Toronto", today: new Date().toISOString().slice(0, 10), view: "today", bookings, summary: { bookings: 3, guests: 12, seated: 1, late: 0 } } });
    if (u.includes("fulfilment_status=eq.cancelled")) return r.fulfill({ json: [] });
    if (u.includes("/rest/v1/branches")) return r.fulfill({ json: [{ orders_paused_until: null, orders_paused_reason: null }] });
    if (u.includes("/rest/v1/orders") && u.includes("fulfilment_status=in.")) return r.fulfill({ json: [
      { id: "h1", order_code: "418050", placed_at: ago(90), fulfilment_status: "handed_over", order_items: [item(1, "Lamb Mandi")] },
      { id: "h2", order_code: "418044", placed_at: ago(120), fulfilment_status: "cancelled", order_items: [item(1, "Maraq")] }] });
    if (u.includes("/rest/v1/orders")) return r.fulfill({ json: list });
    if (u.includes("/rpc/")) return r.fulfill({ status: 404, json: {} });
    if (u.includes("/auth/v1/")) return r.fulfill({ status: 401, json: {} });
    return r.fulfill({ status: 404, json: {} });
  });
  if (signedIn) await page.addInitScript(() => localStorage.setItem("azal-auth-v1", JSON.stringify({ access_token: "STAFF", refresh_token: "R", expires_at: 4e12, user: { id: "s1", email: "kitchen@example.invalid" } })));
  await page.goto(`http://localhost:${port}/staff.html${hash}`);
  await page.waitForSelector(signedIn ? ".staff-order" : ".staff-note");
  await page.waitForTimeout(600);
  return page;
}
const shot = async (page, name) => { const full = page.viewportSize().width > 700; await page.screenshot({ path: join(out, name + ".jpg"), fullPage: full, type: "jpeg", quality: 82 }); if (!full) { await page.evaluate(() => scrollTo(0, 700)); await page.screenshot({ path: join(out, name + "-b.jpg"), type: "jpeg", quality: 82 }); await page.evaluate(() => scrollTo(0, 0)); } const sw = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth); console.log(name + (sw > 0 ? "  (scrolls sideways by " + sw + "px)" : "")); };
for (const [name, w, h] of [["1-board-landscape", 1180, 800], ["2-board-600", 600, 900], ["3-board-portrait", 390, 844]]) { const p = await open({ width: w, height: h }); await shot(p, name); await p.close(); }
{ const p = await open({ width: 390, height: 844 }); await p.click('[data-staff-view="history"]'); await p.waitForTimeout(500); await shot(p, "4-history-portrait"); await p.close(); }
{ const p = await open({ width: 390, height: 844 }); await p.click('[data-staff-view="bookings"]'); await p.waitForTimeout(800); await shot(p, "5-bookings-portrait"); await p.close(); }
{ const p = await open({ width: 390, height: 844, signedIn: false }); await shot(p, "6-signed-out"); await p.close(); }
await b.close(); srv.close();
