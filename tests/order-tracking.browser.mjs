// Order tracking, the customer's side (0031; owner-approved concept docs/design-concepts/2026-11-30-tracking-*.png).
// Fake Supabase. Run: node tests/order-tracking.browser.mjs
import { createRequire } from "node:module"; import http from "node:http"; import { readFileSync, existsSync } from "node:fs"; import { join, extname } from "node:path";
import { nullConfig } from "./null-config.mjs";
const require = createRequire(process.env.NODE_PATH ? join(process.env.NODE_PATH, "x") : import.meta.url); const { chromium } = require("playwright");
const root = new URL("..", import.meta.url).pathname; const T = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml" };
const srv = http.createServer((q, r) => { const p = join(root, decodeURIComponent(q.url.split("?")[0])); if (!existsSync(p)) { r.writeHead(404); return r.end(); } r.writeHead(200, { "Content-Type": T[extname(p)] || "application/octet-stream" }); r.end(readFileSync(p)); }).listen(0);
let fails = 0; const ok = (c, m) => { console.log((c ? "ok   " : "FAIL ") + m); if (!c) fails++; };
const b = nullConfig(await chromium.launch()); const port = srv.address().port;
const ID = "a1b2c3d4-0000-4000-8000-000000000002", TOKEN = "e".repeat(64), EMAIL = "guest@example.invalid";
const ago = (m) => new Date(Date.now() - m * 60000).toISOString(), ahead = (m) => new Date(Date.now() + m * 60000).toISOString();
const base = () => ({ order_id: ID, order_code: 762593, branch_en: "Ottawa", branch_fr: "Ottawa", status: "placed", payment_status: "paid", placed_at: ago(1), pickup_at: ahead(20), ready_by: null,
  accepted_at: null, ready_at: null, handed_over_at: null, removal_state: null,
  items: [{ name_en: "Adeni Chai", name_fr: "Thé adéni", name_ar: "شاي عدني", quantity: 1, line_total_cents: 399, missing: false, removed: false }],
  subtotal_cents: 399, discount_cents: 0, tax_cents: 52, tip_cents: 0, total_cents: 451 });

async function open({ path = `order.html?o=${ID}&t=${TOKEN}`, lang = "en", width = 390, set = {}, noTrack = false, signedIn = false } = {}) {
  const ctx = await b.newContext({ viewport: { width, height: 900 } });
  await ctx.grantPermissions(["clipboard-read", "clipboard-write"], { origin: `http://localhost:${port}` });
  const page = await ctx.newPage();
  const calls = []; const o = Object.assign(base(), set);
  await page.route("**/supabase-config.js*", (r) => r.fulfill({ contentType: "text/javascript", body: 'window.AZAL_SUPABASE=Object.freeze({url:"https://fake.supabase.co",anonKey:"anon"});' }));
  await page.route("https://fake.supabase.co/**", async (r) => {
    const u = decodeURIComponent(r.request().url()); const auth = r.request().headers().authorization;
    const bd = r.request().method() === "POST" ? r.request().postDataJSON() : null;
    const allowed = (s) => s === TOKEN || s === EMAIL || (s == null && auth === "Bearer T");
    if (u.includes("azal_order_track_link")) { calls.push(["link", bd]); return allowed(bd.p_secret) ? r.fulfill({ json: { order_id: ID, path: `order.html?o=${ID}&t=${TOKEN}` } }) : r.fulfill({ status: 400, json: { message: "order_not_found" } }); }
    if (u.includes("azal_order_track")) { calls.push(["track", bd, auth]); if (noTrack) return r.fulfill({ status: 404, json: { message: "not found" } }); return allowed(bd.p_secret) ? r.fulfill({ json: o }) : r.fulfill({ status: 400, json: { message: "order_not_found" } }); }
    if (u.includes("azal_order_removal")) { calls.push(["removal", bd]); return r.fulfill({ json: { order_id: ID, order_code: "762593", state: "pending", deadline: ahead(8), refund_cents: 451, total_cents: 902, new_total_cents: 451, fulfilment_status: "placed", items: [{ quantity: 1, name_en: "Adeni Chai" }] } }); }
    if (u.includes("/auth/v1/")) return r.fulfill({ status: 401, json: {} });
    return r.fulfill({ status: 404, json: {} });
  });
  await page.addInitScript(([l, s]) => { /* FR/AR frozen on the live site, kept in code (2026-12-09) */ window.AZAL_LANGUAGES_OPEN = true; localStorage.setItem("azal-language", l); if (s) localStorage.setItem("azal-auth-v1", JSON.stringify({ access_token: "T", refresh_token: "R", expires_at: 4e12, user: { id: "u1", email: "m@example.com" } })); }, [lang, signedIn]);
  await page.goto(`http://localhost:${port}/${path}`);
  return { page, calls, o, ctx };
}
const txt = (p, s) => p.locator(s).first().textContent();
const noOverflow = (p) => p.evaluate(() => document.documentElement.scrollWidth <= innerWidth);

