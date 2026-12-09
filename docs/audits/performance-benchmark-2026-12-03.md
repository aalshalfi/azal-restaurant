# Performance benchmark — customer pages (2026-12-03)

Report only. Nothing was optimised. This fills the dimension the 2026-12-01 audit left **unscored for lack of measurements**; it supplies the measurements, it does not score them.

## 1. Method (exact, so the numbers can be reproduced)

| Item | Value |
|---|---|
| Source | `origin/main` at `5fac0c5039923e1caad779b56959a3f6fb08e75f` (2026-12-03) |
| Browser | Google Chrome 158.0.8127.88 (system install, headless), driven by `playwright-core` 1.65.2 |
| Runtime | Node.js v26.13.0 |
| Machine | Linux, 2 vCPU (Intel Xeon Platinum 8573C), shared cloud VM, no other load controlled |
| Server | a 30-line Node `http` static server over the repository root, same machine, `localhost` (script in the appendix). Text files (`.html .js .css .svg .json`) are sent `Content-Encoding: gzip` (zlib level 6); fonts and images are sent as stored. `Cache-Control: max-age=600` |
| Pages | `/index.html` (home), `/menu.html`, `/reserve.html`, `/member.html`, `/order.html?o=00000000-0000-0000-0000-000000000000&t=demo` (track) |
| Runs | 5 per page per profile. Every run uses a fresh browser context, HTTP cache disabled (cold). Timings are the **median** of 5; request counts and bytes were identical in all 5 runs (`requestCountsAcrossRuns`). |
| Profiles | **desktop**: 1440×900, no throttling. **mobile**: 390×844, touch, Chrome DevTools network throttle 1.6 Mbit/s down, 750 kbit/s up, 150 ms RTT, CPU throttle 4× (the Lighthouse "slow 4G" numbers) |
| Weight | `Network.loadingFinished.encodedDataLength` per request (bytes on the wire incl. headers) summed over requests to `localhost`; decoded size from Resource Timing `decodedBodySize` |
| Timings | Navigation Timing (TTFB, DOMContentLoaded, load), Paint Timing (FCP), `largest-contentful-paint` and `layout-shift` observers (CLS), and the summed excess over 50 ms of `longtask` entries as a **proxy** for Total Blocking Time (not Lighthouse's exact TBT). Measured until `load` + network idle + 1 s |
| Network isolation | The shipped `supabase-config.js` is replaced by the inert demo config `window.AZAL_SUPABASE={url:null,anonKey:null}` (exactly what the repository's browser tests do), and every non-`localhost` request is aborted and logged. So **no Supabase, Stripe or other backend traffic is included** |

To reproduce: check out the SHA, `npm i playwright-core`, run the appendix script as `NODE_PATH=<dir>/node_modules node bench.mjs <repo> out.json`. (It expects Chrome at `/usr/bin/google-chrome`.)

## 2. What these numbers are NOT (read before using them)

1. **Not the production CDN.** Pages are served from `localhost`, so TTFB (~6 ms) and desktop timings are best case. GitHub Pages' real compression (gzip vs brotli), HTTP/2 behaviour and cache headers were **not measured**; the gzip level here is an assumption.
2. **No backend calls.** On the live site pages talk to Supabase (menu refresh, auth, orders). Those requests and their latency are excluded. The **track** page is measured as the page shell only (a dummy order id, no data): the live tracking view's backend polling is not in these numbers.
3. **One third-party asset was blocked and is not in the weight.** `styles.css` line 1962 loads the home hero photo from `https://images.unsplash.com/photo-1544025162-d76694265947?auto=format&fit=crop&w=1800&q=85`. The home page requested it; in this run it was aborted, so the **home page's real weight and LCP are understated**; its size and its effect on LCP/CLS on the live site are unknown.
4. Throttled **load** times (4–13 s) are dominated by total bytes ÷ 1.6 Mbit/s (see §5); they are a simulation, not field data. There is no real-user data for AZAL.
5. Menu request count differs by viewport (40 desktop vs 31 mobile): `script.js` uses `loading="lazy"` for dish photos, so what loads depends on the viewport. Images below the fold were not scrolled into view, so these are first-load numbers, not whole-menu weight. The cause of the 40 vs 31 difference was not investigated further.
6. The CLS values on Home (0.105 / 0.222) and Menu (0.158 / 0.363) exceed Google's 0.1 "good" threshold in this setup; they are reported as measured, with no diagnosis (not investigated).

## 3. Page weight and request count

Transferred = bytes on the wire. 1 MB = 1,048,576 B.

| Page | Profile | Requests | Transferred | Decoded | Fonts | Images (n) | Scripts (n) | CSS |
|---|---|---|---|---|---|---|---|---|
| Home | desktop and mobile | 21 | 1.77 MB | 2.41 MB | 924 KB | 719 KB (6) | 107 KB (9) | 37 KB |
| Menu | desktop | 40 | 3.85 MB | 4.54 MB | 924 KB | 2.78 MB (22) | 123 KB (12) | 37 KB |
| Menu | mobile | 31 | 2.50 MB | 3.19 MB | 924 KB | 1.42 MB (13) | 123 KB (12) | 37 KB |
| Reserve | desktop and mobile | 19 | 1.13 MB | 1.75 MB | 924 KB | 78 KB (2) | 96 KB (10) | 40 KB (2 files) |
| Member | desktop and mobile | 22 | 1.18 MB | 1.90 MB | 924 KB | 94 KB (3) | 135 KB (13) | 37 KB |
| Track | desktop and mobile | 15 | 779 KB | 1.32 MB | 586 KB (2 fonts) | 54 KB (1) | 85 KB (9) | 37 KB |

Observations (facts from the table and the repository, no recommendation):
- **Fonts are the largest single group on every page** (924 KB in 3 files; 586 KB in 2 on Track), more than all scripts + CSS (≈ 120–180 KB) together. On Reserve, Member and Track fonts are 75–80 % of the transfer.
- Every page loads 9–13 JavaScript files and a shared 182 KB (37 KB gzipped) `styles.css`; `script.js` is 102 KB decoded.
- `azal-logo.svg` is 248 KB decoded (55 KB gzipped), one of the images on each page.
- Track makes all 15 requests even though, without a backend, it shows only a fallback card.
- No request failed (no 4xx/5xx) on any page.

## 4. The five largest assets per page

Transferred bytes (decoded sizes differ by under 1 KB for fonts and images; they are in the JSON the script writes).

| # | Home (both profiles) | Menu (desktop) | Menu (mobile) | Reserve = Member (both) | Track (both) |
|---|---|---|---|---|---|
| 1 | `SourceSerif4Variable-Roman.woff2` 429,299 | `SourceSerif4Variable-Roman.woff2` 429,299 | `SourceSerif4Variable-Roman.woff2` 429,299 | `SourceSerif4Variable-Roman.woff2` 429,299 | `SourceSerif4Variable-Roman.woff2` 429,299 |
| 2 | `SourceSerif4Variable-Italic.woff2` 346,887 | `SourceSerif4Variable-Italic.woff2` 346,887 | `SourceSerif4Variable-Italic.woff2` 346,887 | `SourceSerif4Variable-Italic.woff2` 346,887 | `SourceSans3VF-Upright.woff2` 170,387 |
| 3 | `dishes/lamb-mandi.jpg` 237,914 | `dishes/yemeni-rashoosh-bread.jpg` 224,746 | `dishes/fattoush.jpg` 215,972 | `SourceSans3VF-Upright.woff2` 170,387 | `azal-logo.svg` 55,308 (248 KB decoded) |
| 4 | `SourceSans3VF-Upright.woff2` 170,387 | `dishes/fattoush.jpg` 215,972 | `SourceSans3VF-Upright.woff2` 170,387 | `azal-logo.svg` 55,308 (248 KB decoded) | `styles.css` 38,202 (182 KB decoded) |
| 5 | `dishes/fahsa.jpg` 169,726 | `dishes/shakshuka.jpg` 208,528 | `dishes/mulukhiyah.jpg` 165,662 | `styles.css` 38,202 (182 KB decoded) | `script.js` 34,398 (102 KB decoded) |

Largest files in the repository's published assets, for context (on disk, not tied to a page load): `assets/fonts/SourceSerif4Variable-Roman.woff2` 429,100 B; `…-Italic.woff2` 346,688 B; `assets/dishes/family-lamb-mandi.jpg` 299,465 B; `assets/dishes/chicken-mandi.jpg` 270,800 B. (`assets/fonts/src/amiri/Amiri-Regular.ttf`, 431,116 B, is a source file no page loads.)

## 5. Load timings (median of 5, milliseconds)

| Page | Profile | TTFB | FCP | LCP | DOMContentLoaded | load | long-task excess (TBT proxy) | CLS |
|---|---|---|---|---|---|---|---|---|
| Home | desktop | 7 | 224 | 224 | 202 | 206 | 0 | 0.105 |
| Home | mobile (throttled) | 157 | 1620 | 1620 | 2438 | 9601 | 40 | 0.222 |
| Menu | desktop | 7 | 184 | 320 | 199 | 250 | 0 | 0.158 |
| Menu | mobile (throttled) | 157 | 1636 | 7436 | 2866 | 13469 | 73 | 0.363 |
| Reserve | desktop | 6 | 156 | 156 | 159 | 167 | 0 | 0.000 |
| Reserve | mobile (throttled) | 156 | 1596 | 1596 | 2440 | 6274 | 2 | 0.001 |
| Member | desktop | 7 | 208 | 208 | 185 | 187 | 0 | 0.001 |
| Member | mobile (throttled) | 156 | 1620 | 1620 | 3144 | 6551 | 26 | 0.032 |
| Track | desktop | 6 | 132 | 132 | 129 | 130 | 0 | 0.000 |
| Track | mobile (throttled) | 156 | 1536 | 1968 | 1956 | 4332 | 2 | 0.000 |

Spread: across the 5 runs, mobile `load` varied by at most 45 ms per page (Home 9584–9609 ms, Menu 13452–13495 ms) because the throttle is deterministic; desktop `load` varied 120–270 ms and is the noisy column (shared VM). Throttled load times track bytes: Home 1.77 MB ≈ 9.3 s at 1.6 Mbit/s, Menu (mobile) 2.50 MB ≈ 13 s.

What the table shows: on the throttled mobile profile **first paint is ~1.5–1.6 s on all pages** (fonts are preloaded on Home and Menu via `rel="preload"` for `SourceSans3VF-Upright` and `SourceSerif4Variable-Roman`), but **Menu's LCP is 7.4 s**, i.e. the largest visible element on Menu is an image that arrives late. Home's 224 ms / 1.6 s LCP excludes the blocked Unsplash hero (§2.3). Script execution cost is small (long-task excess ≤ 73 ms even at 4× CPU slowdown).

## 6. Inputs for scoring the audit's Performance dimension

Not a score — the facts a scorer would weigh:
- Weight is modest for pages without photos (Reserve/Member ≈ 1.1–1.2 MB, almost all of it fonts), heavy for Menu (2.5 MB mobile / 3.85 MB desktop first load) and unknown for Home (external hero not measured).
- Three web fonts = 924 KB (WOFF2, not further compressible by transfer encoding). Arabic text uses `assets/fonts/Amiri-Arabic.woff`, which no page requested in these English-language runs; **Arabic and French pages were not measured**.
- Mobile LCP on Menu (7.4 s throttled) and CLS on Home/Menu (> 0.1) are the measured figures outside common "good" thresholds.
- Not measured: real CDN, real Supabase latency, Arabic/French pages, authenticated member views, kitchen/admin pages, repeat visits (warm cache), and the home hero image.

## Appendix — benchmark script (`bench.mjs`)

```js
// Reproducible page-weight and load benchmark for the AZAL customer pages (see the report's "Method").
// Usage: NODE_PATH=<dir with playwright-core> node bench.mjs <repo dir> <out.json>
import http from "node:http";
import zlib from "node:zlib";
import { readFileSync, existsSync, writeFileSync, statSync } from "node:fs";
import { join, extname } from "node:path";
import { createRequire } from "node:module";
const require = createRequire(join(process.env.NODE_PATH || ".", "x"));
const { chromium } = require("playwright-core");

const repo = process.argv[2], outFile = process.argv[3];
const RUNS = 5;
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".woff": "font/woff", ".woff2": "font/woff2", ".json": "application/json", ".jpg": "image/jpeg", ".png": "image/png" };
const COMPRESSIBLE = new Set([".html", ".js", ".css", ".svg", ".json"]);

const server = http.createServer((q, r) => {
  const rel = decodeURIComponent(q.url.split("?")[0]);
  const p = join(repo, rel === "/" ? "index.html" : rel);
  if (!existsSync(p) || !statSync(p).isFile()) { r.writeHead(404); return r.end(); }
  const ext = extname(p); const body = readFileSync(p); const h = { "Content-Type": TYPES[ext] || "application/octet-stream", "Cache-Control": "max-age=600" };
  if (COMPRESSIBLE.has(ext)) { h["Content-Encoding"] = "gzip"; h["Vary"] = "Accept-Encoding"; return r.writeHead(200, h), r.end(zlib.gzipSync(body, { level: 6 })); }
  r.writeHead(200, h); r.end(body);
}).listen(0);
const base = `http://localhost:${server.address().port}`;

const PAGES = [
  ["home", "/index.html"], ["menu", "/menu.html"], ["reserve", "/reserve.html"], ["member", "/member.html"],
  ["track", "/order.html?o=00000000-0000-0000-0000-000000000000&t=demo"],
];
const PROFILES = {
  "desktop-unthrottled": { viewport: { width: 1440, height: 900 }, net: null, cpu: 1 },
  "mobile-slow4g-cpu4x": { viewport: { width: 390, height: 844 }, isMobile: true, net: { latency: 150, downloadThroughput: 1.6e6 / 8, uploadThroughput: 750e3 / 8 }, cpu: 4 },
};
const median = (a) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[Math.floor(s.length / 2)] : null; };

async function one(browser, prof, url) {
  const ctx = await browser.newContext({ viewport: prof.viewport, isMobile: !!prof.isMobile, serviceWorkers: "block" });
  const page = await ctx.newPage();
  // No outbound traffic: the shipped config is replaced by the inert demo config, exactly as the repository's browser tests do.
  const external = [];
  await page.route("**/supabase-config.js*", (r) => r.fulfill({ contentType: "text/javascript", body: "window.AZAL_SUPABASE=Object.freeze({url:null,anonKey:null});" }));
  await page.route((u) => u.hostname !== "localhost", (r) => { external.push(r.request().url()); r.abort(); });
  const cdp = await ctx.newCDPSession(page);
  await cdp.send("Network.enable"); await cdp.send("Network.setCacheDisabled", { cacheDisabled: true });
  if (prof.net) await cdp.send("Network.emulateNetworkConditions", { offline: false, ...prof.net });
  if (prof.cpu > 1) await cdp.send("Emulation.setCPUThrottlingRate", { rate: prof.cpu });
  const reqs = new Map();
  cdp.on("Network.requestWillBeSent", (e) => reqs.set(e.requestId, { url: e.request.url, type: e.type }));
  cdp.on("Network.responseReceived", (e) => { const r = reqs.get(e.requestId); if (r) { r.status = e.response.status; r.mime = e.response.mimeType; } });
  cdp.on("Network.loadingFinished", (e) => { const r = reqs.get(e.requestId); if (r) r.wire = e.encodedDataLength; });
  await page.addInitScript(() => {
    window.__m = { lcp: 0, cls: 0, longMs: 0 };
    new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__m.lcp = e.startTime; }).observe({ type: "largest-contentful-paint", buffered: true });
    new PerformanceObserver((l) => { for (const e of l.getEntries()) if (!e.hadRecentInput) window.__m.cls += e.value; }).observe({ type: "layout-shift", buffered: true });
    new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__m.longMs += Math.max(0, e.duration - 50); }).observe({ type: "longtask", buffered: true });
  });
  await page.goto(base + url, { waitUntil: "load" });
  await page.waitForLoadState("networkidle").catch(() => {});
  await page.waitForTimeout(1000);
  const t = await page.evaluate(() => {
    const n = performance.getEntriesByType("navigation")[0]; const fcp = performance.getEntriesByName("first-contentful-paint")[0];
    return { ttfb: n.responseStart, dcl: n.domContentLoadedEventEnd, load: n.loadEventEnd, fcp: fcp ? fcp.startTime : null, lcp: window.__m.lcp, cls: window.__m.cls, tbtProxy: window.__m.longMs };
  });
  const list = [...reqs.values()].filter((r) => r.url.startsWith(base));
  const sizes = await page.evaluate(() => Object.fromEntries(performance.getEntriesByType("resource").concat(performance.getEntriesByType("navigation")).map((e) => [e.name, e.decodedBodySize])));
  for (const r of list) r.decoded = sizes[r.url] ?? null;
  await ctx.close();
  return { t, list, external: [...new Set(external)] };
}

