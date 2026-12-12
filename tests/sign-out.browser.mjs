// T-01 / F-OWN-19 / Journey J9: sign-out on every authenticated surface. FAKE Supabase.
// admin.html and staff.html show identity + a labelled sign-out (EN/FR/AR); clicking it calls the server logout,
// removes the local session key, drops the page's data, and lands on member.html signed out; a later visit to the
// shell shows the signed-out state. The member page's own sign-out is verified in the same pass.
// Run: node tests/sign-out.browser.mjs
import { createRequire } from "node:module"; import http from "node:http"; import { readFileSync, existsSync } from "node:fs"; import { join, extname } from "node:path";
import { nullConfig } from "./null-config.mjs";
const require = createRequire(process.env.NODE_PATH ? join(process.env.NODE_PATH, "x") : import.meta.url); const { chromium } = require("playwright");
const root = new URL("..", import.meta.url).pathname; const T = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".woff": "font/woff", ".woff2": "font/woff2" };
const srv = http.createServer((q, r) => { const p = join(root, decodeURIComponent(q.url.split("?")[0])); if (!existsSync(p)) { r.writeHead(404); return r.end(); } r.writeHead(200, { "Content-Type": T[extname(p)] || "application/octet-stream" }); r.end(readFileSync(p)); }).listen(0);
let fails = 0; const ok = (c, m) => { console.log((c ? "ok   " : "FAIL ") + m); if (!c) fails++; };
const b = nullConfig(await chromium.launch()); const base = `http://localhost:${srv.address().port}`;
const KEY = "azal-auth-v1";

async function ctxFor(role, lang = "en", w = 390) {
  const ctx = await b.newContext({ viewport: { width: w, height: 900 } }); const sent = [];
  await ctx.route("**/supabase-config.js*", (r) => r.fulfill({ contentType: "text/javascript", body: 'window.AZAL_SUPABASE=Object.freeze({url:"https://fake.supabase.co",anonKey:"anon"});' }));
  await ctx.route("https://fake.supabase.co/**", (r) => {
    const u = decodeURIComponent(r.request().url()); sent.push(u);
    if (u.includes("/auth/v1/logout")) return r.fulfill({ status: 204, body: "" });
    if (u.includes("/rpc/azal_is_admin")) return r.fulfill({ json: role === "admin" });
    if (u.includes("/rpc/azal_staff_my_branches")) return r.fulfill({ json: role === "staff" ? ["ottawa"] : [] });
    if (u.includes("/rpc/azal_staff_can_access")) return r.fulfill({ json: role === "admin" || role === "staff" });
    if (u.includes("/rest/v1/user_roles")) return r.fulfill({ json: role === "customer" ? [] : [{ role }] });
    if (u.includes("/rest/v1/staff_branch_access")) return r.fulfill({ json: [] });
    if (u.includes("/rest/v1/orders")) return r.fulfill({ json: role === "customer" ? [] : [{ id: "abc12300-0000-4000-8000-000000000001", branch_slug: "ottawa", fulfilment_status: "placed", payment_status: "paid", total_cents: 2824, pickup_slot: "2026-11-27T22:30:00Z", order_items: [{ quantity: 1, item_name_en_snapshot: "Lamb Mandi" }], guest_name: "Guest" }] });
    if (u.includes("/rest/v1/memberships")) return r.fulfill({ json: [{ status: "active" }], headers: { "content-range": "0-0/3", "access-control-expose-headers": "content-range" } });
    if (u.includes("/rest/v1/profiles")) return r.fulfill({ json: [{ id: "u1", display_name: "Owner", phone: null }] });
    if (u.includes("/rest/v1/points_ledger")) return r.fulfill({ json: [] });
    if (u.includes("claim_guest_points")) return r.fulfill({ json: { points_added: 0 } });
    return r.fulfill({ status: 404, json: {} });
  });
  await ctx.addInitScript(([l, k]) => { /* FR/AR frozen on the live site, kept in code (2026-12-09) */ window.AZAL_LANGUAGES_OPEN = true; localStorage.setItem("azal-language", l); if (!sessionStorage.getItem("seeded")) { sessionStorage.setItem("seeded", "1"); localStorage.setItem(k, JSON.stringify({ access_token: "T", refresh_token: "R", expires_at: 4e12, user: { id: "u1", email: "info@example.invalid" } })); } }, [lang, KEY]);
  return { ctx, sent };
}

