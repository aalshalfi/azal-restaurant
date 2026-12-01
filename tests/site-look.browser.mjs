// SITE LOOK 2026-12 (owner-approved concept design-concepts/2026-12-01-website-*.png). Pins:
// home hero has two actions and today's hours; Start here picks render from the menu with a + that opens the
// dish sheet (or adds a plain dish); the sheet shows the photo slot, description, segmented size and a quantity
// that adds that many; a photo that fails to load becomes the plate placeholder; on a wide menu page the bag is
// an always-open panel that screen readers can reach; no sideways scroll at 320/390/1440 in EN and AR.
// Run: node tests/site-look.browser.mjs
import { createRequire } from "node:module"; import http from "node:http"; import { readFileSync, existsSync } from "node:fs"; import { join, extname } from "node:path";
import { nullConfig } from "./null-config.mjs";
const require = createRequire(process.env.NODE_PATH ? join(process.env.NODE_PATH, "x") : import.meta.url); const { chromium } = require("playwright");
const root = new URL("..", import.meta.url).pathname; const T = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".woff": "font/woff", ".woff2": "font/woff2", ".json": "application/json" };
const srv = http.createServer((q, r) => { const p = join(root, decodeURIComponent(q.url.split("?")[0])); if (!existsSync(p)) { r.writeHead(404); return r.end(); } r.writeHead(200, { "Content-Type": T[extname(p)] || "application/octet-stream" }); r.end(readFileSync(p)); }).listen(0);
let fails = 0; const ok = (c, m) => { console.log((c ? "ok   " : "FAIL ") + m); if (!c) fails++; };
const b = nullConfig(await chromium.launch()); const base = `http://localhost:${srv.address().port}`;
const page = async (w, lang = "en") => { const p = await b.newPage({ viewport: { width: w, height: 900 } }); const errs = []; p.on("pageerror", (e) => errs.push(e.message));
  await p.route(/^https:\/\/(images\.unsplash\.com|commons\.wikimedia\.org|upload\.wikimedia\.org)\//, (r) => r.abort()); // offline photos: the fallback must hold
  await p.addInitScript((l) => { localStorage.setItem("azal-language", l); localStorage.removeItem("azal-demo-cart-v1"); }, lang);
  p.errs = errs; return p; };
const cartQty = (p) => p.evaluate(() => JSON.parse(localStorage.getItem("azal-demo-cart-v1") || "[]").reduce((s, x) => s + x[1], 0));

{ const p = await page(390); await p.route(/\/assets\/dishes\/lamb-mandi\.jpg/, (r) => r.abort()); // one dish photo fails: the fallback must hold
  await p.goto(`${base}/index.html`); await p.waitForTimeout(300);
  const h = await p.evaluate(() => ({ btns: [...document.querySelectorAll(".hero-v2 .hero-actions a.button")].map((a) => a.getAttribute("href")), hours: document.getElementById("heroHours"), picks: document.querySelectorAll("#homePicks .pick-card").length, broken: [...document.querySelectorAll("#homePicks img")].filter((i) => i.complete && i.naturalWidth === 0).length, slots: document.querySelectorAll("#homePicks .photo-slot").length }));
  ok(h.btns.join() === "menu.html,reserve.html", "hero: Order pickup → menu, Book a table → reserve");
  ok(await p.evaluate(() => { const e = document.getElementById("heroHours"); return !e.hidden && /Hours today · ⁦\d/.test(e.textContent); }), "hero: today's hours shown, as one left-to-right run");
  ok(h.picks >= 2 && h.picks <= 4, `Start here: ${h.picks} picks from the menu`);
  ok(h.broken === 0 && h.slots >= 1 && await p.locator("#homePicks img").count() + h.slots === h.picks, `a photo that fails to load becomes the plate placeholder (no broken-image icon); the others show the restaurant's photo (${h.slots} placeholder of ${h.picks})`);
  // A dish with options opens the sheet; quantity 2 adds two.
  // Lamb Mandi: its size is the required single choice.
  const mandiId = JSON.parse(readFileSync(join(root, "menu.json"), "utf8")).items.find((x) => x.slug === "lamb-mandi").id;
  await p.click(`#homePicks .pick-add[data-pick="${mandiId}"]`); await p.waitForSelector(".dish-options");
  const s = await p.evaluate(() => ({ media: !!document.querySelector(".dish-options-media .photo-slot, .dish-options-media img"), desc: document.querySelector(".dish-options-desc").textContent.length > 10, seg: !!document.querySelector(".dish-options-group.is-segments"), add: document.getElementById("dishOptionsAdd").textContent }));
  ok(s.media && s.desc, "sheet: photo slot and description above the choices");
  ok(s.seg, "sheet: a required single choice reads as segments");
  const before = s.add; await p.click(".dish-options-qtybox [data-qty='1']");
  const after = await p.textContent("#dishOptionsAdd");
  const n = (t) => Number(t.replace(/[^\d.]/g, "").replace(/^\./, ""));
  ok(Math.abs(n(after) - 2 * n(before)) < 0.011, `sheet: price follows quantity (${before} → ${after})`);
  await p.click("#dishOptionsAdd"); await p.waitForTimeout(100);
  ok(await cartQty(p) === 2, "sheet: quantity 2 puts two in the bag");
  ok(!(await p.$(".dish-options")), "sheet closes after adding");
  ok(p.errs.length === 0, "home: no script errors " + p.errs.join(" | "));
  await p.close(); }

{ const p = await page(1440); await p.goto(`${base}/menu.html`); await p.waitForTimeout(300);
  const m = await p.evaluate(() => { const d = document.getElementById("cartDrawer"), r = d.getBoundingClientRect(), main = document.querySelector("main").getBoundingClientRect(); return { aria: d.getAttribute("aria-hidden"), w: Math.round(r.width), right: Math.round(r.right), vw: innerWidth, overlap: main.right > r.left + 1 }; });
  ok(m.aria === "false" && m.w === 340 && m.right === m.vw && !m.overlap, `menu @1440: bag is an open 340px panel at the edge, not hidden from screen readers, menu not under it (${JSON.stringify(m)})`);
  await p.close(); }
{ const p = await page(1024); await p.goto(`${base}/menu.html`); await p.waitForTimeout(300);
  ok(await p.evaluate(() => document.getElementById("cartDrawer").getAttribute("aria-hidden") === "true"), "menu @1024: bag stays a drawer, hidden until opened");
  await p.close(); }

for (const lang of ["en", "ar"]) for (const w of [320, 390, 1440]) for (const pg of ["index", "menu"]) {
  const p = await page(w, lang); await p.goto(`${base}/${pg}.html`); await p.waitForTimeout(250);
  const o = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  ok(o <= 0, `${lang} ${pg} @${w}: no sideways page scroll (${o}px)`); await p.close(); }

await b.close(); srv.close(); console.log(fails ? `${fails} failed` : "all passed"); process.exit(fails ? 1 : 0);
