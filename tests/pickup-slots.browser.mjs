// P1-2 (0050): the checkout's pickup list comes from the server, so it never offers a time place_order refuses.
// FAKE Supabase (no network). Run: node tests/pickup-slots.browser.mjs
// Pinning: before 0050 the page built its list from PICKUP (11:00-21:00 every day): on a Friday evening it offered
// Saturday 11:30, 11:45, 12:00, 12:15, which the server refuses ('closed'), and never 21:00-21:45.
import { createRequire } from "node:module";
import http from "node:http";
import { readFileSync, existsSync } from "node:fs";
import { join, extname } from "node:path";
import { nullConfig } from "./null-config.mjs";
import { cartJson, BREAD, MANDI } from "./helpers/menu.mjs";
const require = createRequire(process.env.NODE_PATH ? join(process.env.NODE_PATH, "x") : import.meta.url);
const { chromium } = require("playwright");
const root = new URL("..", import.meta.url).pathname;
const types = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".jpg": "image/jpeg", ".png": "image/png", ".webp": "image/webp" };
const srv = http.createServer((q, r) => { const p = join(root, decodeURIComponent(q.url.split("?")[0])); if (!existsSync(p)) { r.writeHead(404); return r.end(); } r.writeHead(200, { "Content-Type": types[extname(p)] || "application/octet-stream" }); r.end(readFileSync(p)); }).listen(0);
const port = srv.address().port;
let fails = 0; const ok = (c, m) => { console.log((c ? "ok   " : "FAIL ") + m); if (!c) fails++; };

// What 0050's pickup_plan answers on Friday 2026-12-11 at 20:40 Toronto (tests/sql/pickup-slots-behaviour.sql pins it).
const SAT = []; for (let m = 750; m <= 1305; m += 15) SAT.push(m);
const FRIDAY_EVENING = { status: "closed_today", day: "tomorrow", date: "2026-12-12", asap: null, slots: SAT, opens: 720, tz: "America/Toronto" };

const browser = nullConfig(await chromium.launch());
async function run({ plan, delay = 0, status = 200, now = "2026-12-12T01:40:00Z" }) {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  await page.clock.setFixedTime(new Date(now));
  const sent = [];
  await page.route("**/supabase-config.js*", (r) => r.fulfill({ contentType: "text/javascript", body: 'window.AZAL_SUPABASE=Object.freeze({url:"https://fake.supabase.co",anonKey:"anon-test"});' }));
  await page.route("https://fake.supabase.co/**", async (r) => {
    const u = r.request().url(), b = r.request().postDataJSON?.() ?? null; sent.push({ u, b });
    if (u.endsWith("/rpc/pickup_plan")) { if (delay) await new Promise((z) => setTimeout(z, delay)); return status === 200 ? r.fulfill({ json: plan }) : r.fulfill({ status, json: { message: "Could not find the function" } }); }
    if (u.endsWith("/rpc/place_order")) return r.fulfill({ json: { order_id: "9f3c2a10-0000-4000-8000-000000000001", order_code: 482913, pickup_at: b.p_pickup_at, subtotal_cents: 5985, tax_cents: 778, total_cents: 6763, status: "placed", payment_status: "unpaid" } });
    return r.fulfill({ status: 404, json: {} });
  });
  await page.addInitScript((c) => localStorage.setItem("azal-demo-cart-v1", c), cartJson([[MANDI, 2], [BREAD, 1]]));
  await page.addInitScript(() => localStorage.setItem("azal-language", "en"));
  await page.goto(`http://localhost:${port}/menu.html`);
  await page.evaluate(() => { document.getElementById("cartButton")?.click(); });
  await page.evaluate(() => document.getElementById("checkoutButton").click());
  return { page, sent };
}
const offered = (page) => page.evaluate(() => [...document.querySelectorAll('#pickupOptions input[name="pickup"]')].map((i) => i.value));
const showAll = async (page) => { if (await page.locator("#pickupMore").count()) await page.click("#pickupMore"); };