{ // 1. Right after paying: waiting for the kitchen.
  const { page, calls, ctx } = await open();
  await page.waitForSelector(".trk");
  ok((await txt(page, ".trk-state")) === "Paid. Waiting for the kitchen.", "paid: the headline says the kitchen has it next");
  ok(/Order 762593 · Ottawa/.test(await txt(page, ".trk-order")) && /Live/.test(await txt(page, ".trk-live")), "the order code, the branch and a Live mark");
  ok(await page.locator(".trk-steps span.on").count() === 1 && await page.locator(".trk-steps span.now").count() === 1, "the step bar: Paid done, Accepted next");
  ok(/Ready at about/.test(await txt(page, ".trk-time")), "one time: ready at about the slot");
  ok((await txt(page, ".trk-code b")) === "762593" && /Show it at the counter/.test(await txt(page, ".trk-code")), "the pickup code, large");
  ok(await page.locator(".trk-rows").isHidden() && /\$4\.51/.test(await txt(page, ".trk-toggle")), "the order folds to one line with the total");
  await page.click(".trk-toggle");
  const rows = (await txt(page, ".trk-rows")).replace(/\s+/g, " ");
  ok(/1× Adeni Chai/.test(rows) && /HST/.test(rows) && /Total paid/.test(rows) && await page.locator(".trk-toggle").getAttribute("aria-expanded") === "true", "Details opens the receipt: items, HST, total paid");
  ok(calls[0] && calls[0][1].p_order === ID && calls[0][1].p_secret === TOKEN, "the link's secret opens the order (no account)");
  await page.click(".trk-copy"); await page.waitForFunction(() => /Link copied/.test(document.querySelector(".trk-copy").textContent));
  ok((await page.evaluate(() => navigator.clipboard.readText())).endsWith(`order.html?o=${ID}&t=${TOKEN}`), "Copy link puts the order's own link on the clipboard");
  ok(await noOverflow(page), "390px: no horizontal overflow");
  await ctx.close(); }

{ // 2. Cooking, with the kitchen's ready time.
  const { page, ctx } = await open({ set: { status: "accepted", accepted_at: ago(3), ready_by: ahead(12) } });
  await page.waitForSelector(".trk");
  ok(/The kitchen is preparing your order/.test(await txt(page, ".trk-state")) && /Accepted at/.test(await txt(page, ".trk-sub")), "accepted: preparing, with the time it was accepted");
  ok(/Ready by/.test(await txt(page, ".trk-time")) && /about 1[12] min/.test(await txt(page, ".trk-chip")), "the kitchen's ready time with the minutes left");
  ok(await page.locator(".trk-steps span.on").count() === 2, "the step bar is on Cooking");
  await ctx.close(); }

{ // 3. Ready: the code takes the card.
  const { page, ctx } = await open({ set: { status: "ready", accepted_at: ago(15), ready_at: ago(1) } });
  await page.waitForSelector(".trk");
  ok((await txt(page, ".trk-state")) === "Ready for pickup." && /Ready since/.test(await txt(page, ".trk-sub")), "ready: says so, and since when");
  ok(await page.locator(".trk-code.is-ready").count() === 1 && /Show this at the counter/.test(await txt(page, ".trk-code")) && /1 item · \$4\.51 paid/.test(await txt(page, ".trk-code")), "the code card turns green and full width, with the item count and amount");
  ok(await page.locator(".trk-time").count() === 0, "no ready time once it is ready");
  await ctx.close(); }

{ // 4. Picked up.
  const { page, ctx } = await open({ set: { status: "handed_over", handed_over_at: ago(0) } });
  await page.waitForSelector(".trk");
  ok(/Picked up at .* Thank you\./.test(await txt(page, ".trk-state")) && await page.locator(".trk-live").count() === 0 && await page.locator(".trk-copy").count() === 0, "picked up: thanks, no Live mark, no link to keep");
  await ctx.close(); }

{ // 5. The kitchen asks about a missing item: the choice card sits inside the view.
  const { page, calls, ctx } = await open({ set: { removal_state: "pending", items: [{ name_en: "Lamb Mandi", quantity: 1, line_total_cents: 2499, missing: false }, { name_en: "Adeni Chai", quantity: 1, line_total_cents: 399, missing: true }] } });
  await page.waitForSelector(".trk-slot .removal-banner [data-removal='yes']");
  ok(/needs your answer/.test(await txt(page, ".trk-state")), "a waiting choice changes the headline");
  ok(calls.some((c) => c[0] === "removal" && c[1].p_secret === TOKEN), "the choice card opens with the same link");
  await ctx.close(); }

