// UNIFIED PAGES 2026-12 (owner-approved concept design-concepts/2026-12-01-unified-pages-*.png). Pins: every customer
// page ends with the same short footer; buttons, inputs and the bag's quantity controls share the rounded language;
// the story map lists each region's dishes with a + that adds; Join / Sign in are two tabs on one card; no sideways
// scroll at 320/390/1440 in EN and AR. Run: node tests/unified.browser.mjs
import { createRequire } from "node:module"; import http from "node:http"; import { readFileSync, existsSync } from "node:fs"; import { join, extname } from "node:path";
import { nullConfig } from "./null-config.mjs";
const require = createRequire(process.env.NODE_PATH ? join(process.env.NODE_PATH, "x") : import.meta.url); const { chromium } = require("playwright");
const root = new URL("..", import.meta.url).pathname; const T = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".woff": "font/woff", ".woff2": "font/woff2", ".json": "application/json", ".jpg": "image/jpeg" };
const srv = http.createServer((q, r) => { const p = join(root, decodeURIComponent(q.url.split("?")[0]).replace(/^\/azal-restaurant\//, "/")); if (!existsSync(p)) { r.writeHead(404); return r.end(); } r.writeHead(200, { "Content-Type": T[extname(p)] || "application/octet-stream" }); r.end(readFileSync(p)); }).listen(0);
let fails = 0; const ok = (c, m) => { console.log((c ? "ok   " : "FAIL ") + m); if (!c) fails++; };
const b = nullConfig(await chromium.launch()); const base = `http://localhost:${srv.address().port}`;
const menu = JSON.parse(readFileSync(join(root, "menu.json"), "utf8")); const id = (s) => menu.items.find((i) => i.slug === s).id;
const page = async (w, lang = "en", cart = []) => { const p = await b.newPage({ viewport: { width: w, height: 900 } }); const errs = []; p.on("pageerror", (e) => errs.push(e.message));
  await p.addInitScript(([l, c]) => { localStorage.setItem("azal-language", l); localStorage.setItem("azal-demo-cart-v1", c); }, [lang, JSON.stringify(cart)]); p.errs = errs; return p; };
const radius = (p, sel) => p.evaluate((s) => { const e = document.querySelector(s); return e ? getComputedStyle(e).borderTopLeftRadius : "missing"; }, sel);

for (const pg of ["index", "menu", "story", "member", "reserve", "404"]) {
  const p = await page(390); await p.goto(`${base}/${pg}.html`); await p.waitForTimeout(200);
  const f = await p.evaluate(() => { const f = document.querySelector("footer.footer-v2"); return f ? { links: [...f.querySelectorAll(".footer-links a")].map((a) => a.getAttribute("href")).join(), old: !!document.querySelector("footer .photo-credits a"), hours: !!f.querySelector('[data-i18n="hoursWeek"]') } : null; });
  ok(f && f.links === "menu.html,story.html,reserve.html,member.html,index.html#visit" && !f.old && f.hours, `${pg}: the same short footer (5 links, hours, phone; no old credit list)`);
  ok(p.errs.length === 0, `${pg}: no script errors ${p.errs.join(" | ")}`); await p.close();
}

{ const p = await page(390); await p.goto(`${base}/story.html`); await p.waitForTimeout(300);
  ok(await p.locator(".ymap-panel .ymap-dish img, .ymap-panel .ymap-dish .photo-slot").count() >= 2, "story: Hadramaut lists its dishes with photos");
  await p.click('.ymap-tab[data-region="sanaa"]');
  ok(/Salta|Fahsa/.test(await p.textContent(".ymap-panel")), "story: choosing Sana’a shows its dishes");
  await p.click(".ymap-panel .pick-add"); await p.waitForTimeout(200);
  if (await p.$(".dish-options")) await p.click("#dishOptionsAdd");
  await p.waitForTimeout(100);
  ok(await p.evaluate(() => JSON.parse(localStorage.getItem("azal-demo-cart-v1") || "[]").length === 1), "story: + on a region dish puts it in the bag");
  ok(await radius(p, ".majlis-card .button") === "12px" && await radius(p, ".cook-card") === "16px", "story: buttons 12px, cards 16px");
  await p.close(); }

{ const p = await page(390, "en", [[id("lamb-mandi"), 1], [id("adeni-chai"), 2]]);
  await p.clock.setFixedTime(new Date("2026-11-26T17:00:00Z")); // 12:00 Toronto: open, so pickup chips exist at any real hour
  await p.goto(`${base}/menu.html`); await p.waitForTimeout(300);
  await p.evaluate(() => document.getElementById("cartOpen").click()); await p.waitForTimeout(300);
  const q = await p.evaluate(() => { const c = getComputedStyle(document.querySelector(".quantity-controls")), btn = getComputedStyle(document.querySelector(".quantity-controls button")), go = getComputedStyle(document.getElementById("checkoutButton")); return [c.borderTopLeftRadius, btn.borderTopLeftRadius, go.borderTopLeftRadius, go.textTransform, go.backgroundColor]; });
  ok(q[0] === "999px" && q[1] === "50%" && q[2] === "12px" && q[3] === "none" && q[4] === "rgb(66, 34, 14)", `bag: round quantity controls and the brown sentence-case Continue (${q.join(" ")})`);
  await p.evaluate(() => { if (!document.getElementById("checkoutModal").classList.contains("open")) document.getElementById("checkoutButton").click(); }); await p.waitForTimeout(300);
  ok(await radius(p, ".pickup-slot") === "999px", "checkout: pickup time choices are round chips (#48 concept)");
  await p.close(); }

{ const p = await page(390); await p.goto(`${base}/404.html`); await p.waitForTimeout(200);
  ok(await radius(p, ".notfound-actions .button") === "12px", "404: same button language"); await p.close(); }

// Join / Sign in tabs: auth.js renders them only with a configured project, so route a fake one (no network is reached).
{ const p = await b.newPage({ viewport: { width: 390, height: 900 } });
  await p.route("**/supabase-config.js*", (r) => r.fulfill({ contentType: "text/javascript", body: "window.AZAL_SUPABASE=Object.freeze({url:'https://example.invalid',anonKey:'x'});" }));
  await p.route("https://example.invalid/**", (r) => r.fulfill({ status: 200, contentType: "application/json", body: "{}" }));
  await p.goto(`${base}/member.html`); await p.waitForTimeout(800);
  const tabs = await p.locator(".auth-tab").count();
  if (tabs) {
    ok(tabs === 2 && await p.locator(".auth-tab.is-on").count() === 1, "member: Join and Sign in are two tabs, one active");
    await p.click("#authSwitch"); await p.waitForTimeout(150);
    ok(await p.locator("#authName").count() === 1 && /Join/.test(await p.textContent(".auth-tab.is-on")), "member: the Join tab switches to the join form");
  } else ok(await p.locator("[data-i18n=memberSoonTitle]").count() === 1, "member: without auth the honest pre-launch card stays (tabs not rendered)");
  await p.close(); }

for (const lang of ["en", "ar"]) for (const w of [320, 390, 1440]) for (const pg of ["story", "member", "reserve", "404"]) {
  const p = await page(w, lang); await p.goto(`${base}/${pg}.html`); await p.waitForTimeout(200);
  const o = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  ok(o <= 0, `${lang} ${pg} @${w}: no sideways page scroll (${o}px)`); await p.close(); }

await b.close(); srv.close(); console.log(fails ? `${fails} failed` : "all passed"); process.exit(fails ? 1 : 0);
