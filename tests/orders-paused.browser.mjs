// Pause orders (0027) on the storefront. Run: node tests/orders-paused.browser.mjs
//
// When the kitchen pauses new orders, the guest must learn it BEFORE adding anything, not at checkout: the menu
// stays readable, every Add button goes, a line says when ordering reopens, and the tray cannot start a checkout.
// When the pause ends, the page picks it up without a reload. A database without 0027 means "not paused".
import { createRequire } from "node:module"; import http from "node:http"; import { readFileSync, existsSync } from "node:fs"; import { join, extname } from "node:path";
import { ITEMS, cartJson, MANDI } from "./helpers/menu.mjs";
const require = createRequire(process.env.NODE_PATH ? join(process.env.NODE_PATH, "x") : import.meta.url); const { chromium } = require("playwright");
const root = new URL("..", import.meta.url).pathname; const T = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".woff2": "font/woff2", ".json": "application/json" };
const srv = http.createServer((q, r) => { const p = join(root, decodeURIComponent(q.url.split("?")[0])); if (!existsSync(p)) { r.writeHead(404); return r.end(); } r.writeHead(200, { "Content-Type": T[extname(p)] || "application/octet-stream" }); r.end(readFileSync(p)); }).listen(0);
let fails = 0; const ok = (c, m) => { console.log((c ? "ok   " : "FAIL ") + m); if (!c) fails++; };
const b = await chromium.launch(); const base = `http://localhost:${srv.address().port}`;
const until = new Date(Date.now() + 45 * 60e3).toISOString();
const rows = () => ITEMS.map((d) => ({ menu_item_id: d.id, price_cents: d.priceCents, available: true, sold_out_until: null }));

async function open(pauseFor, { lang = "en", cart } = {}) {
  const p = await b.newPage({ viewport: { width: 390, height: 844 } }); let n = 0;
  await p.route("**/supabase-config.js*", (r) => r.fulfill({ contentType: "text/javascript", body: 'window.AZAL_SUPABASE=Object.freeze({url:"https://fake.supabase.co",anonKey:"anon"});' }));
  await p.addInitScript((l) => { /* FR/AR frozen on the live site, kept in code (2026-12-09) */ window.AZAL_LANGUAGES_OPEN = true; window.AZAL_MENU_LIVE = true; localStorage.setItem("azal-language", l); }, lang);
  if (cart) await p.addInitScript((c) => localStorage.setItem("azal-demo-cart-v1", c), cart);
  await p.route("https://fake.supabase.co/**", (r) => {
    const u = decodeURIComponent(r.request().url());
    if (u.includes("/rest/v1/branch_menu_items")) return r.fulfill({ json: rows() });
    if (u.includes("/rest/v1/branches")) { n++; const v = pauseFor(n); return v === "old" ? r.fulfill({ status: 400, json: { message: "column does not exist" } }) : r.fulfill({ json: [{ orders_paused_until: v, orders_paused_reason: v ? "Oven down" : null }] }); }
    return r.fulfill({ status: 404, json: {} });
  });
  await p.goto(base + "/menu.html"); await p.waitForSelector(".product-card"); await p.waitForTimeout(400);
  return p;
}

for (const [lang, word] of [["en", "not taking orders"], ["fr", "ne prenons pas"], ["ar", "لا نستقبل"]]) {
  const p = await open(() => until, { lang, cart: cartJson([[MANDI, 1]]) });
  const banner = (await p.locator(".orders-paused").textContent().catch(() => "")) || "";
  ok(banner.includes(word) && /\d/.test(banner) && !banner.includes(".."), `${lang}: a line says ordering is paused and when it reopens ("${banner}")`);
  ok(await p.locator(".product-card").count() === ITEMS.length, `${lang}: the menu stays readable`);
  ok(await p.locator("[data-add]").count() === 0 && await p.locator("[data-options]").count() === 0, `${lang}: no Add button anywhere`);
  ok(await p.locator(".product-tag-out, .sold-out-note").count() === 0, `${lang}: no Sold out badge`);
  await p.evaluate(() => document.getElementById("cartOpen").click());
  ok(await p.locator("#checkoutButton").isDisabled(), `${lang}: the tray cannot start a checkout`);
  ok(((await p.locator("#trayNotice").textContent().catch(() => "")) || "").includes(word), `${lang}: the tray says why`);
  ok(await p.evaluate(() => cart.size) === 1, `${lang}: the guest's tray is kept for later`);
  await p.close();
}

{ // The pause ends while the guest is on the page: coming back to the tab brings ordering back.
  const p = await open((n) => (n === 1 ? until : null));
  ok(await p.locator("[data-add]").count() === 0, "paused on open");
  await p.waitForTimeout(1600);
  await p.evaluate(() => window.dispatchEvent(new Event("focus")));
  await p.waitForFunction(() => document.querySelectorAll("[data-add]").length > 0, null, { timeout: 4000 }).catch(() => {});
  ok(await p.locator(".orders-paused").count() === 0 && await p.locator("[data-add]").count() > 0, "the pause lifts without a reload: Add buttons are back");
  await p.close(); }

{ // A lapsed pause time is not a pause.
  const p = await open(() => new Date(Date.now() - 60e3).toISOString());
  ok(await p.locator(".orders-paused").count() === 0 && await p.locator("[data-add]").count() > 0, "a pause time in the past is ignored");
  await p.close(); }

{ // A database without 0027 refuses the columns: the page keeps taking orders.
  const p = await open(() => "old");
  ok(await p.locator(".orders-paused").count() === 0 && await p.locator("[data-add]").count() > 0, "without 0027 the menu is orderable as before");
  await p.close(); }

{ // 320px Arabic with the pause line: no horizontal overflow.
  const p = await b.newPage({ viewport: { width: 320, height: 844 } }); await p.close();
  const q = await open(() => until, { lang: "ar" }); await q.setViewportSize({ width: 320, height: 844 });
  ok(!(await q.evaluate(() => document.documentElement.scrollWidth > innerWidth)), "320px Arabic: no horizontal overflow");
  await q.close(); }

await b.close(); srv.close();
if (fails) { console.log(fails + " failing"); process.exit(1); } else console.log("all passed");