for (const [pg, role, btn, data] of [["admin", "admin", "#adminSignOut", /Collected sales today/], ["staff", "staff", "#staffSignOut", /Lamb Mandi/]]) {
  const { ctx, sent } = await ctxFor(role); const p = await ctx.newPage();
  await p.goto(`${base}/${pg}.html`); await p.waitForTimeout(600);
  if (pg === "staff") {
    const profile = p.locator("header.site-header details.staff-profile > summary");
    ok(await profile.isVisible() && /info@example\.invalid/.test(await profile.getAttribute("aria-label")), "staff: identity is behind the header profile control");
    ok(!(await p.locator(btn).isVisible()) && await p.locator("main #staffSignOut, main .staff-profile").count() === 0, "staff: Sign out is hidden until the header profile opens, and there is no copy in the main content");
    await profile.click();
  } else { // admin concept 2026-11-30: who is signed in, and Sign out, live behind the round badge in the header
    const badge = p.locator("header.admin-header #adminMe");
    ok(await badge.isVisible() && /info@example\.invalid/.test(await badge.getAttribute("aria-label")), "admin: identity is behind the header badge");
    ok(!(await p.locator(btn).isVisible()) && await p.locator("main #adminSignOut").count() === 0, "admin: Sign out is hidden until the badge opens, and there is no copy in the main content");
    await badge.click();
  }
  ok(await p.locator(btn).isVisible() && /Sign out/.test(await p.textContent(btn)) && /info@example\.invalid/.test(await p.textContent(pg === "staff" ? ".staff-profile-panel" : ".admin-me-pop")), `${pg}: identity line and a labelled Sign out control`);
  ok(data.test(await p.textContent("main")), `${pg}: shows its data before signing out`);
  await p.click(btn); await p.waitForURL(/member\.html(#signin)?$/, { timeout: 5000 }).catch(() => {});
  ok(/member\.html(#signin)?$/.test(p.url()), `${pg}: sign-out lands on the member page`);
  ok(sent.some((u) => u.includes("/auth/v1/logout")), `${pg}: the server session is ended (logout call)`);
  if (pg === "staff") ok(sent.some((u) => u.includes("/auth/v1/logout?scope=local")), "staff: Sign out ends this device's session only (scope=local), not the account's other devices");
  ok(await p.evaluate((k) => localStorage.getItem(k) === null, KEY), `${pg}: the local session key is gone`);
  await p.waitForTimeout(400);
  ok(await p.locator("#authForm").count() === 1, `${pg}: the member page shows the sign-in form (signed out)`);
  await p.goto(`${base}/${pg}.html`); await p.waitForTimeout(500);
  ok(/Sign in/.test(await p.textContent("main")) && !data.test(await p.textContent("main")) && await p.locator(btn).count() === 0, `${pg}: visiting again shows the signed-out state, no data`);
  await ctx.close();
}
{ // the member page's own sign-out, same pass
  const { ctx, sent } = await ctxFor("customer"); const p = await ctx.newPage();
  await p.goto(`${base}/member.html`); await p.waitForTimeout(600);
  await p.click(".majlis-quick"); await p.waitForSelector("#authSignOut", { timeout: 5000 }).catch(() => {}); // F-OWN-25: behind the profile icon
  await p.click("#authSignOut"); await p.waitForTimeout(500);
  ok(sent.some((u) => u.includes("/auth/v1/logout")) && await p.evaluate((k) => localStorage.getItem(k) === null, KEY) && await p.locator("#authForm").count() === 1, "member: sign-out ends the session, clears the key, shows the sign-in form");
  await ctx.close();
}
// Management is English only (owner, 2026-11-29): admin keeps "Sign out" whatever the saved language; staff follows it.
for (const [lang, staffWord] of [["fr", /Se déconnecter/], ["ar", /تسجيل الخروج/]]) for (const [pg, role, btn] of [["admin", "admin", "#adminSignOut"], ["staff", "staff", "#staffSignOut"]]) {
  const word = pg === "admin" ? /Sign out/ : staffWord;
  const { ctx } = await ctxFor(role, lang, 320); const p = await ctx.newPage();
  await p.goto(`${base}/${pg}.html`); await p.waitForTimeout(600);
  ok(word.test(await p.textContent(btn)) && await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${lang} ${pg} @320: labelled control, no horizontal scroll`);
  if (pg === "admin") {
    await p.locator("#adminMe").click();
    ok(await p.evaluate(() => { const r = document.querySelector(".admin-me-pop").getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth; }), `${lang} admin @320: the badge panel is fully on screen`);
  }
  if (pg === "staff") { // the opened profile panel stays inside the viewport (RTL included)
    await p.locator(".staff-profile summary").click();
    ok(await p.evaluate(() => { const r = document.querySelector(".staff-profile-panel").getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth; }), `${lang} staff @320: the profile panel is fully on screen`);
  }
  await ctx.close();
}
{ // ChatGPT #67 review: a kitchen load in flight when Sign out is pressed never repaints the queue; polling stays stopped
  const { ctx, sent } = await ctxFor("staff"); const p = await ctx.newPage();
  await p.clock.install();
  await p.goto(`${base}/staff.html`); await p.waitForTimeout(600);
  ok(/Lamb Mandi/.test(await p.textContent("main")), "race: queue visible first");
  let releaseOrders, releaseLogout;
  const heldOrders = new Promise((r) => (releaseOrders = r)), heldLogout = new Promise((r) => (releaseLogout = r));
  await p.route("https://fake.supabase.co/rest/v1/orders**", (r) => heldOrders.then(() => r.fulfill({ json: [{ id: "abc12300-0000-4000-8000-000000000001", branch_slug: "ottawa", fulfilment_status: "placed", payment_status: "paid", total_cents: 2824, order_items: [{ quantity: 1, item_name_en_snapshot: "Lamb Mandi" }], guest_name: "Guest" }] })));
  await p.route("https://fake.supabase.co/auth/v1/logout**", (r) => heldLogout.then(() => r.fulfill({ status: 204, body: "" })));
  await p.click("#staffRefresh"); await p.waitForTimeout(150);           // a load is now waiting on the orders answer
  await p.locator(".staff-profile summary").click();                    // reveal the header profile action before signing out
  await p.click("#staffSignOut"); await p.waitForTimeout(150);           // sign-out starts; logout is held too
  releaseOrders(); await p.waitForTimeout(400);                           // the old load resumes BEFORE logout returns
  ok(!/Lamb Mandi/.test(await p.textContent("main")), "race: the late orders answer never repaints the queue");
  const before = sent.filter((u) => u.includes("/rest/v1/orders")).length;
  await p.clock.runFor(65000); await p.waitForTimeout(200);              // three polling periods
  ok(sent.filter((u) => u.includes("/rest/v1/orders")).length === before, "race: polling stays stopped after sign-out");
  releaseLogout(); await p.waitForURL(/member\.html(#signin)?$/, { timeout: 5000 }).catch(() => {});
  ok(/member\.html(#signin)?$/.test(p.url()) && await p.evaluate((k) => localStorage.getItem(k) === null, KEY), "race: still lands signed out on the member page");
  await ctx.close();
}
for (const [pg, btn, note] of [["admin", "#adminSignOut", /doesn’t have access/], ["staff", "#staffSignOut", /not set up as staff/]]) { // signed-in, no access
  const { ctx, sent } = await ctxFor("customer"); const p = await ctx.newPage();
  await p.goto(`${base}/${pg}.html`); await p.waitForTimeout(600);
  if (pg === "staff") await p.locator(".staff-profile summary").click();
  ok(note.test(await p.textContent("main")) && await p.locator(btn).isVisible(), `${pg} as a signed-in account WITHOUT access: told so, and Sign out is there`);
  await p.click(btn); await p.waitForURL(/member\.html(#signin)?$/, { timeout: 5000 }).catch(() => {});
  ok(/member\.html(#signin)?$/.test(p.url()) && sent.some((u) => u.includes("/auth/v1/logout")) && await p.evaluate((k) => localStorage.getItem(k) === null, KEY), `${pg} without access: sign-out ends the session and lands signed out`);
  await ctx.close();
}
await b.close(); srv.close(); if (fails) { console.log(fails + " failed"); process.exit(1); } else console.log("all passed");
