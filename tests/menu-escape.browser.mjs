// Dish text from the database is shown as text, never run. Run: node tests/menu-escape.browser.mjs
//
// The menu lives in the database and staff can edit it. The storefront paints dish names, descriptions,
// stories, badges, pronunciations, slugs and photo paths through innerHTML in three places: the menu grid,
// the cart drawer and the Sufra-for-N spread. Before escHtml() a dish named `<img src=x onerror=…>` ran its
// script in every guest's browser. This suite poisons every one of those fields and checks that nothing runs,
// nothing new appears in the DOM, and the guest reads the characters literally. Without the fix it fails.
import { createRequire } from "node:module"; import http from "node:http"; import { readFileSync, existsSync } from "node:fs"; import { join, extname } from "node:path";
import { nullConfig } from "./null-config.mjs";
const require = createRequire(process.env.NODE_PATH ? join(process.env.NODE_PATH, "x") : import.meta.url); const { chromium } = require("playwright");
const root = new URL("..", import.meta.url).pathname; const T = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".woff": "font/woff", ".json": "application/json" };
const srv = http.createServer((q, r) => { const p = join(root, decodeURIComponent(q.url.split("?")[0])); if (!existsSync(p)) { r.writeHead(404); return r.end(); } r.writeHead(200, { "Content-Type": T[extname(p)] || "application/octet-stream" }); r.end(readFileSync(p)); }).listen(0);
let fails = 0; const ok = (c, m) => { console.log((c ? "ok   " : "FAIL ") + m); if (!c) fails++; };
const b = nullConfig(await chromium.launch()); const _np = b.newPage; b.newPage = async (o) => { const p = await _np(o); await p.route(/\.supabase\.co\//, (r) => r.abort()); return p; }; const base = `http://localhost:${srv.address().port}`;

// One payload per kind of injection: an element with an event handler, and an attribute break-out.
const TAG = `<img src=x data-xss onerror="window.__xss=(window.__xss||0)+1">`;
const ATTR = `" data-xss onmouseover="window.__xss=1" x="`;
const poison = (p) => p.evaluate(({ TAG, ATTR }) => {
  const all = (s) => ({ en: s, fr: s, ar: s });
  const doc = window.AZAL_MENU_DOC;
  doc.items.forEach((d, i) => {
    d.name = all(TAG + "Dish" + i + ATTR);
    d.description = all(TAG + "desc" + ATTR);
    d.story = all(TAG + "story" + ATTR);
    d.badge = all(TAG + "badge" + ATTR);
    d.say = all(TAG + "say" + ATTR);
  });
  doc.items[0].slug = "x" + ATTR;
  doc.items[1].image = "javascript:window.__xss=1";
  doc.categories.forEach((c) => { c.name = all(TAG + "cat" + ATTR); });
  window.AZAL_MENU.prime(doc);
  applyMenu(window.AZAL_MENU.items);
}, { TAG, ATTR });

for (const lang of ["en", "fr", "ar"]) {
  const p = await b.newPage({ viewport: { width: 390, height: 844 } });
  await p.addInitScript((l) => localStorage.setItem("azal-language", l), lang);
  await p.goto(base + "/menu.html"); await p.waitForSelector(".product-card");
  const goodSrc = await p.locator(".product-card img").nth(2).getAttribute("src");
  await poison(p);
  // Put every dish in the tray and open it, then build a spread for 4: all three renderers have now run.
  await p.evaluate(() => { for (const i of window.AZAL_MENU.items) if (i.available !== false) cart.set(i.id, 1); renderCart(); document.getElementById("cartOpen").click(); });
  await p.evaluate(() => { document.getElementById("sufraN").open = true; document.querySelector('[data-sfn-size="4"]').click(); });
  await p.waitForTimeout(300); // give any injected onerror the chance to fire
  ok(await p.evaluate(() => window.__xss === undefined), `${lang}: no injected script ran`);
  ok(await p.locator("[data-xss]").count() === 0, `${lang}: no injected element or attribute reached the DOM`);
  const cards = await p.locator(".product-card").count();
  ok(cards === await p.evaluate(() => window.AZAL_MENU.items.length), `${lang}: every dish still renders (${cards} cards)`);
  ok((await p.locator(".product-card h3").first().textContent()).startsWith("<img src=x"), `${lang}: the menu shows the name's characters literally`);
  ok((await p.locator("#cartItems .cart-row strong").first().textContent()).startsWith("<img src=x"), `${lang}: so does the cart`);
  ok((await p.locator("#sfnList .sfn-name").first().textContent()).startsWith("<img src=x"), `${lang}: so does the Sufra spread`);
  ok(await p.locator(".product-card").first().getAttribute("data-slug") === "x" + ATTR, `${lang}: a slug that tries to break out of its attribute stays inside it`);
  ok(await p.locator(".product-card img").nth(1).getAttribute("src") === "", `${lang}: a javascript: photo URL is dropped`);
  ok(await p.locator(".product-card img").nth(2).getAttribute("src") === goodSrc && goodSrc, `${lang}: an ordinary photo path is kept (${goodSrc})`);
  ok(await p.evaluate(() => cart.size) > 0 && await p.locator("#cartItems [data-change]").count() > 0, `${lang}: the cart's +/- buttons still carry their dish ids`);
  await p.close();
}

{ // An ordinary menu is unchanged: an apostrophe and an ampersand read as themselves, once.
  const p = await b.newPage({ viewport: { width: 390, height: 844 } });
  await p.goto(base + "/menu.html"); await p.waitForSelector(".product-card");
  await p.evaluate(() => { const d = window.AZAL_MENU_DOC.items[0]; d.name = { en: "Tom & Jerry's mandi", fr: "x", ar: "x" }; window.AZAL_MENU.prime(window.AZAL_MENU_DOC); applyMenu(window.AZAL_MENU.items); });
  ok(await p.locator(".product-card h3").first().textContent() === "Tom & Jerry's mandi", "plain punctuation is not double-escaped");
  ok(await p.locator(".product-card img").first().getAttribute("alt") === "Tom & Jerry's mandi", "and the photo's alt text reads the same");
  await p.close(); }

await b.close(); srv.close(); console.log(fails ? `${fails} failed` : "all passed"); process.exit(fails ? 1 : 0);
