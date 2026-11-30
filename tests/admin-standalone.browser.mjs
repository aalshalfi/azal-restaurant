// Phase 1a (study 2026-11-30): the management area is its own tool. FAKE Supabase.
// No public nav, cart, checkout or footer on admin.html; its own header follows the page language; the canvas uses
// the desktop width; branches are shown by name. Run: node tests/admin-standalone.browser.mjs
import { createRequire } from "node:module"; import http from "node:http"; import { readFileSync, existsSync } from "node:fs"; import { join, extname } from "node:path";
import { nullConfig } from "./null-config.mjs";
const require = createRequire(process.env.NODE_PATH ? join(process.env.NODE_PATH, "x") : import.meta.url); const { chromium } = require("playwright");
const root = new URL("..", import.meta.url).pathname; const T = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".woff": "font/woff", ".woff2": "font/woff2" };
const srv = http.createServer((q, r) => { const p = join(root, decodeURIComponent(q.url.split("?")[0])); if (!existsSync(p)) { r.writeHead(404); return r.end(); } r.writeHead(200, { "Content-Type": T[extname(p)] || "application/octet-stream" }); r.end(readFileSync(p)); }).listen(0);
let fails = 0; const ok = (c, m) => { console.log((c ? "ok   " : "FAIL ") + m); if (!c) fails++; };
const b = nullConfig(await chromium.launch()); const base = `http://localhost:${srv.address().port}`;
async function open(w, lang = "en") {
  const p = await b.newPage({ viewport: { width: w, height: 900 } }); const errs = []; p.on("pageerror", (e) => errs.push(e.message));
  await p.route("**/supabase-config.js*", (r) => r.fulfill({ contentType: "text/javascript", body: 'window.AZAL_SUPABASE=Object.freeze({url:"https://fake.supabase.co",anonKey:"anon"});' }));
  await p.route("https://fake.supabase.co/**", (r) => {
    const u = decodeURIComponent(r.request().url());
    if (u.includes("/rpc/azal_is_admin")) return r.fulfill({ json: true });
    if (u.includes("/rest/v1/user_roles")) return r.fulfill({ json: [{ role: "admin" }] });
    if (u.includes("/rest/v1/staff_branch_access")) return r.fulfill({ json: [] });
    if (u.includes("/rest/v1/orders")) return r.fulfill({ json: [{ id: "1", order_code: 123456, branch_slug: "new-york", fulfilment_status: "placed", payment_status: "paid", total_cents: 2824, placed_at: new Date().toISOString() }] });
    if (u.includes("/rpc/azal_admin_customer_directory_page")) return r.fulfill({ json: { rows: [], total: 0, limit: 50, offset: 0 } });
    if (u.includes("/rpc/azal_admin_team_list")) return r.fulfill({ json: { branches: [], members: [], invites: [], orders_accounts: [] } });
    if (u.includes("/rpc/azal_admin_audit_recent")) return r.fulfill({ json: [] });
    if (u.includes("/rest/v1/memberships")) return r.fulfill({ json: [], headers: { "content-range": "0-0/0", "access-control-expose-headers": "content-range" } });
    if (u.includes("/rest/v1/profiles")) return r.fulfill({ json: [] });
    return r.fulfill({ status: 404, json: {} });
  });
  await p.addInitScript((l) => { localStorage.setItem("azal-language", l); localStorage.setItem("azal-auth-v1", JSON.stringify({ access_token: "T", refresh_token: "R", expires_at: 4e12, user: { id: "u1", email: "owner@example.invalid" } })); }, lang);
  await p.goto(`${base}/admin.html`); await p.waitForFunction(() => /Today|Aujourd|اليوم/.test(document.getElementById("adminRoot").textContent), null, { timeout: 5000 }).catch(() => {});
  return { p, errs };
}
{ const { p, errs } = await open(1440);
  ok(await p.locator("#cartOpen, #cartDrawer, #checkoutModal, #primary-navigation, footer.footer").count() === 0, "no public nav, cart, checkout or footer on the management page");
  ok(await p.locator(".admin-header .admin-header-label").textContent() === "Management" && await p.locator(".admin-header a.admin-header-site").getAttribute("href") === "index.html", "own header: Management label and a View site link");
  const w = await p.evaluate(() => document.querySelector(".admin-shell-content").getBoundingClientRect().width);
  ok(w > 700, "desktop canvas is wide (content " + Math.round(w) + "px at 1440, was about 456px)");
  ok(/New York: 1 orders today/.test(await p.textContent("#adminRoot")), "branch shown by name (new-york -> New York), not by slug");
  ok(await p.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), "no horizontal scroll at 1440");
  ok(errs.length === 0, "no script errors without the cart/checkout markup: " + errs.join(" | "));
  await p.close(); }
{ const { p } = await open(390, "fr");
  ok(await p.locator(".admin-header-site").textContent() === "View site" && await p.locator("[data-lang-quick]").count() === 0, "management is English only: saved FR still shows View site, and there is no language switch");
  ok(await p.evaluate(() => document.documentElement.scrollWidth <= 390), "no horizontal scroll at 390");
  await p.close(); }
await b.close(); srv.close();
if (fails) { console.log(fails + " failing"); process.exit(1); } else console.log("all passed");
