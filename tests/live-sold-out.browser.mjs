// The storefront picks up "Sold out today", "Off" and a dish with no branch row from the database WITHOUT
// the guest opening the tray, and does not show any of them (owner's rule, 2026-11-30 10:20 Toronto).
// Run: node tests/live-sold-out.browser.mjs
//
// Owner's live check, 2026-11-30 00:30 Toronto: Yemeni Fahsa was set to Sold out today in management, but
// menu.html kept an active Add button after a reload. menu-source.js already read sold_out_until; script.js
// only asked for it when the tray opened. These checks fail on that code and pass once the page re-reads
// availability on open, on returning to the tab, and every minute.
import { createRequire } from "node:module"; import http from "node:http"; import { readFileSync, existsSync } from "node:fs"; import { join, extname } from "node:path";
import { ITEMS, dishId, cartJson, FAHSA, MANDI, HUMMUS, CHAI } from "./helpers/menu.mjs";
const require = createRequire(process.env.NODE_PATH ? join(process.env.NODE_PATH, "x") : import.meta.url); const { chromium } = require("playwright");
const root = new URL("..", import.meta.url).pathname; const T = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".woff2": "font/woff2", ".json": "application/json" };
const srv = http.createServer((q, r) => { const p = join(root, decodeURIComponent(q.url.split("?")[0])); if (!existsSync(p)) { r.writeHead(404); return r.end(); } r.writeHead(200, { "Content-Type": T[extname(p)] || "application/octet-stream" }); r.end(readFileSync(p)); }).listen(0);
let fails = 0; const ok = (c, m) => { console.log((c ? "ok   " : "FAIL ") + m); if (!c) fails++; };
const b = await chromium.launch(); const base = `http://localhost:${srv.address().port}`;
const future = new Date(Date.now() + 6 * 3600e3).toISOString(), past = new Date(Date.now() - 60e3).toISOString();

async function open(rowsFor, opts = {}) {
  const p = await b.newPage({ viewport: { width: 390, height: 844 } }); const reads = [];
  await p.route("**/supabase-config.js*", (r) => r.fulfill({ contentType: "text/javascript", body: 'window.AZAL_SUPABASE=Object.freeze({url:"https://fake.supabase.co",anonKey:"anon"});' }));
  await p.addInitScript(() => { window.AZAL_MENU_LIVE = true; });
  await p.route("https://fake.supabase.co/**", (r) => {
    const u = decodeURIComponent(r.request().url());
    if (u.includes("/rest/v1/branch_menu_items")) { reads.push(u); const json = rowsFor(reads.length); return opts.delay ? new Promise((res) => setTimeout(res, opts.delay)).then(() => r.fulfill({ json })) : r.fulfill({ json }); }
    return r.fulfill({ status: 404, json: {} });
  });
  if (opts.init) await opts.init(p);
  await p.goto(base + "/menu.html"); await p.waitForSelector(".product-card");
  return { p, reads };
}
const rows = (over, missing = []) => ITEMS.filter((d) => !missing.includes(d.slug)).map((d) => Object.assign({ menu_item_id: d.id, price_cents: d.priceCents, available: true, sold_out_until: null }, over[d.slug] || {}));
const card = (p, slug) => p.locator(`.product-card[data-slug="${slug}"]`);
// want = true: the dish is gone from the menu; false: it is shown.
const settle = (p, slug, want) => p.waitForFunction(([s, w]) => (document.querySelector(`.product-card[data-slug="${s}"]`) === null) === w, [slug, want], { timeout: 4000 }).catch(() => {});
const shown = async (p, slug) => (await card(p, slug).count()) === 1;

{ const { p, reads } = await open(() => rows({ [FAHSA]: { sold_out_until: future }, [MANDI]: { available: false } }));
  await settle(p, FAHSA, true);
  ok(reads.length >= 1 && reads[0].includes("sold_out_until"), "the page reads availability, with sold_out_until, as soon as it opens");
  ok(!(await shown(p, FAHSA)), "Sold out today: the dish is not shown, without opening the tray");
  ok(!(await shown(p, MANDI)), "Off (available = false): not shown either");
  ok(await shown(p, HUMMUS) && await card(p, HUMMUS).locator("[data-add]").count() === 1, "an available dish is shown with its Add button");
  ok(await p.locator(".is-sold-out, .product-tag-out").count() === 0, "no Sold out badge anywhere");
  ok(await p.evaluate(() => document.getElementById("cartDrawer")?.classList.contains("open") !== true), "the tray was never opened");
  await p.close(); }

