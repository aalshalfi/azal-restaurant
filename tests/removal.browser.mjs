// Partial availability, the customer's side (0029; concept docs/design-concepts/2026-11-30-partial-availability.png,
// frame 3). Fake Supabase. Run: node tests/removal.browser.mjs
import { createRequire } from "node:module"; import http from "node:http"; import { readFileSync, existsSync } from "node:fs"; import { join, extname } from "node:path";
import { nullConfig } from "./null-config.mjs";
const require = createRequire(process.env.NODE_PATH ? join(process.env.NODE_PATH, "x") : import.meta.url); const { chromium } = require("playwright");
const root = new URL("..", import.meta.url).pathname; const T = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml" };
const srv = http.createServer((q, r) => { const p = join(root, decodeURIComponent(q.url.split("?")[0])); if (!existsSync(p)) { r.writeHead(404); return r.end(); } r.writeHead(200, { "Content-Type": T[extname(p)] || "application/octet-stream" }); r.end(readFileSync(p)); }).listen(0);
let fails = 0; const ok = (c, m) => { console.log((c ? "ok   " : "FAIL ") + m); if (!c) fails++; };
const b = nullConfig(await chromium.launch()); const port = srv.address().port;
const ID = "a1b2c3d4-0000-4000-8000-000000000001", TOKEN = "f".repeat(64), EMAIL = "guest@example.invalid";
const ahead = (m) => new Date(Date.now() + m * 60000).toISOString();

async function open({ path, lang = "en", signedIn = false, width = 390, noConfig = false, memberPending = true } = {}) {
  const page = await b.newPage({ viewport: { width, height: 900 } });
  const calls = []; const o = { order_id: ID, order_code: "555555", state: "pending", deadline: ahead(8), refund_cents: 510, total_cents: 7177, new_total_cents: 6667, prep_minutes: 20, fulfilment_status: "placed", ready_by: null,
    items: [{ quantity: 1, name_en: "Adeni Chai", name_fr: "Thé adéni" }] };
  if (!noConfig) await page.route("**/supabase-config.js*", (r) => r.fulfill({ contentType: "text/javascript", body: 'window.AZAL_SUPABASE=Object.freeze({url:"https://fake.supabase.co",anonKey:"anon"});' }));
  await page.route("https://fake.supabase.co/**", async (r) => {
    const u = decodeURIComponent(r.request().url()); const auth = r.request().headers().authorization;
    const allowed = (s) => s === TOKEN || s === EMAIL || (s == null && auth === "Bearer T");
    if (u.includes("azal_order_removal_answer")) {
      const bd = r.request().postDataJSON(); calls.push(["answer", bd, auth]);
      if (!allowed(bd.p_secret)) return r.fulfill({ status: 400, json: { message: "order_not_found" } });
      if (o.state !== "pending") return r.fulfill({ status: 400, json: { message: "already_answered" } });
      if (bd.p_continue) Object.assign(o, { state: "accepted", fulfilment_status: "accepted", ready_by: ahead(20), total_cents: 6667 });
      else Object.assign(o, { state: "refused", fulfilment_status: "cancelled", refund_cents: 7177 });
      return r.fulfill({ json: o });
    }
    if (u.includes("azal_order_removal")) {
      const bd = r.request().postDataJSON(); calls.push(["view", bd, auth]);
      return allowed(bd.p_secret) ? r.fulfill({ json: o }) : r.fulfill({ status: 400, json: { message: "order_not_found" } });
    }
    if (u.includes("/rest/v1/orders") && u.includes("removal_state=eq.pending")) { calls.push(["pending", u]); return r.fulfill({ json: memberPending ? [{ id: ID }] : [] }); }
    if (u.includes("/rest/v1/orders")) return r.fulfill({ json: [] });
    if (u.includes("/rest/v1/points_ledger")) return r.fulfill({ json: [] });
    if (u.includes("/profiles")) return r.fulfill({ json: [{ id: "u1", display_name: null }] });
    if (u.includes("/memberships")) return r.fulfill({ json: [{ status: "active" }] });
    if (u.includes("claim_guest_points")) return r.fulfill({ json: { points_added: 0 } });
    return r.fulfill({ status: 404, json: {} });
  });
  await page.addInitScript(([l, s]) => { localStorage.setItem("azal-language", l); if (s) localStorage.setItem("azal-auth-v1", JSON.stringify({ access_token: "T", refresh_token: "R", expires_at: 4e12, user: { id: "u1", email: "m@example.com" } })); }, [lang, signedIn]);
  await page.goto(`http://localhost:${port}/${path}`);
  return { page, calls, o };
}
const noOverflow = (p) => p.evaluate(() => document.documentElement.scrollWidth <= innerWidth);

