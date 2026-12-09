// The full menu page (owner-approved concept 2026-12-01). Run: node tests/menu-full.browser.mjs
// 45 real dishes in 7 sections, a section bar that jumps rather than filters, compact rows with the restaurant's
// own photos (a placeholder where none exists), "from" prices on sized dishes, and no stock photo anywhere. SHOTS=dir writes screenshots for review.
import { createRequire } from "node:module"; import http from "node:http"; import { readFileSync, existsSync } from "node:fs"; import { join, extname } from "node:path";
import { nullConfig } from "./null-config.mjs";
const require = createRequire(process.env.NODE_PATH ? join(process.env.NODE_PATH, "x") : import.meta.url); const { chromium } = require("playwright");
const root = new URL("..", import.meta.url).pathname; const T = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".woff": "font/woff", ".woff2": "font/woff2", ".jpg": "image/jpeg" };
const srv = http.createServer((q, r) => { const p = join(root, decodeURIComponent(q.url.split("?")[0])); if (!existsSync(p)) { r.writeHead(404); return r.end(); } r.writeHead(200, { "Content-Type": T[extname(p)] || "application/octet-stream" }); r.end(readFileSync(p)); }).listen(0);
let fails = 0; const ok = (c, m) => { console.log((c ? "ok   " : "FAIL ") + m); if (!c) fails++; };
const SHOTS = process.env.SHOTS || ""; const shot = async (p, name) => { if (SHOTS) await p.screenshot({ path: `${SHOTS}/${name}.png` }); };
const menu = JSON.parse(readFileSync(join(root, "menu.json"), "utf8"));
const b = nullConfig(await chromium.launch()); const _np = b.newPage; b.newPage = async (o) => { const p = await _np(o); await p.route(/\.supabase\.co\//, (r) => r.abort()); return p; };
const base = `http://localhost:${srv.address().port}`;
const errors = [];
const open = async (w, h, lang) => {
  const p = await b.newPage({ viewport: { width: w, height: h } });
  p.on("pageerror", (e) => errors.push(e.message));
  if (lang) await p.addInitScript((l) => localStorage.setItem("azal-language", l), lang);
  await p.goto(base + "/menu.html"); await p.waitForSelector(".menu-group"); return p;
};

{ const p = await open(390, 844);
  ok(await p.locator("#productGrid .product-card").count() === 45, "all 45 dishes render");
  const sections = await p.$$eval(".menu-group", (g) => g.map((x) => x.dataset.section));
  ok(JSON.stringify(sections) === JSON.stringify(menu.categories.map((c) => c.slug)), "seven sections in the menu's own order: " + sections.join(","));
  const tabs = await p.$$eval("#categoryTabs button", (bs) => bs.map((x) => x.dataset.category));
  ok(JSON.stringify(tabs) === JSON.stringify(sections), "the section bar lists the same seven sections");
  const srcs = await p.$$eval("#productGrid img", (im) => im.map((x) => x.getAttribute("src")));
  ok(srcs.length === 38 && srcs.every((u) => /^assets\/dishes\/[a-z0-9-]+\.jpg$/.test(u)), `38 dishes show the restaurant's own photo from assets/dishes/, none from another host (${srcs.length})`);
  // Polish 2026-12-09 (owner-approved concept): a dish without a photo is a text-only row with its + beside the price;
  // only the Special Offers card keeps a quiet tile (no words) so the offers row stays even.
  const textOnly = await p.$$eval(".product-card.no-photo", (e) => e.map((x) => x.dataset.slug).sort());
  ok(JSON.stringify(textOnly) === JSON.stringify(["adeni-chai", "ayran-yogurt-drink", "knafeh", "shrimp-mandi-burrito", "soft-drinks", "tuna-salta"]), "six dishes without a photo are text-only rows: " + textOnly.join(", "));
  ok(await p.$$eval(".product-card.no-photo", (e) => e.every((c) => !c.querySelector(".product-image") && c.querySelector(".product-bottom .dish-add"))), "a text-only row has no photo box and its + sits on the price line");
  const soon = await p.$$eval(".dish-photo-soon", (e) => e.map((x) => x.closest(".product-card").dataset.slug).sort());
  ok(JSON.stringify(soon) === JSON.stringify(["chicken-mandi-special-deal"]), "only the offer card without a photo keeps a tile: " + soon.join(", "));
  ok(await p.$eval('.product-card[data-slug="chicken-mandi-special-deal"] .dish-photo-soon-text', (x) => x.getBoundingClientRect().width <= 1), "the offer tile shows no 'Photo coming soon' words");
  ok(!(await p.evaluate(() => [...document.querySelectorAll("#productGrid .product-card")].some((c) => c.getBoundingClientRect().right > innerWidth + 1 && !c.closest(".menu-group-offers")))), "no text-only row runs off the screen");
  ok(await p.evaluate(async () => { const im = [...document.querySelectorAll("#productGrid img")].slice(0, 6); await Promise.all(im.map((x) => x.decode().catch(() => {}))); return im.every((x) => x.naturalWidth === 1200); }), "the photos load (1200 px originals)");
  const mandi = await p.locator('.product-card[data-slug="chicken-mandi"]').textContent();
  ok(/from\s*\$15\.55/.test(mandi) && /quarter · half · whole/.test(mandi), "Chicken Mandi reads 'from $15.55 · quarter · half · whole'");
  const family = await p.locator('.product-card[data-slug="family-lamb-mandi"]').textContent();
  ok(/Feeds 2–6/.test(family) && /from\s*\$65\.95/.test(family), "Family Lamb Mandi carries 'Feeds 2–6' from its own size names");
  const deal = await p.locator('.product-card[data-slug="lamb-mandi-special-deal"]').textContent();
  ok(/\$14\.95/.test(deal) && !/from\s*\$/.test(deal) && /Drink included/.test(deal), "Special Deal: $14.95, no 'from', 'Drink included'");
  const hummus = await p.locator('.product-card[data-slug="hummus"]').textContent();
  ok(/\$8\.35/.test(hummus) && !/from\s*\$/.test(hummus), "Hummus: plain $8.35");
  ok(!(await p.evaluate(() => document.documentElement.scrollWidth > innerWidth)), "390px: no horizontal page scroll");
  await shot(p, "menu-mobile-top");
  await p.click('#categoryTabs button[data-category="desserts"]'); await p.waitForTimeout(1200);
  const top = await p.evaluate(() => document.getElementById("sec-desserts").getBoundingClientRect().top);
  ok(top > 60 && top < 240, `the bar jumps to Desserts (section top at ${Math.round(top)}px, under the sticky bar)`);
  ok(await p.locator("#productGrid .product-card").count() === 45, "jumping does not filter the menu");
  ok(await p.locator('#categoryTabs button[data-category="desserts"]').getAttribute("aria-pressed") === "true", "Desserts is marked in the bar");
  await shot(p, "menu-mobile-desserts");
  await p.fill("#menuSearch", "burrito"); await p.waitForTimeout(100);
  ok(await p.locator("#productGrid .product-card").count() === 3 && await p.locator(".menu-group").count() === 1, "search 'burrito' finds the three burritos in one section");
  await p.fill("#menuSearch", ""); await p.waitForTimeout(100);
  ok(await p.locator("#productGrid .product-card").count() === 45, "clearing the search brings back the whole menu");
  await p.click('.product-card[data-slug="hummus"] .dish-add'); await p.waitForTimeout(150);
  ok(await p.evaluate(() => cart.size) === 1, "+ on a dish with no options adds it");
  ok(await p.locator('.product-card[data-slug="hummus"][data-in-bag]').count() === 1, "the dish shows it is in the bag");
  await p.close(); }

{ const p = await open(390, 844);
  await p.click('.product-card[data-slug="chicken-mandi"] .dish-add'); await p.waitForTimeout(200);
  ok(await p.locator("#dishOptions").count() === 0 && await p.evaluate(() => cart.size) === 1, "+ on Chicken Mandi adds the menu version (Quarter) in one tap, as before");
  await p.click('.product-card[data-slug="chicken-mandi"] h3'); await p.waitForTimeout(400);
  const sheet = await p.evaluate(() => { const d = document.querySelector(".dish-options[role=dialog]"); return d ? d.textContent : ""; });
  ok(/Quarter/.test(sheet) && /Half/.test(sheet) && /Whole/.test(sheet), "tapping the dish opens its choices (Quarter / Half / Whole)");
  await shot(p, "menu-mobile-dish"); await p.close(); }

{ const p = await open(1440, 1000);
  const rail = await p.evaluate(() => { const r = document.getElementById("categoryTabs").getBoundingClientRect(); return { x: r.left, w: r.width }; });
  ok(rail.x < 120 && rail.w > 150 && rail.w < 260, `desktop: section rail on the left (${Math.round(rail.x)}px, ${Math.round(rail.w)}px wide)`);
  const cols = await p.evaluate(() => getComputedStyle(document.querySelector('#sec-appetizers .menu-rows')).gridTemplateColumns.split(" ").length);
  ok(cols === 2, "desktop: dishes in two columns");
  ok(!(await p.evaluate(() => document.documentElement.scrollWidth > innerWidth)), "1440px: no horizontal page scroll");
  await shot(p, "menu-desktop"); await p.close(); }

{ const p = await open(320, 800, "ar");
  ok(await p.evaluate(() => document.documentElement.dir) === "rtl", "Arabic: page is right to left");
  ok(/مندي/.test(await p.locator('.product-card[data-slug="chicken-mandi"]').textContent()), "Arabic: dish names in Arabic");
  ok(!(await p.evaluate(() => document.documentElement.scrollWidth > innerWidth)), "Arabic at 320px: no horizontal page scroll");
  await shot(p, "menu-mobile-ar"); await p.close(); }

{ const p = await open(390, 844, "fr");
  ok(/à partir de/.test(await p.locator('.product-card[data-slug="chicken-mandi"]').textContent()), "French: 'à partir de'");
  await p.close(); }

ok(errors.length === 0, "no page errors" + (errors.length ? ": " + errors.join(" | ") : ""));
await b.close(); srv.close(); console.log(fails ? `${fails} failed` : "all passed"); process.exit(fails ? 1 : 0);
