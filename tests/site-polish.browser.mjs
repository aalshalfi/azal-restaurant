// Pre-launch polish (owner-approved concepts docs/design-concepts/2026-12-09-polish-*.png). Run: node tests/site-polish.browser.mjs
// 1. The mobile menu is a sheet that covers the page (the old dropdown let the page read as part of the menu).
// 2. No "Preview" wording on the guest pages.  3. Visit: address and map card only once the owner's address is set.
import { createRequire } from "node:module"; import http from "node:http"; import { readFileSync, existsSync, readdirSync } from "node:fs"; import { join, extname } from "node:path";
import { nullConfig } from "./null-config.mjs";
const require = createRequire(process.env.NODE_PATH ? join(process.env.NODE_PATH, "x") : import.meta.url); const { chromium } = require("playwright");
const root = new URL("..", import.meta.url).pathname; const T = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".woff": "font/woff", ".woff2": "font/woff2", ".jpg": "image/jpeg", ".json": "application/json" };
const srv = http.createServer((q, r) => { const p = join(root, decodeURIComponent(q.url.split("?")[0])); if (!existsSync(p)) { r.writeHead(404); return r.end(); } r.writeHead(200, { "Content-Type": T[extname(p)] || "application/octet-stream" }); r.end(readFileSync(p)); }).listen(0);
let fails = 0; const ok = (c, m) => { console.log((c ? "ok   " : "FAIL ") + m); if (!c) fails++; };
const b = nullConfig(await chromium.launch()); const _np = b.newPage; b.newPage = async (o) => { const p = await _np(o); await p.route(/\.supabase\.co\/|unsplash\.com/, (r) => r.abort()); return p; };
const base = `http://localhost:${srv.address().port}`;
const errors = [];
const open = async (page, w, h, lang) => {
  const p = await b.newPage({ viewport: { width: w, height: h } });
  p.on("pageerror", (e) => errors.push(e.message));
  if (lang) await p.addInitScript((l) => localStorage.setItem("azal-language", l), lang);
  await p.goto(base + "/" + page); await p.waitForTimeout(400); return p;
};

// 1. Mobile menu sheet
for (const lang of ["en", "ar"]) {
  const p = await open("index.html", 390, 844, lang);
  await p.evaluate(() => scrollTo(0, 900)); await p.waitForTimeout(200);
  await p.click(".menu-toggle");
  const st = await p.evaluate(() => { const n = document.querySelector(".nav"), r = n.getBoundingClientRect(), cs = getComputedStyle(n);
    return { top: r.top, bottom: r.bottom, w: r.width, bg: cs.backgroundColor, pos: cs.position, locked: getComputedStyle(document.body).overflow, exp: document.querySelector(".menu-toggle").getAttribute("aria-expanded") }; });
  ok(st.pos === "fixed" && Math.round(st.top) === 64 && Math.round(st.bottom) === 844 && Math.round(st.w) === 390, `${lang}: the open menu covers the screen under the header (${Math.round(st.top)}–${Math.round(st.bottom)}, ${Math.round(st.w)} wide)`);
  ok(st.bg === "rgb(248, 241, 231)", `${lang}: the sheet is solid ivory (${st.bg})`);
  ok(st.locked === "hidden" && st.exp === "true", `${lang}: the page behind does not scroll; the toggle says expanded`);
  ok(await p.evaluate(() => { const e = document.elementFromPoint(195, 700); return !!(e && e.closest(".nav")); }), `${lang}: nothing of the page shows through below the links`);
  const foot = await p.evaluate(() => { const f = document.querySelector(".nav .nav-foot"); return f && { vis: getComputedStyle(f).display !== "none", hours: document.getElementById("navHours").textContent, order: f.querySelector(".nav-order").getAttribute("href"), tel: f.querySelector(".nav-phone").getAttribute("href") }; });
  // Published hours (script.js, MENU-DATA.md): Mon–Fri open 11:00, Sat and Sun 12:00, Toronto time; a fixed "11" failed every weekend.
  const opens = ["Sat", "Sun"].includes(new Intl.DateTimeFormat("en-US", { timeZone: "America/Toronto", weekday: "short" }).format(new Date())) ? /12/ : /11/;
  ok(foot && foot.vis && opens.test(foot.hours) && foot.order === "menu.html" && foot.tel === "tel:+13439996199", `${lang}: hours, phone and Order pickup sit at the foot (${foot && foot.hours})`);
  await p.keyboard.press("Escape");
  ok(await p.evaluate(() => !document.querySelector(".nav").classList.contains("open") && getComputedStyle(document.body).overflow !== "hidden"), `${lang}: Escape closes it and the page scrolls again`);
  await p.click(".menu-toggle"); await p.click('.nav a[href="story.html"]').catch(() => {}); await p.waitForURL(/story\.html/);
  ok(true, `${lang}: a link in the sheet navigates`);
  await p.close();
}
{ const p = await open("index.html", 1280, 800);
  ok(await p.evaluate(() => !document.querySelector(".nav-foot") && getComputedStyle(document.querySelector(".nav")).position !== "fixed"), "desktop: the header nav is unchanged (no sheet foot)");
  await p.close(); }

// 2. No preview wording on any guest page, in any language
for (const lang of ["en", "fr", "ar"]) for (const page of ["index.html", "menu.html", "story.html", "reserve.html", "member.html", "404.html"]) {
  const p = await open(page, 390, 844, lang);
  const txt = await p.evaluate(() => document.body.innerText);
  ok(!/Preview site|DISHES AND PRICES ARE EXAMPLES|Site en aperçu|موقع معاينة|معاينة · الأطباق/i.test(txt), `${lang} ${page}: no preview wording`);
  await p.close();
}
ok(!readdirSync(root).filter((f) => f.endsWith(".html")).some((f) => /Preview site|dishes and prices are examples/i.test(readFileSync(join(root, f), "utf8"))), "no page's markup or meta description says Preview");

// 3. Visit: hidden until the owner's address is set; then address, Directions and Call
{ const p = await open("index.html", 390, 844);
  ok(await p.evaluate(() => document.getElementById("visitAddress").hidden && document.querySelector(".visit-card").hidden && /posted here once confirmed/.test(document.querySelector("#visit").innerText)), "no address yet: the honest 'address will be posted' line, no map card");
  await p.evaluate(() => { window.azalAddress = () => "TEST ADDRESS, Orléans ON"; renderVisit(); });
  const v = await p.evaluate(() => ({ addr: document.getElementById("visitAddress").textContent, card: !document.querySelector(".visit-card").hidden, dir: document.getElementById("visitDirections").href, text: document.querySelector("#visit").innerText }));
  ok(v.addr === "TEST ADDRESS, Orléans ON" && v.card && !/posted here once confirmed/.test(v.text), "with an address: it shows, the map card appears and the 'posted later' line goes");
  ok(v.dir === "https://www.google.com/maps/dir/?api=1&destination=TEST%20ADDRESS%2C%20Orl%C3%A9ans%20ON", "Directions opens maps to that exact address");
  await p.click("#languageToggle").catch(() => p.click("[data-lang-quick]"));
  ok(await p.evaluate(() => !/adresse sera publiée/.test(document.querySelector("#visit").innerText) && !document.getElementById("visitAddress").hidden), "a language switch keeps the address state");
  await p.close(); }

ok(errors.length === 0, "no page errors" + (errors.length ? ": " + errors.join(" | ") : ""));
await b.close(); srv.close(); console.log(fails ? `${fails} failed` : "all passed"); process.exit(fails ? 1 : 0);
