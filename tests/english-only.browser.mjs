// LNG-FREEZE (owner, 2026-12-09): French and Arabic are frozen, not deleted. On every guest and staff page the
// language buttons are hidden and the page is English, even for a guest who chose French or Arabic before; that saved
// choice is left untouched so it returns on unfreeze. The FR/AR catalogues must still exist in script.js.
// Pages here open WITHOUT window.AZAL_LANGUAGES_OPEN (unlike nullConfig), i.e. exactly as the live site.
// Run: node tests/english-only.browser.mjs
import { createRequire } from "node:module"; import http from "node:http"; import { readFileSync, existsSync } from "node:fs"; import { join, extname } from "node:path";
const require = createRequire(process.env.NODE_PATH ? join(process.env.NODE_PATH, "x") : import.meta.url); const { chromium } = require("playwright");
const root = new URL("..", import.meta.url).pathname; const T = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".json": "application/json" };
const srv = http.createServer((q, r) => { const p = join(root, decodeURIComponent(q.url.split("?")[0]).replace(/^\/azal-restaurant\//, "/")); if (!existsSync(p)) { r.writeHead(404); return r.end(); } r.writeHead(200, { "Content-Type": T[extname(p)] || "application/octet-stream" }); r.end(readFileSync(p)); }).listen(0);
let fails = 0; const ok = (c, m) => { console.log((c ? "ok   " : "FAIL ") + m); if (!c) fails++; };
const b = await chromium.launch(); const base = `http://localhost:${srv.address().port}`;
const PAGES = ["index", "menu", "member", "reserve", "story", "404", "staff", "order"];
for (const saved of [null, "fr", "ar"]) for (const pg of PAGES) for (const w of [390, 1280]) {
  const ctx = await b.newContext({ viewport: { width: w, height: 800 } });
  await ctx.route("**/supabase-config.js*", (r) => r.fulfill({ contentType: "text/javascript", body: "window.AZAL_SUPABASE=Object.freeze({url:null,anonKey:null});" }));
  await ctx.route(/^https?:\/\/(?!localhost)/, (r) => r.abort());
  if (saved) await ctx.addInitScript((v) => { try { if (!sessionStorage.getItem("seeded")) { localStorage.setItem("azal-language", v); sessionStorage.setItem("seeded", "1"); } } catch {} }, saved);
  const p = await ctx.newPage();
  await p.goto(`${base}/${pg}.html`, { waitUntil: "load" }); await p.waitForTimeout(250);
  const r = await p.evaluate(() => ({
    lang: document.documentElement.lang, dir: document.documentElement.dir,
    visible: [...document.querySelectorAll("#languageToggle,[data-lang-quick]")].filter((e) => { const s = getComputedStyle(e); const b = e.getBoundingClientRect(); return s.display !== "none" && s.visibility !== "hidden" && b.width > 0 && b.height > 0; }).length,
    buttons: document.querySelectorAll("#languageToggle,[data-lang-quick]").length,
    stored: localStorage.getItem("azal-language"),
  }));
  const tag = `${pg} @${w} saved=${saved || "none"}`;
  ok(r.buttons > 0, `${tag}: page still carries its language button (kept for unfreeze)`);
  ok(r.visible === 0, `${tag}: no language button is visible`);
  ok(r.lang === "en" && r.dir === "ltr", `${tag}: page is English, left-to-right (got ${r.lang}/${r.dir})`);
  ok(r.stored === saved, `${tag}: saved choice untouched (got ${r.stored})`);
  await ctx.close();
}
// Frozen, not deleted: the FR and AR catalogues are still in the code.
const js = readFileSync(join(root, "script.js"), "utf8");
ok(/\bfr\s*:\s*\{/.test(js) && /\bar\s*:\s*\{/.test(js), "script.js still carries the fr and ar catalogues");
ok(/const LANGS_FROZEN=/.test(js), "one switch (LANGS_FROZEN) controls the freeze");
await b.close(); srv.close();
console.log(fails ? `\n${fails} failure(s)` : "\nall english-only checks passed"); process.exit(fails ? 1 : 0);