{ // The email link: order + token.
  const { page, calls } = await open({ path: `order.html?o=${ID}&t=${TOKEN}` });
  await page.waitForSelector(".removal-banner [data-removal='yes']");
  const t = await page.locator(".removal-banner").textContent();
  ok(/We’re out of one item/.test(t) && /1× Adeni Chai/.test(t), "the email link opens the order: names what the kitchen cannot make");
  ok(/Newtotal\$66\.67/.test(t.replace(/\s/g, "")) && /Refundtoyourcard\$5\.10/.test(t.replace(/\s/g, "")), "it shows the new total $66.67 and the refund $5.10 (tax included)");
  ok(/answer within (7|8) min/.test(t) && /cancelled and fully refunded/.test(t), "it shows the time left and what happens with no answer");
  ok(/Continue without it/.test(await page.locator("[data-removal='yes']").textContent()) && /Cancel the whole order · full refund/.test(await page.locator("[data-removal='no']").textContent()), "two choices, worded as in the concept");
  ok(await noOverflow(page), "390px: no horizontal overflow");
  await page.click("[data-removal='yes']");
  await page.waitForSelector(".removal-banner.is-done");
  const a = calls.find((c) => c[0] === "answer");
  ok(a && a[1].p_order === ID && a[1].p_continue === true && a[1].p_secret === TOKEN, "Continue sends the order, the choice and the link's secret");
  ok(/kitchen is preparing your order: ready at about/.test(await page.locator(".removal-banner").textContent()) && /\$5\.10 is refunded/.test(await page.locator(".removal-banner").textContent()), "after Continue: ready time and refund confirmed");
  await page.close(); }

{ const { page, calls } = await open({ path: `order.html?o=${ID}&t=${TOKEN}` });
  await page.waitForSelector("[data-removal='no']"); await page.click("[data-removal='no']");
  await page.waitForSelector(".removal-banner.is-done");
  ok(calls.some((c) => c[0] === "answer" && c[1].p_continue === false) && /order is cancelled. The full amount is refunded/.test(await page.locator(".removal-banner").textContent()), "Cancel cancels the whole order and says the full amount is refunded");
  await page.close(); }

{ // A guest without the token: asked for the email used for the order.
  const { page, calls } = await open({ path: `order.html?o=${ID}` });
  await page.waitForSelector(".removal-email");
  ok(!calls.some((c) => c[0] === "view"), "without a secret and signed out, nothing is fetched until the email is given");
  await page.fill(".removal-email input", "wrong@example.invalid"); await page.click(".removal-email button");
  await page.waitForSelector(".removal-banner.is-done");
  ok(/couldn’t open this order/.test(await page.locator("#orderDecision").textContent()), "a wrong email opens nothing and says so");
  await page.close(); }
{ const { page, calls } = await open({ path: `order.html?o=${ID}` });
  await page.waitForSelector(".removal-email"); await page.fill(".removal-email input", EMAIL); await page.click(".removal-email button");
  await page.waitForSelector("[data-removal='yes']");
  ok(calls.some((c) => c[0] === "view" && c[1].p_secret === EMAIL), "the right email opens the decision");
  await page.close(); }

{ // A signed-in member opens their own order without a secret.
  const { page, calls } = await open({ path: `order.html?o=${ID}`, signedIn: true });
  await page.waitForSelector("[data-removal='yes']");
  ok(calls.some((c) => c[0] === "view" && c[1].p_secret === null && c[2] === "Bearer T"), "signed in: the member's own session opens the order, no email asked");
  await page.close(); }

{ const { page } = await open({ path: "order.html?o=not-an-id&t=x" }); await page.waitForSelector(".removal-banner.is-done");
  ok(/couldn’t open this order/.test(await page.locator("#orderDecision").textContent()), "a broken link says so instead of loading forever"); await page.close(); }
{ const { page } = await open({ path: `order.html?o=${ID}&t=${TOKEN}`, noConfig: true }); await page.waitForTimeout(400);
  ok(!/Loading/.test(await page.locator("#orderDecision").textContent()), "demo mode (null config): no endless Loading"); await page.close(); }

{ // Member page: the banner above the Majlis card.
  const { page, calls } = await open({ path: "member.html", signedIn: true });
  await page.waitForSelector(".removal-slot [data-removal='yes']");
  ok(calls.some((c) => c[0] === "pending" && /user_id=eq\.u1/.test(c[1])), "member page: asks only for the member's own waiting order");
  ok(await page.evaluate(() => { const s = document.querySelector(".removal-slot"); const next = s.parentElement.querySelector(".member-card"); return s.parentElement.matches(".member-preview") && s === s.parentElement.firstElementChild && next && s.getBoundingClientRect().bottom <= next.getBoundingClientRect().top + 1; }), "the banner sits first in the Majlis area, above the card");
  await page.close(); }
{ const { page } = await open({ path: "member.html", signedIn: true, memberPending: false }); await page.waitForTimeout(600);
  ok(await page.locator(".removal-banner").count() === 0, "member page with nothing waiting: no banner"); await page.close(); }

for (const lang of ["fr", "ar"]) {
  const { page } = await open({ path: `order.html?o=${ID}&t=${TOKEN}`, lang, width: 320 });
  await page.waitForSelector("[data-removal='yes']");
  const t = await page.locator(".removal-banner").textContent();
  ok(lang === "fr" ? /Il nous manque un article/.test(t) && /Thé adéni/.test(t) : /نفد لدينا صنف واحد/.test(t), `${lang}: translated, with the dish name`);
  ok(await noOverflow(page), `${lang} 320px: no horizontal overflow`);
  if (lang === "ar") await page.screenshot({ path: process.env.SHOT_AR || "/tmp/removal-ar.png", fullPage: true });
  await page.close(); }

{ const { page } = await open({ path: `order.html?o=${ID}&t=${TOKEN}` }); await page.waitForSelector("[data-removal='yes']");
  await page.screenshot({ path: process.env.SHOT || "/tmp/removal-en.png", fullPage: true }); await page.close(); }

await b.close(); srv.close(); console.log(fails ? `${fails} failed` : "all passed"); process.exit(fails ? 1 : 0);
