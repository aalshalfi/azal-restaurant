// The storefront picks up "Sold out today" and "Off" from the database WITHOUT the guest opening the tray.
// Run: node tests/live-sold-out.browser.mjs
//
// Owner's live check, 2026-11-30 00:30 Toronto: Yemeni Fahsa was set to Sold out today in management, but
// menu.html kept an active Add button after a reload. menu-source.js already read sold_out_until; script.js
// only asked for it when the tray opened. These checks fail on that code and pass once the page re-reads
// availability on open, on returning to the tab, and every minute.
import { createRequire } from "node:module"; import http from "node:http"; import { readFileSync, existsSync } from "node:fs"; import { join, extname } from "node:path";
import { ITEMS, dishId, FAHSA, MANDI } from "./helpers/menu.mjs";
const require = createRequire(process.env.NODE_PATH ? join(process.env.NODE_PATH, "x") : import.meta.url); const { chromium } = require("playwright");
const root = new URL("..", import.meta.url).pathname; const T = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".woff2": "font/woff2", ".json": "application/json" };
const srv = http.createServer((q, r) => { const p = join(root, decodeURIComponent(q.url.split("?")[0])); if (!existsSync(p)) { r.writeHead(404); return r.end(); } r.writeHead(200, { "Content-Type": T[extname(p)] || "application/octet-stream" }); r.end(readFileSync(p)); }).listen(0);
let fails = 0; const ok = (c, m) => { console.log((c ? "ok   " : "FAIL ") + m); if (!c) fails++; };
const b = await chromium.launch(); const base = `http://localhost:${srv.address().port}`;
const future = new Date(Date.now() + 6 * 3600e3).toISOString(), past = new Date(Date.now() - 60e3).toISOString();

async function open(rowsFor) {
  const p = await b.newPage({ viewport: { width: 390, height: 844 } }); const reads = [];
  await p.route("**/supabase-config.js*", (r) => r.fulfill({ contentType: "text/javascript", body: 'window.AZAL_SUPABASE=Object.freeze({url:"https://fake.supabase.co",anonKey:"anon"});' }));
  await p.addInitScript(() => { window.AZAL_MENU_LIVE = true; });
  await p.route("https://fake.supabase.co/**", (r) => {
    const u = decodeURIComponent(r.request().url());
    if (u.includes("/rest/v1/branch_menu_items")) { reads.push(u); return r.fulfill({ json: rowsFor(reads.length) }); }
    return r.fulfill({ status: 404, json: {} });
  });
  await p.goto(base + "/menu.html"); await p.waitForSelector(".product-card");
  return { p, reads };
}
const rows = (over) => ITEMS.map((d) => Object.assign({ menu_item_id: d.id, price_cents: d.priceCents, available: true, sold_out_until: null }, over[d.slug] || {}));
const card = (p, slug) => p.locator(`.product-card[data-slug="${slug}"]`);
const settle = (p, slug, want) => p.waitForFunction(([s, w]) => document.querySelector(`.product-card[data-slug="${s}"]`)?.classList.contains("is-sold-out") === w, [slug, want], { timeout: 4000 }).catch(() => {});

{ const { p, reads } = await open(() => rows({ [FAHSA]: { sold_out_until: future }, [MANDI]: { available: false } }));
  await settle(p, FAHSA, true);
  ok(reads.length >= 1 && reads[0].includes("sold_out_until"), "the page reads availability, with sold_out_until, as soon as it opens");
  ok((await card(p, FAHSA).getAttribute("class")).includes("is-sold-out") && /Sold out/.test(await card(p, FAHSA).textContent()), "Sold out today shows on the card without opening the tray");
  ok(await card(p, FAHSA).locator("[data-add]").count() === 0, "and its Add button is gone");
  ok((await card(p, MANDI).getAttribute("class")).includes("is-sold-out"), "Off (available = false) shows as sold out too");
  ok(await p.evaluate(() => document.getElementById("cartDrawer")?.classList.contains("open") !== true), "the tray was never opened");
  await p.close(); }

{ // The pause lifts while the guest is away: coming back to the tab re-reads it.
  const { p, reads } = await open((n) => n === 1 ? rows({ [FAHSA]: { sold_out_until: future } }) : rows({ [FAHSA]: { sold_out_until: past } }));
  await settle(p, FAHSA, true);
  ok((await card(p, FAHSA).getAttribute("class")).includes("is-sold-out"), "paused on open");
  await p.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
  await settle(p, FAHSA, false);
  ok(reads.length >= 2 && !(await card(p, FAHSA).getAttribute("class")).includes("is-sold-out") && await card(p, FAHSA).locator("[data-add]").count() === 1, "returning to the tab re-reads it: a lapsed pause brings the Add button back");
  await p.close(); }

{ // Coming back from another window or app fires only focus (Muse's live check, 2026-11-30): that re-reads too.
  const { p, reads } = await open((n) => n === 1 ? rows({}) : rows({ [FAHSA]: { sold_out_until: future } }));
  await p.waitForTimeout(1700);
  ok(!(await card(p, FAHSA).getAttribute("class")).includes("is-sold-out"), "available on open");
  await p.evaluate(() => window.dispatchEvent(new Event("focus")));
  await settle(p, FAHSA, true);
  ok(reads.length >= 2 && (await card(p, FAHSA).getAttribute("class")).includes("is-sold-out"), "window focus re-reads at once: the pause shows without a reload");
  await p.close(); }

await b.close(); srv.close();
if (fails) { console.log(fails + " failing"); process.exit(1); } else console.log("all passed");