{ // Production, 2026-11-30 (MUSE-REQUESTS #3): five dishes had no branch row under the id the site sells.
  // The page skipped a missing row and kept the dish orderable, so checkout refused it. A missing row now hides it.
  const { p } = await open(() => rows({}, [MANDI, HUMMUS, CHAI]));
  await settle(p, HUMMUS, true);
  ok(!(await shown(p, MANDI)) && !(await shown(p, HUMMUS)) && !(await shown(p, CHAI)), "a dish the branch has no row for is not shown");
  ok(await shown(p, FAHSA), "dishes that have a row are shown");
  await p.close(); }

{ // No flash: on a deployed page the menu waits for the live read, so a hidden dish never appears, even briefly.
  const { p } = await open(() => rows({ [FAHSA]: { available: false } }), { delay: 700, init: (pg) => pg.addInitScript((s) => {
    window.__seen = false;
    new MutationObserver(() => { if (document.querySelector(`.product-card[data-slug="${s}"]`)) window.__seen = true; }).observe(document, { childList: true, subtree: true });
  }, FAHSA) });
  await p.waitForTimeout(300);
  ok(!(await p.evaluate(() => window.__seen)), "the unavailable dish never appeared while the live read was on its way");
  ok(await p.locator(".product-card").count() === ITEMS.length - 1, "the rest of the menu is shown");
  await p.close(); }

{ // In the tray when it becomes unavailable: it leaves the tray and the tray names it.
  const { p } = await open((n) => n === 1 ? rows({}) : rows({ [HUMMUS]: { available: false } }), { init: (pg) => pg.addInitScript((c) => localStorage.setItem("azal-demo-cart-v1", c), cartJson([[MANDI, 1], [HUMMUS, 1]])) });
  await p.waitForTimeout(1700);
  await p.evaluate(() => window.dispatchEvent(new Event("focus")));
  await settle(p, HUMMUS, true);
  ok(await p.evaluate((id) => !cart.has(id) && cart.size === 1, dishId(HUMMUS)), "the dish left the tray, Lamb Mandi stayed");
  await p.evaluate(() => document.getElementById("cartOpen").click());
  ok(/Hummus/.test(await p.locator("#trayNotice").textContent()), "the tray names the dish that left it");
  await p.close(); }

{ // When checkout is refused, the page re-reads and can name the dish (checkout.js uses AZAL_MENU_RESYNC).
  const { p } = await open((n) => n === 1 ? rows({}) : rows({ [CHAI]: { available: false } }), { init: (pg) => pg.addInitScript((c) => localStorage.setItem("azal-demo-cart-v1", c), cartJson([[CHAI, 2]])) });
  await p.waitForTimeout(300);
  const gone = await p.evaluate(() => window.AZAL_MENU_RESYNC());
  ok(Array.isArray(gone) && gone.length === 1 && gone[0] === "Adeni Chai", "a re-read after a refusal returns the names of the dishes it took out");
  await p.close(); }

{ // The pause lifts while the guest is away: coming back to the tab re-reads it.
  const { p, reads } = await open((n) => n === 1 ? rows({ [FAHSA]: { sold_out_until: future } }) : rows({ [FAHSA]: { sold_out_until: past } }));
  await settle(p, FAHSA, true);
  ok(!(await shown(p, FAHSA)), "paused on open: not shown");
  await p.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
  await settle(p, FAHSA, false);
  ok(reads.length >= 2 && await shown(p, FAHSA) && await card(p, FAHSA).locator("[data-add]").count() === 1, "returning to the tab re-reads it: a lapsed pause brings the dish back with its Add button");
  await p.close(); }

{ // Coming back from another window or app fires only focus (Muse's live check, 2026-11-30): that re-reads too.
  const { p, reads } = await open((n) => n === 1 ? rows({}) : rows({ [FAHSA]: { sold_out_until: future } }));
  await p.waitForTimeout(1700);
  ok(await shown(p, FAHSA), "available on open");
  await p.evaluate(() => window.dispatchEvent(new Event("focus")));
  await settle(p, FAHSA, true);
  ok(reads.length >= 2 && !(await shown(p, FAHSA)), "window focus re-reads at once: the paused dish leaves without a reload");
  await p.close(); }

await b.close(); srv.close();
if (fails) { console.log(fails + " failing"); process.exit(1); } else console.log("all passed");