{ // Friday 20:40 Toronto, ordering for Saturday: the server's list, not the 11:00 constant
  const { page, sent } = await run({ plan: FRIDAY_EVENING });
  await page.waitForFunction(() => document.querySelectorAll('#pickupOptions input[name="pickup"]').length > 0);
  ok(sent.some((s) => s.u.endsWith("/rpc/pickup_plan") && JSON.stringify(s.b) === '{"p_branch":"ottawa"}'), "the sheet asks the server for the pickup list (branch only)");
  let v = await offered(page);
  ok(v[0] === "750", `Saturday's first time offered is 12:30 (got ${v[0]})`);
  await showAll(page); v = await offered(page);
  ok(!v.some((x) => Number(x) < 750), "11:30, 11:45, 12:00 and 12:15 are never offered on Saturday");
  ok(v.includes("1305") && v.length === 38, `Saturday's list runs to 21:45, 38 times (got ${v.length}, last ${v[v.length - 1]})`);
  ok(/12:30/.test(await page.locator("#pickupNote").textContent()), "the note says ordering opens tomorrow from 12:30");
  // Place the order at the first time: the instant is Saturday 12:30 Toronto (17:30 UTC).
  if (await page.locator("#coWhoGuest").isVisible()) await page.click("#coWhoGuest");
  await page.fill("#coName", "Test Guest"); await page.fill("#coEmail", "guest@example.invalid"); await page.fill("#coPhone", "343 999 0002");
  if (await page.locator("#coCard").count()) await page.fill("#coCard", "4242 4242 4242 4242");
  await page.locator("#placeOrder").click();
  await page.waitForFunction(() => true); await page.waitForTimeout(400);
  const placed = sent.find((s) => s.u.endsWith("/rpc/place_order"));
  ok(placed && placed.b.p_pickup_at === "2026-12-12T17:30:00.000Z", `the order asks for Saturday 12:30 Toronto (sent ${placed && placed.b.p_pickup_at})`);
  await page.close();
}
{ // just after midnight the list read before it still means its own date
  const { page, sent } = await run({ plan: FRIDAY_EVENING, now: "2026-12-12T04:59:30Z" }); // 23:59:30 Friday
  await page.waitForFunction(() => document.querySelectorAll('#pickupOptions input[name="pickup"]').length > 0);
  await page.clock.setFixedTime(new Date("2026-12-12T05:01:00Z")); // 00:01 Saturday in Toronto
  if (await page.locator("#coWhoGuest").isVisible()) await page.click("#coWhoGuest");
  await page.fill("#coName", "Test Guest"); await page.fill("#coEmail", "guest@example.invalid"); await page.fill("#coPhone", "343 999 0002");
  if (await page.locator("#coCard").count()) await page.fill("#coCard", "4242 4242 4242 4242");
  await page.locator("#placeOrder").click(); await page.waitForTimeout(400);
  const placed = sent.find((s) => s.u.endsWith("/rpc/place_order"));
  ok(placed && placed.b.p_pickup_at === "2026-12-12T17:30:00.000Z", `the instant follows the list's date, not the clock (sent ${placed && placed.b.p_pickup_at})`);
  await page.close();
}
{ // while the server is answering nothing can be chosen
  const { page } = await run({ plan: FRIDAY_EVENING, delay: 800 });
  await page.waitForTimeout(150);
  ok((await offered(page)).length === 0 && await page.getAttribute("#pickupOptions", "aria-busy") === "true", "no time is offered before the server answers (busy)");
  await page.waitForFunction(() => document.querySelectorAll('#pickupOptions input[name="pickup"]').length > 0);
  ok((await offered(page))[0] === "750" && await page.getAttribute("#pickupOptions", "aria-busy") === null, "the server's list appears when it answers");
  await page.close();
}
{ // a server without 0050: the page keeps its preview rule (the server still checks the time at placement)
  const { page } = await run({ plan: null, status: 404 });
  await page.waitForFunction(() => document.querySelectorAll('#pickupOptions input[name="pickup"]').length > 0);
  ok((await offered(page))[0] === "690", "without 0050 the list falls back to the old rule (11:30)");
  await page.close();
}
{ // closed today and tomorrow: no dead choice, one line says so
  const { page } = await run({ plan: { status: "closed", day: null, date: null, asap: null, slots: [], opens: null, tz: "America/Toronto" } });
  await page.waitForFunction(() => /closed today and tomorrow/.test(document.getElementById("pickupNote")?.textContent || ""));
  ok((await offered(page)).length === 0, "closed: no time offered, the note says pickup orders are closed today and tomorrow");
  await page.close();
}
{ // a malformed answer is not shown
  const { page } = await run({ plan: { status: "open", day: "today", date: "2026-12-12", asap: null, slots: ["<b>x</b>"] } });
  await page.waitForFunction(() => document.querySelectorAll('#pickupOptions input[name="pickup"]').length > 0);
  ok((await offered(page))[0] === "690", "a malformed server answer is ignored (old rule), never rendered");
  await page.close();
}

await browser.close(); srv.close();
if (fails) { console.log(`\n${fails} FAILED`); process.exit(1); }
console.log("\nall pickup-slots browser checks passed");
