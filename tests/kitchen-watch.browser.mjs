// Audit 2026-12-01: the kitchen keeps hearing new orders. Fake Supabase, fake clock. Run: node tests/kitchen-watch.browser.mjs
//
// Before the fix the 20 s refresh ran only on the Queue screen and only while the tab was visible. A kitchen tablet
// with its screen dimmed, or a cook looking at Scheduled or History, therefore never saw (or heard) a new order
// until someone returned to the Queue. Each check below fails on the old staff.js and passes on the fixed one.
import { createRequire } from "node:module"; import http from "node:http"; import { readFileSync, existsSync } from "node:fs"; import { join, extname } from "node:path";
import { nullConfig } from "./null-config.mjs";
const require = createRequire(process.env.NODE_PATH ? join(process.env.NODE_PATH, "x") : import.meta.url); const { chromium } = require("playwright");
const root = new URL("..", import.meta.url).pathname; const T = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml" };
const srv = http.createServer((q, r) => { const p = join(root, decodeURIComponent(q.url.split("?")[0])); if (!existsSync(p)) { r.writeHead(404); return r.end(); } r.writeHead(200, { "Content-Type": T[extname(p)] || "application/octet-stream" }); r.end(readFileSync(p)); }).listen(0);
let fails = 0; const ok = (c, m) => { console.log((c ? "ok   " : "FAIL ") + m); if (!c) fails++; };
const b = nullConfig(await chromium.launch()); const port = srv.address().port;
const START = new Date("2026-12-01T17:00:00Z"); // 12:00 Toronto
const at = (m) => new Date(START.getTime() + m * 60000).toISOString();

async function open({ hash = "", hidden = false } = {}) {
  const page = await b.newPage({ viewport: { width: 390, height: 900 } });
  await page.clock.install({ time: START });
  const orders = [{ id: "a1", order_code: "111111", pickup_slot: null, user_id: null, customer_note: null, fulfilment_status: "accepted", placed_at: at(-10), ready_by: at(15), total_cents: 902, order_items: [{ quantity: 1, item_name_en_snapshot: "Lamb Mandi" }] }];
  const seen = { list: 0, history: 0 };
  await page.route("**/supabase-config.js*", (r) => r.fulfill({ contentType: "text/javascript", body: 'window.AZAL_SUPABASE=Object.freeze({url:"https://fake.supabase.co",anonKey:"anon"});' }));
  if (hidden) await page.addInitScript(() => { // the tablet's screen is off / the tab is behind another one
    window.__hidden = true;
    Object.defineProperty(Document.prototype, "hidden", { configurable: true, get() { return window.__hidden; } });
    Object.defineProperty(Document.prototype, "visibilityState", { configurable: true, get() { return window.__hidden ? "hidden" : "visible"; } });
  });
  await page.route("https://fake.supabase.co/**", async (r) => {
    const u = decodeURIComponent(r.request().url());
    if (u.includes("azal_staff_my_branches")) return r.fulfill({ json: ["ottawa"] });
    if (u.includes("azal_staff_can_access")) return r.fulfill({ json: true });
    if (u.includes("azal_kitchen_settle")) return r.fulfill({ json: 0 });
    if (u.includes("/rest/v1/branches")) return r.fulfill({ json: [{ orders_paused_until: null, orders_paused_reason: null }] });
    if (u.includes("azal_staff_today_summary")) { seen.history++; return r.fulfill({ json: { orders: 0, net_cents: 0 } }); }
    if (u.includes("fulfilment_status=in.(handed_over,cancelled)")) { seen.history++; return r.fulfill({ json: [] }); }
    if (u.includes("/rest/v1/orders")) { seen.list++; return r.fulfill({ json: orders }); }
    if (u.includes("/auth/v1/")) return r.fulfill({ status: 401, json: {} });
    return r.fulfill({ status: 404, json: {} });
  });
  await page.addInitScript(() => localStorage.setItem("azal-auth-v1", JSON.stringify({ access_token: "STAFF", refresh_token: "R", expires_at: 4e12, user: { id: "s1", email: "staff@example.invalid" } })));
  await page.goto(`http://localhost:${port}/staff.html${hash}`);
  for (let i = 0; i < 100 && !seen.list; i++) await page.waitForTimeout(50);
  await page.waitForTimeout(200);
  if (process.env.DEBUG) console.log(hash, seen, (await page.locator("main, body").first().innerText()).slice(0, 300));
  return { page, orders, seen };
}
const newOrder = { id: "n1", order_code: "999999", pickup_slot: null, user_id: null, customer_note: null, fulfilment_status: "placed", placed_at: at(0.5), total_cents: 451, order_items: [{ quantity: 1, item_name_en_snapshot: "Adeni Chai" }] };
const hasNew = (page) => page.evaluate(() => document.body.innerHTML.includes("999999"));

{ // 1. Screen dimmed: the refresh keeps running, and the new order is there the moment the screen comes back.
  const { page, orders, seen } = await open({ hidden: true });
  const before = seen.list; orders.push({ ...newOrder });
  await page.clock.runFor(21000); await page.waitForTimeout(150);
  ok(seen.list > before, "hidden tab: the 20 s refresh still asks for orders (" + (seen.list - before) + " refresh)");
  await page.evaluate(() => { window.__hidden = false; document.dispatchEvent(new Event("visibilitychange")); }); await page.waitForTimeout(150);
  ok(await hasNew(page), "screen back on: the new order is already on the Queue");
  await page.close();
}
{ // 2. Scheduled screen open: a new ASAP order still arrives (and so the alarm can ring for it).
  const { page, orders, seen } = await open({ hash: "#scheduled" });
  const before = seen.list; orders.push({ ...newOrder });
  await page.clock.runFor(21000); await page.waitForTimeout(150);
  ok(seen.list > before, "Scheduled screen: the 20 s refresh still asks for orders");
  await page.close();
}
{ // 3. History screen open: the queue refreshes quietly; the history list is not reloaded every 20 s.
  const { page, orders, seen } = await open({ hash: "#history" });
  const l0 = seen.list, h0 = seen.history; orders.push({ ...newOrder });
  await page.clock.runFor(21000); await page.waitForTimeout(150);
  ok(seen.list > l0, "History screen: the 20 s refresh still asks for orders");
  ok(seen.history === h0, "History screen: the history list is not refetched by the background refresh (" + (seen.history - h0) + " extra)");
  await page.close();
}
{ // 4. Sound on asks for a screen wake lock where the browser has one; sound off lets it go.
  const { page } = await open();
  await page.evaluate(() => { window.__wake = []; Object.defineProperty(navigator, "wakeLock", { configurable: true, value: { request: async (t) => { const s = { t, released: false, release() { this.released = true; window.__wake.push("release"); }, addEventListener() {} }; window.__wake.push("request:" + t); return s; } } }); });
  await page.click("#staffSound"); await page.waitForTimeout(100);
  ok((await page.evaluate(() => window.__wake)).includes("request:screen"), "sound on: the screen is kept awake");
  await page.click("#staffSound"); await page.waitForTimeout(100);
  ok((await page.evaluate(() => window.__wake)).includes("release"), "sound off: the wake lock is released");
  await page.close();
}
await b.close(); srv.close();
if (fails) { console.log(fails + " failing"); process.exit(1); } else console.log("all passed");
