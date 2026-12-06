// An unavailable dish on the storefront. Run: node tests/sold-out.browser.mjs
//
// Owner's rule, 2026-11-30 10:20 Toronto: a dish that cannot be ordered is NOT shown to the guest, not
// shown with a "Sold out" label ("this is not clothing"). This replaces the earlier rule that kept a
// sold-out card on screen. A dish that stops being available while it is in the tray leaves the tray
// at once, and the tray names it, so the guest never reaches checkout holding something the kitchen
// cannot make. These checks drive the real render path (the page's own menu document, re-primed
// through menu-source.js), so they prove what a guest would see.
import { createRequire } from "node:module"; import http from "node:http"; import { readFileSync, existsSync } from "node:fs"; import { join, extname } from "node:path";
import { nullConfig } from "./null-config.mjs";
import { cartJson, dishId, HUMMUS, MANDI } from "./helpers/menu.mjs";
const require = createRequire(process.env.NODE_PATH ? join(process.env.NODE_PATH, "x") : import.meta.url); const { chromium } = require("playwright");
const root = new URL("..", import.meta.url).pathname; const T = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".woff": "font/woff", ".json": "application/json" };
const srv = http.createServer((q, r) => { const p = join(root, decodeURIComponent(q.url.split("?")[0])); if (!existsSync(p)) { r.writeHead(404); return r.end(); } r.writeHead(200, { "Content-Type": T[extname(p)] || "application/octet-stream" }); r.end(readFileSync(p)); }).listen(0);
let fails = 0; const ok = (c, m) => { console.log((c ? "ok   " : "FAIL ") + m); if (!c) fails++; };
const b = nullConfig(await chromium.launch()); const _np = b.newPage; b.newPage = async (o) => { const p = await _np(o); await p.route(/\.supabase\.co\//, (r) => r.abort()); return p; }; const base = `http://localhost:${srv.address().port}`;

// Turn one dish off the way the kitchen would, then re-render through the real code path.
const sellOut = (p, slug) => p.evaluate((s) => {
  const dish = window.AZAL_MENU_DOC.items.find((i) => i.slug === s);
  dish.available = false;
  window.AZAL_MENU.prime(window.AZAL_MENU_DOC);
  applyMenu(window.AZAL_MENU.items);
}, slug);

for (const [lang, gone] of [["en", "Not available right now"], ["fr", "Plus disponible"], ["ar", "غير متاح الآن"]]) {
  const p = await b.newPage({ viewport: { width: 390, height: 844 } });
  await p.addInitScript((l) => localStorage.setItem("azal-language", l), lang);
  await p.addInitScript((c) => localStorage.setItem("azal-demo-cart-v1", c), cartJson([[MANDI, 1], [HUMMUS, 2]]));
  await p.goto(base + "/menu.html"); await p.waitForSelector(".product-card");
  const before = await p.locator(".product-card").count();
  await sellOut(p, HUMMUS);
  ok(await p.locator('.product-card[data-slug="hummus"]').count() === 0, `${lang}: the unavailable dish is not shown at all`);
  ok(await p.locator(".product-card").count() === before - 1, `${lang}: exactly one card left the menu`);
  ok(await p.locator(".is-sold-out, .product-tag-out, .sold-out-note").count() === 0, `${lang}: no Sold out badge anywhere`);
  ok(await p.locator('.product-card[data-slug="lamb-mandi"] [data-add]').count() === 1, `${lang}: the other dishes are untouched`);
  ok(await p.evaluate((id) => !cart.has(id) && cart.size === 1, dishId(HUMMUS)), `${lang}: the dish left the tray, the rest stayed`);
  await p.evaluate(() => document.getElementById("cartOpen").click());
  const note = (await p.locator("#coTrayNotice").textContent().catch(() => "")) || "";
  ok(await p.locator("#coTrayNotice").isVisible(), `${lang}: the notice is on the checkout sheet the bag opens`);
  ok(note.includes(gone) && note.includes(await p.evaluate(() => localizedProduct(AZAL_MENU.items.find((i) => i.slug === "hummus")).name)), `${lang}: the tray says which dish left it ("${note}")`);
  ok(await p.locator("#checkoutButton").isEnabled(), `${lang}: the guest can continue with what is left`);
  await p.close();
}

{ // The notice goes once the guest changes the tray, and an empty tray shows none.
  const p = await b.newPage({ viewport: { width: 390, height: 844 } });
  await p.addInitScript((c) => localStorage.setItem("azal-demo-cart-v1", c), cartJson([[MANDI, 1], [HUMMUS, 1]]));
  await p.goto(base + "/menu.html"); await p.waitForSelector(".product-card");
  await sellOut(p, HUMMUS);
  await p.evaluate(() => document.getElementById("cartOpen").click());
  ok(await p.locator("#coTrayNotice").count() === 1, "the notice shows in the sheet");
  await p.click('#coItems [data-delta="1"]');
  ok(await p.locator("#coTrayNotice").count() === 0 && await p.locator("#trayNotice").count() === 0, "changing the order clears it");
  await p.close(); }

{ // Clicking a stale Add button must not put an unavailable dish in the tray.
  const p = await b.newPage({ viewport: { width: 390, height: 844 } });
  await p.goto(base + "/menu.html"); await p.waitForSelector(".product-card");
  await p.evaluate((s) => { window.AZAL_MENU.items.find((i) => i.slug === s).available = false; }, HUMMUS);
  await p.click('.product-card[data-slug="hummus"] [data-add]');
  ok(await p.evaluate(() => cart.size) === 0, "a stale Add button cannot add an unavailable dish");
  await p.close(); }

{ // Sufra for N suggests only dishes that can be ordered.
  const p = await b.newPage({ viewport: { width: 390, height: 844 } });
  await p.goto(base + "/menu.html"); await p.waitForSelector(".product-card");
  await sellOut(p, HUMMUS);
  ok(await p.evaluate((id) => sufraSpread(8).every((l) => l.id !== id) && sufraSpread(8).length > 0, dishId(HUMMUS)), "the group spread leaves out an unavailable dish");
  await p.close(); }

{ // 320px Arabic with a tray notice: no horizontal overflow.
  const p = await b.newPage({ viewport: { width: 320, height: 844 } });
  await p.addInitScript(() => localStorage.setItem("azal-language", "ar"));
  await p.addInitScript((c) => localStorage.setItem("azal-demo-cart-v1", c), cartJson([[MANDI, 1], [HUMMUS, 1]]));
  await p.goto(base + "/menu.html"); await p.waitForSelector(".product-card");
  await sellOut(p, HUMMUS);
  await p.evaluate(() => document.getElementById("cartOpen").click());
  ok(!(await p.evaluate(() => document.documentElement.scrollWidth > innerWidth)), "320px Arabic: no horizontal overflow");
  await p.close(); }

await b.close(); srv.close(); console.log(fails ? `${fails} failed` : "all passed"); process.exit(fails ? 1 : 0);
