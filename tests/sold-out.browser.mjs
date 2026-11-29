// Sold Out on the storefront. Run: node tests/sold-out.browser.mjs
//
// The owner's requirement is that a dish that has run out is SHOWN as sold out, not hidden: a guest
// who saw it yesterday should be able to tell it is sold out today rather than wonder whether it is
// gone. These checks drive the real render path — the page's own menu document, re-primed through
// menu-source.js — so they prove what a guest would see, not what a fixture says.
import { createRequire } from "node:module"; import http from "node:http"; import { readFileSync, existsSync } from "node:fs"; import { join, extname } from "node:path";
import { nullConfig } from "./null-config.mjs";
import { cartJson, dishId, HUMMUS, MANDI } from "./helpers/menu.mjs";
const require = createRequire(process.env.NODE_PATH ? join(process.env.NODE_PATH, "x") : import.meta.url); const { chromium } = require("playwright");
const root = new URL("..", import.meta.url).pathname; const T = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".woff": "font/woff", ".json": "application/json" };
const srv = http.createServer((q, r) => { const p = join(root, decodeURIComponent(q.url.split("?")[0])); if (!existsSync(p)) { r.writeHead(404); return r.end(); } r.writeHead(200, { "Content-Type": T[extname(p)] || "application/octet-stream" }); r.end(readFileSync(p)); }).listen(0);
let fails = 0; const ok = (c, m) => { console.log((c ? "ok   " : "FAIL ") + m); if (!c) fails++; };
const b = nullConfig(await chromium.launch()); const _np = b.newPage; b.newPage = async (o) => { const p = await _np(o); await p.route(/\.supabase\.co\//, (r) => r.abort()); return p; }; const base = `http://localhost:${srv.address().port}`;

// Turn one dish Sold Out the way the kitchen would, then re-render through the real code path.
const sellOut = (p, slug) => p.evaluate((s) => {
  const dish = window.AZAL_MENU_DOC.items.find((i) => i.slug === s);
  dish.available = false;
  window.AZAL_MENU.prime(window.AZAL_MENU_DOC);
  applyMenu(window.AZAL_MENU.items);
}, slug);

for (const [lang, label] of [["en", "Sold out"], ["fr", "Épuisé"], ["ar", "نفد"]]) {
  const p = await b.newPage({ viewport: { width: 390, height: 844 } });
  await p.addInitScript((l) => localStorage.setItem("azal-language", l), lang);
  await p.goto(base + "/menu.html"); await p.waitForSelector(".product-card");
  const before = await p.locator(".product-card").count();
  await sellOut(p, HUMMUS);
  const card = p.locator('.product-card[data-slug="hummus"]');
  ok(await p.locator(".product-card").count() === before, `${lang}: the dish stays on the menu, it is not hidden`);
  ok((await card.getAttribute("class")).includes("is-sold-out"), `${lang}: the card is marked sold out`);
  ok((await card.textContent()).includes(label), `${lang}: the guest is told "${label}" in their own language`);
  ok(await card.locator("[data-add]").count() === 0, `${lang}: the Add button is gone, so a sold-out dish cannot be ordered`);
  ok(await p.locator('.product-card[data-slug="lamb-mandi"] [data-add]').count() === 1, `${lang}: the other dishes are untouched`);
  await p.close();
}

{ // A dish that sells out while it is already in the tray: the tray is kept, the checkout is refused
  // with a reason rather than failing later at the server.
  const p = await b.newPage({ viewport: { width: 390, height: 844 } });
  await p.addInitScript((c) => localStorage.setItem("azal-demo-cart-v1", c), cartJson([[MANDI, 1], [HUMMUS, 1]]));
  await p.goto(base + "/menu.html"); await p.waitForSelector(".product-card");
  await p.evaluate(() => document.getElementById("cartOpen").click());
  ok(await p.locator("#checkoutButton").isEnabled(), "a tray of available dishes can start a checkout");
  await sellOut(p, HUMMUS);
  ok(await p.evaluate(() => cart.size) === 2, "the guest's tray is kept, not silently emptied");
  ok(await p.locator("#checkoutButton").isDisabled(), "the checkout is refused while a sold-out dish is in the tray");
  ok(/sold out/i.test(await p.locator("#checkoutButton").getAttribute("title") || ""), "and the button says why");
  await p.evaluate((id) => { cart.delete(id); renderCart(); }, dishId(HUMMUS));
  ok(await p.locator("#checkoutButton").isEnabled(), "removing it lets the guest continue");
  await p.close(); }

{ // Clicking a sold-out dish must not put it in the tray, even if a stale card is still on screen.
  const p = await b.newPage({ viewport: { width: 390, height: 844 } });
  await p.goto(base + "/menu.html"); await p.waitForSelector(".product-card");
  await p.evaluate((s) => {
    // Mark the dish unavailable IN PLACE and do not re-render, which is exactly what a guest whose
    // page is a few seconds stale is looking at: the Add button is still on screen. Mutating the
    // item object rather than re-priming is what makes the page see it without a repaint.
    window.AZAL_MENU.items.find((i) => i.slug === s).available = false;
  }, HUMMUS);
  await p.click('.product-card[data-slug="hummus"] [data-add]');
  ok(await p.evaluate(() => cart.size) === 0, "a stale Add button cannot add a sold-out dish");
  await p.close(); }

{ // 320px, the narrowest phone: a sold-out card must not break the grid.
  const p = await b.newPage({ viewport: { width: 320, height: 844 } });
  await p.addInitScript(() => localStorage.setItem("azal-language", "ar"));
  await p.goto(base + "/menu.html"); await p.waitForSelector(".product-card");
  await sellOut(p, HUMMUS);
  ok(!(await p.evaluate(() => document.documentElement.scrollWidth > innerWidth)), "320px Arabic: a sold-out card causes no horizontal overflow");
  await p.close(); }

await b.close(); srv.close(); console.log(fails ? `${fails} failed` : "all passed"); process.exit(fails ? 1 : 0);