{ // 6. Cancelled.
  const { page, ctx } = await open({ set: { status: "cancelled", payment_status: "refunded" } });
  await page.waitForSelector(".trk");
  ok(/was cancelled/.test(await txt(page, ".trk-state")) && /refunded/.test(await txt(page, ".trk-sub")) && await page.locator(".trk-steps").count() === 0 && await page.locator(".trk-code").count() === 0, "cancelled: says so and the refund; no step bar, no code");
  await ctx.close(); }

{ // 7. A guest with no link: the order's email.
  const { page, calls, ctx } = await open({ path: `order.html?o=${ID}` });
  await page.waitForSelector(".removal-email");
  ok(!calls.some((c) => c[0] === "track"), "no secret and signed out: nothing is fetched until the email is given");
  await page.fill(".removal-email input", EMAIL); await page.click(".removal-email button");
  await page.waitForSelector(".trk");
  ok(calls.some((c) => c[0] === "track" && c[1].p_secret === EMAIL), "the order's email opens the tracking view");
  await ctx.close(); }

{ // 8. A member, signed in, no secret.
  const { page, calls, ctx } = await open({ path: `order.html?o=${ID}`, signedIn: true });
  await page.waitForSelector(".trk");
  ok(calls.some((c) => c[0] === "track" && c[1].p_secret === null && c[2] === "Bearer T") && /Majlis/.test(await txt(page, ".trk-keep")), "a member opens their own order with their session; the note points to the Majlis");
  await ctx.close(); }

{ // 9. A server without 0031: the old choice page still works from the email link.
  const { page, ctx } = await open({ noTrack: true });
  await page.waitForSelector(".removal-banner [data-removal='yes']");
  ok(await page.locator(".trk").count() === 0, "without 0031 the email link still opens the choice card alone");
  await ctx.close(); }

{ // 10. Desktop: status left, code and receipt right.
  const { page, ctx } = await open({ width: 1280, set: { status: "accepted", accepted_at: ago(3), ready_by: ahead(12) } });
  await page.waitForSelector(".trk");
  const m = await page.locator(".trk-main").boundingBox(), s = await page.locator(".trk-side").boundingBox();
  ok(m && s && s.x > m.x + m.width - 1 && Math.abs(s.y - m.y) < 40, "desktop: two columns, the code and receipt to the right");
  await ctx.close(); }

{ // 11. French and Arabic.
  const { page, ctx } = await open({ lang: "fr" });
  await page.waitForSelector(".trk");
  ok(/Payée\. En attente de la cuisine\./.test(await txt(page, ".trk-state")) && /Code de retrait/.test(await txt(page, ".trk-code")), "fr: translated");
  await ctx.close(); }
{ const { page, ctx } = await open({ lang: "ar", width: 320, set: { status: "ready", ready_at: ago(1) } });
  await page.waitForSelector(".trk");
  ok(/جاهز للاستلام/.test(await txt(page, ".trk-state")) && (await txt(page, ".trk-code b")) === "762593" && await page.locator(".trk-code b").getAttribute("dir") === "ltr", "ar: translated; the code reads left to right");
  ok(await noOverflow(page), "320px Arabic: no horizontal overflow");
  await ctx.close(); }

{ // 12. Size and extras under each dish (0039), in the page's language; a dish without choices shows none.
  const mandi = { name_en: "Chicken Mandi", name_fr: "Mandi au poulet", name_ar: "مندي دجاج", quantity: 1, line_total_cents: 2585, missing: false, removed: false,
    options: [{ name_en: "Half", name_fr: "Moitié", name_ar: "نصف", quantity: 1 }, { name_en: "Sliced almonds", name_fr: "Amandes", name_ar: "لوز", quantity: 1 }, { name_en: "Extra Sahawiq", name_fr: "Sahawiq", name_ar: "سحاوق", quantity: 2 }] };
  const chai = { name_en: "Adeni Chai", name_fr: "Thé adéni", name_ar: "شاي عدني", quantity: 1, line_total_cents: 399, missing: false, removed: false, options: [] };
  for (const [lang, want] of [["en", "Half · Sliced almonds · Extra Sahawiq × 2"], ["ar", "نصف · لوز · سحاوق × 2"]]) {
    const { page, ctx } = await open({ lang, width: 320, set: { items: [mandi, chai] } });
    await page.waitForSelector(".trk-toggle"); await page.click(".trk-toggle");
    const o = await page.evaluate(() => [...document.querySelectorAll(".trk-rows .trk-opts")].map((e) => e.textContent));
    ok(o.length === 1 && o[0] === want, `${lang}: the Mandi line shows its size and extras, the Chai none (${o.join(" | ")})`);
    ok(await noOverflow(page), `${lang} 320px: no horizontal overflow with options`);
    await ctx.close();
  }
}
await b.close(); srv.close();
if (fails) { console.log(fails + " failing"); process.exit(1); } else console.log("all passed");