const browser = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--no-sandbox"] });
const version = browser.version();
const result = { chrome: version, playwrightCore: require("playwright-core/package.json").version, node: process.version, runs: RUNS, pages: {} };
for (const [pname, url] of PAGES) {
  result.pages[pname] = { url, profiles: {} };
  for (const [prn, prof] of Object.entries(PROFILES)) {
    const runs = []; for (let i = 0; i < RUNS; i++) runs.push(await one(browser, prof, url));
    const first = runs[0];
    const m = (k) => median(runs.map((r) => r.t[k]).filter((v) => v != null));
    const wire = first.list.reduce((s, r) => s + (r.wire || 0), 0);
    const decoded = first.list.reduce((s, r) => s + (r.decoded || 0), 0);
    const byType = {}; for (const r of first.list) { const k = r.type; byType[k] = byType[k] || { n: 0, wire: 0 }; byType[k].n++; byType[k].wire += r.wire || 0; }
    const top5 = [...first.list].sort((a, b) => (b.wire || 0) - (a.wire || 0)).slice(0, 5).map((r) => ({ url: r.url.replace(base, ""), type: r.type, wire: r.wire, decoded: r.decoded }));
    result.pages[pname].profiles[prn] = {
      requests: first.list.length, requestCountsAcrossRuns: runs.map((r) => r.list.length), wireBytes: wire, decodedBytes: decoded, byType, top5,
      timingsMsMedian: { ttfb: m("ttfb"), fcp: m("fcp"), lcp: m("lcp"), dcl: m("dcl"), load: m("load"), tbtProxy: m("tbtProxy"), cls: m("cls") },
      timingsMsAll: { load: runs.map((r) => Math.round(r.t.load)), lcp: runs.map((r) => Math.round(r.t.lcp)) },
      blockedExternal: first.external, failed: first.list.filter((r) => r.status >= 400).map((r) => `${r.status} ${r.url.replace(base, "")}`),
    };
  }
}
await browser.close(); server.close();
writeFileSync(outFile, JSON.stringify(result, null, 1));
console.log("done", outFile);
```
