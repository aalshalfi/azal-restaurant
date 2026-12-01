// Majlis page v2 + 0032 (concept approved 2026-11-30 18:21 Toronto, docs/design-concepts/2026-11-30-member-v2-*.png)
// with a FAKE Supabase: the order on its way in its own card, "Order again" refilling the tray (and naming what is
// gone), the offers switches behind the profile icon, the guest's offers choice carried through joining, and the
// join card after paying. Run: node tests/member-v2.browser.mjs
import { createRequire } from "node:module"; import http from "node:http"; import { readFileSync, existsSync } from "node:fs"; import { join, extname } from "node:path";
import { nullConfig } from "./null-config.mjs";
import { ITEMS, dishId, cartJson, MANDI, CHICKEN, FAHSA } from "./helpers/menu.mjs";
const require = createRequire(process.env.NODE_PATH ? join(process.env.NODE_PATH, "x") : import.meta.url); const { chromium } = require("playwright");
const root = new URL("..", import.meta.url).pathname; const T = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".woff": "font/woff", ".woff2": "font/woff2" };
const srv = http.createServer((q, r) => { const p = join(root, decodeURIComponent(q.url.split("?")[0])); if (!existsSync(p)) { r.writeHead(404); return r.end(); } r.writeHead(200, { "Content-Type": T[extname(p)] || "application/octet-stream" }); r.end(readFileSync(p)); }).listen(0);
let fails = 0; const ok = (c, m) => { console.log((c ? "ok   " : "FAIL ") + m); if (!c) fails++; };
const b = nullConfig(await chromium.launch()); const base = `http://localhost:${srv.address().port}`;
const chicken = ITEMS.find((d) => d.slug === CHICKEN);
const opt = (en) => { for (const g of chicken.options) for (const c of g.choices) if (c.name.en === en) return c.id; throw new Error(en); };
const HALF = opt("Half"), ONIONS = opt("Fried Onions");
const LIVE = "11110000-0000-4000-8000-000000000001", DONE = "22220000-0000-4000-8000-000000000002", OLD = "33330000-0000-4000-8000-000000000003";
const GONE = "99990000-0000-4000-8000-000000000009";

async function member({ w = 390, lang = "en", live = true, rpc404 = false, offers = true, phone = "+13439990151", pending = null, failOffers = false } = {}) {
  const p = await b.newPage({ viewport: { width: w, height: 900 } }); const sent = []; const st = { status: "accepted" };
  await p.clock.setFixedTime(new Date("2026-11-30T21:00:00Z"));
  await p.route("**/supabase-config.js*", (r) => r.fulfill({ contentType: "text/javascript", body: 'window.AZAL_SUPABASE=Object.freeze({url:"https://fake.supabase.co",anonKey:"anon"});' }));
  await p.route("https://fake.supabase.co/**", (r) => {
    const u = decodeURIComponent(r.request().url()); let body = null; try { body = r.request().postDataJSON(); } catch {} sent.push({ u, body });
    if (u.includes("/rest/v1/orders?select=id,order_code,placed_at")) return r.fulfill({ json: [
      ...(live ? [{ id: LIVE, order_code: 762593, placed_at: "2026-11-30T20:50:00Z", pickup_slot: null, fulfilment_status: "accepted", payment_status: "paid", total_cents: 451, order_items: [{ quantity: 1, item_name_en_snapshot: "Adeni Chai" }] }] : []),
      { id: DONE, order_code: 123456, placed_at: "2026-11-25T17:00:00Z", pickup_slot: "2026-11-25T17:30:00Z", fulfilment_status: "handed_over", payment_status: "paid", total_cents: 6325, order_items: [{ menu_item_id: dishId(MANDI), quantity: 2, item_name_en_snapshot: "Lamb Mandi" }, { quantity: 1, item_name_en_snapshot: "Old bread" }] },
      { id: OLD, order_code: 117930, placed_at: "2026-11-18T17:00:00Z", pickup_slot: null, fulfilment_status: "cancelled", payment_status: "refunded", total_cents: 902, order_items: [{ quantity: 1, item_name_en_snapshot: "Hummus" }] }] });
    if (u.endsWith("/rpc/azal_order_track")) return r.fulfill({ json: { order_code: 762593, status: st.status, payment_status: "paid", placed_at: "2026-11-30T20:50:00Z", accepted_at: "2026-11-30T20:52:00Z", ready_by: "2026-11-30T21:12:00Z", items: [{ name_en: "Adeni Chai", quantity: 1, line_total_cents: 399 }], subtotal_cents: 399, tax_cents: 52, total_cents: 451 } });
    if (u.endsWith("/rpc/azal_reorder_lines")) { if (rpc404) return r.fulfill({ status: 404, json: { code: "PGRST202" } });
      return r.fulfill({ json: [{ menu_item_id: dishId(MANDI), quantity: 2, name_en: "Lamb Mandi", options: [] }, { menu_item_id: dishId(CHICKEN), quantity: 1, name_en: "Chicken Mandi", options: [{ option_id: HALF, quantity: 1 }, { option_id: ONIONS, quantity: 1 }] }, { menu_item_id: GONE, quantity: 1, name_en: "Old bread", name_fr: "Vieux pain", name_ar: "خبز قديم", options: [] }] }); }
    if (u.includes("/rest/v1/order_items?select=menu_item_id")) return r.fulfill({ json: [{ menu_item_id: dishId(FAHSA), quantity: 1, item_name_en_snapshot: "Yemeni Fahsa" }] });
    if (u.endsWith("/rpc/azal_set_offers")) { if (failOffers) return r.fulfill({ status: 500, json: {} }); return r.fulfill({ json: { offers_email: body.p_email === null ? true : body.p_email, offers_sms: body.p_sms === null ? false : body.p_sms } }); }
    if (u.includes("/rest/v1/profiles")) { if (!offers && u.includes("offers_email")) return r.fulfill({ status: 400, json: { message: "column profiles.offers_email does not exist" } });
      return r.fulfill({ json: [{ id: "u1", display_name: "Amal", phone, member_number: 10064, created_at: "2026-11-20T15:00:00Z", ...(offers ? { offers_email: false, offers_sms: false } : {}) }] }); }
    if (u.includes("/rest/v1/memberships")) return r.fulfill({ json: [{ status: "active" }] });
    if (u.includes("/rest/v1/points_ledger?select=id")) return r.fulfill({ json: [{ id: 1, entry_type: "earn", delta_points: 559, created_at: "2026-11-25T18:00:00Z", order_id: DONE }] });
    if (u.includes("/rest/v1/points_ledger")) return r.fulfill({ json: [{ delta_points: 559 }] });
    if (u.endsWith("/rpc/redeem_options")) return r.fulfill({ json: { balance: 559, tiers: [{ points: 10000, cents: 1000 }] } });
    if (u.includes("claim_guest_points")) return r.fulfill({ json: { points_added: 0 } });
    return r.fulfill({ status: 404, json: {} });
  });
  await p.addInitScript(([l, pend]) => { localStorage.setItem("azal-language", l); localStorage.setItem("azal-auth-v1", JSON.stringify({ access_token: "T", refresh_token: "R", expires_at: 4e12, user: { id: "u1", email: "amal@example.invalid" } })); if (pend) localStorage.setItem("azal-offers-pending", JSON.stringify(pend)); }, [lang, pending]);
  await p.goto(base + "/member.html");
  await p.waitForSelector("#memberHistory:not([hidden]) .mh-order"); await p.waitForTimeout(300);
  return { p, sent, st };
}
const calls = (sent, re) => sent.filter((s) => re.test(s.u));

{ const { p, st } = await member();
  ok(await p.locator("#mjLive .trk-mini").isVisible() && /The kitchen is preparing your order/.test(await p.textContent("#mjLive")) && /Ready by .*about 12 min/.test(await p.textContent("#mjLive")), "the order on its way leads the page, with the kitchen's ready time");
  ok(await p.getAttribute("#mjLive .trk-mini-link", "href") === "order.html?o=" + LIVE, "…and a link to its full tracking page and receipt");
  ok(!(await p.textContent("#memberHistory")).includes("762593") && await p.locator(".mh-order").count() === 2, "the live order is not listed twice: My orders holds the others");
  const order = await p.evaluate(() => { const n = (s) => document.querySelector(s); const y = (s) => n(s).getBoundingClientRect().top; return y(".mj-hi") < y("#mjLive") && y("#mjLive") < y(".mj-points") && y(".mj-points") < y(".mh-orders-block"); });
  ok(order && await p.locator(".mh-tabs, [role=tablist]").count() === 0, "one column in the concept's order: greeting, live order, points, orders; no tabs");
  ok(await p.locator(`#mha-${DONE}`).isVisible() && await p.locator(`#mha-${OLD}`).count() === 0, "Order again on a collected order only (not on a cancelled one)");
  ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "@390: no sideways scroll");
  // The order is collected: the card leaves, the list re-reads, the points card hears about it.
  await p.evaluate(() => { window.__collected = 0; document.addEventListener("azal:order-collected", () => window.__collected++); });
  st.status = "handed_over"; await p.clock.runFor(21000); await p.waitForTimeout(400);
  ok(await p.evaluate(() => window.__collected) === 1, "collected: the page is told once (the points card re-reads)");
  await p.close(); }

{ const { p } = await member({ live: false });
  ok(await p.locator("#mjLive").isHidden() && await p.locator(".mj-hi").isVisible(), "no order in progress: no empty tracker card");
  await p.close(); }

{ const { p, sent } = await member();
  await p.click(`#mha-${DONE}`); await p.waitForSelector("#cartDrawer.open"); await p.waitForTimeout(200);
  const cart = await p.evaluate(() => JSON.parse(localStorage.getItem("azal-demo-cart-v1")));
  const keys = cart.map(([k]) => k);
  ok(cart.some(([k, q]) => k === dishId(MANDI) && q === 2), "Order again: the Mandi goes back in the tray, same quantity");
  ok(keys.some((k) => k.startsWith(dishId(CHICKEN) + "~") && k.includes(HALF) && k.includes(ONIONS)), "…the Chicken Mandi with the same choices (Half, Fried Onions)");
  ok(!keys.includes(GONE) && /Not on today’s menu, so it was left out: Old bread/.test(await p.textContent("#trayNotice")), "a dish no longer on the menu is named in the tray, never dropped silently");
  ok(/In your order/.test(await p.textContent(`#mha-${DONE}`)) && calls(sent, /place_order|pay_order/).length === 0, "nothing is ordered or paid: the guest reviews and checks out as usual");
  ok(JSON.parse(calls(sent, /azal_reorder_lines/)[0].body ? JSON.stringify(calls(sent, /azal_reorder_lines/)[0].body) : "{}").p_order === DONE, "the server is asked for that order's own lines");
  await p.close(); }

{ const { p } = await member({ rpc404: true });
  await p.click(`#mha-${DONE}`); await p.waitForSelector("#cartDrawer.open"); await p.waitForTimeout(200);
  const cart = await p.evaluate(() => JSON.parse(localStorage.getItem("azal-demo-cart-v1")));
  ok(cart.some(([k, q]) => k === dishId(FAHSA) && q === 1), "server before 0032: the order's plain lines are read instead (no dead button)");
  await p.close(); }

{ const { p, sent } = await member();
  await p.click(".majlis-quick"); await p.waitForSelector("#pfOffersEmail");
  ok(!(await p.isChecked("#pfOffersEmail")) && !(await p.isChecked("#pfOffersSms")), "offers start off (CASL: nobody is opted in by default)");
  ok(await p.locator("#profilePanel .mcard-barcode").isVisible(), "the membership card with its barcode is behind the icon");
  await p.screenshot({ path: "/tmp/member-v2-panel.png" });
  await p.click("#pfOffersEmail"); await p.waitForTimeout(300);
  const c = calls(sent, /azal_set_offers/);
  ok(c.length === 1 && c[0].body.p_email === true && c[0].body.p_sms === null && c[0].body.p_source === "profile" && await p.isChecked("#pfOffersEmail"), "turning email on sends only that channel, from the profile");
  ok(await p.evaluate(() => document.activeElement.id) === "pfOffersEmail", "focus stays on the switch");
  await p.close(); }

{ const { p } = await member({ failOffers: true });
  await p.click(".majlis-quick"); await p.waitForSelector("#pfOffersEmail"); await p.click("#pfOffersEmail"); await p.waitForTimeout(300);
  ok(!(await p.isChecked("#pfOffersEmail")) && /did not save/.test(await p.textContent("#pfOffersMsg")), "a failed save goes back to off and says so");
  await p.close(); }

{ const { p } = await member({ phone: null });
  await p.click(".majlis-quick"); await p.waitForSelector("#pfOffersSms");
  ok(await p.isDisabled("#pfOffersSms") && /Add a mobile number first/.test(await p.textContent("#profilePanel")), "texts need a mobile: that switch waits for one");
  await p.close(); }

{ const { p } = await member({ offers: false });
  await p.click(".majlis-quick"); await p.waitForTimeout(200);
  ok(await p.locator("#pfOffersEmail").count() === 0 && await p.locator(".mj-points").isVisible(), "server before 0032: no switches, the page works");
  await p.close(); }

{ const { p, sent } = await member({ pending: { email: "AMAL@example.invalid", at: Date.parse("2026-11-30T20:00:00Z") } });
  const c = calls(sent, /azal_set_offers/);
  ok(c.length === 1 && c[0].body.p_email === true && c[0].body.p_sms === true && c[0].body.p_source === "join_after_order", "the guest's ticked box, kept through the email confirmation, is applied once on sign-in");
  ok(await p.evaluate(() => localStorage.getItem("azal-offers-pending")) === null, "…and then forgotten");
  await p.close(); }

{ const { p, sent } = await member({ pending: { email: "someone-else@example.invalid", at: Date.parse("2026-11-30T20:00:00Z") } });
  ok(calls(sent, /azal_set_offers/).length === 0 && await p.evaluate(() => localStorage.getItem("azal-offers-pending")) === null, "a choice made for another email is never applied to this account");
  await p.close(); }

for (const [lang, w] of [["ar", 320], ["fr", 390], ["en", 1280]]) {
  const { p } = await member({ lang, w });
  const fit = await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
  const desk = w >= 900 ? await p.evaluate(() => { const r = (s) => document.querySelector(s).getBoundingClientRect(); return r(".mj-points").left > r("#mjLive").right && r(".mh-orders-block").left < r(".mj-points").left; }) : true;
  ok(fit && desk, `${lang} @${w}: fits${w >= 900 ? "; desktop: live order and orders on the left, points on the right" : ""}`);
  await p.screenshot({ path: `/tmp/member-v2-${lang}-${w}.png`, fullPage: true });
  await p.close(); }

{ // Desktop concept (docs/design-concepts/2026-11-30-desktop-member.png).
  const { p, sent } = await member({ w: 1440, live: false });
  await p.waitForSelector(".mj-usual");
  const geo = await p.evaluate(() => { const r = (s) => document.querySelector(s).getBoundingClientRect();
    return { side: r("#mjSide"), pts: r(".mj-points"), panel: r("#profilePanel"), orders: r(".mh-orders-block"), usuals: r(".mj-usuals"), rows: [...document.querySelectorAll(".mh-order")].map((x) => x.getBoundingClientRect().height) }; });
  ok(geo.usuals.top < geo.orders.top && geo.usuals.right < geo.side.left, "desktop: your usuals come first, left of the side column");
  ok(/Lamb Mandi/.test(await p.locator(".mj-usual").first().textContent()) && /Ordered once/.test(await p.locator(".mj-usual").first().textContent()), "desktop: a usual names the dish and how often it was collected");
  ok(geo.panel.top > geo.pts.top && geo.panel.left >= geo.side.left - 1 && await p.locator("#profilePanel").isVisible() && await p.locator("#profileClose").count() === 0, "desktop: details, offers and the card stay open in the right column, under the points, with no close button");
  ok(await p.locator("#profilePanel #pfOffersEmail").count() === 1 && await p.locator("#profilePanel .mcard-panel").count() === 1, "desktop: the offers switches and the membership card are in that column");
  ok(Math.max(...geo.rows) < 64, `desktop: each past order is one table line (${Math.round(Math.max(...geo.rows))}px)`);
  ok(/is-void/.test(await p.locator(".mh-order", { hasText: "117930" }).getAttribute("class")), "desktop: a cancelled order is marked to show faded");
  await p.screenshot({ path: "/tmp/member-desktop-1440.png", fullPage: true });
  await p.click("header .majlis-quick"); await p.waitForTimeout(100);
  ok(await p.locator("#profilePanel").isVisible(), "desktop: the profile icon brings the column into view; it does not hide it");
  await p.locator(".mj-usual-add").first().click(); await p.waitForTimeout(150);
  ok(/Lamb Mandi/.test(await p.locator("#cartItems").textContent()), "desktop: + adds the usual to the order");
  ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "1440: no horizontal scroll");
  await p.setViewportSize({ width: 390, height: 900 }); await p.waitForTimeout(150);
  ok(await p.locator("#profilePanel").isHidden() && await p.locator(".mj-usuals").isHidden(), "phone width: the column goes back behind the icon and the usuals hide (phone concept unchanged)");
  await p.close(); }

// After paying as a guest: the join card (concept member-v2-join).
const ORDER = { order_id: "9f3c2a10-0000-4000-8000-000000000001", pickup_at: "2026-11-30T21:25:00Z", subtotal_cents: 5598, tax_cents: 728, total_cents: 6326, status: "placed", payment_status: "unpaid" };
async function guest({ confirm = false } = {}) {
  const p = await b.newPage({ viewport: { width: 390, height: 900 } }); const sent = [];
  await p.clock.setFixedTime(new Date("2026-11-30T21:00:00Z"));
  await p.route("**/supabase-config.js*", (r) => r.fulfill({ contentType: "text/javascript", body: 'window.AZAL_SUPABASE=Object.freeze({url:"https://fake.supabase.co",anonKey:"anon"});' }));
  await p.route("https://fake.supabase.co/**", (r) => {
    const u = decodeURIComponent(r.request().url()); let body = null; try { body = r.request().postDataJSON(); } catch {} sent.push({ u, body });
    if (u.endsWith("/rpc/place_order")) return r.fulfill({ json: ORDER });
    if (u.endsWith("/rpc/pay_order_test")) return r.fulfill({ json: { order_id: body.p_order, outcome: "paid", total_cents: 6326 } });
    if (u.endsWith("/auth/v1/signup")) return r.fulfill({ json: confirm ? { id: "u9", email: "amal@example.invalid" } : { access_token: "A9", refresh_token: "R9", expires_in: 3600, user: { id: "u9", email: "amal@example.invalid" } } });
    if (u.endsWith("/rpc/azal_set_offers")) return r.fulfill({ json: { offers_email: true, offers_sms: true } });
    if (u.includes("claim_guest_points")) return r.fulfill({ json: { points_added: 559 } });
    if (u.includes("/rest/v1/profiles")) return r.fulfill({ json: [{ id: "u9", display_name: "Amal", phone: "+13439990002" }] });
    if (u.includes("/rest/v1/memberships")) return r.fulfill({ json: [{ status: "active" }] });
    if (u.includes("/rest/v1/points_ledger")) return r.fulfill({ json: [] });
    return r.fulfill({ status: 404, json: {} });
  });
  await p.addInitScript((c) => { localStorage.setItem("azal-language", "en"); localStorage.setItem("azal-demo-cart-v1", c); }, cartJson([[MANDI, 2]]));
  await p.goto(base + "/menu.html");
  await p.evaluate(() => document.getElementById("checkoutButton").click()); await p.waitForSelector("#placeOrder", { state: "attached" }); await p.waitForTimeout(300);
  if (await p.locator("#coWhoGuest").isVisible()) await p.click("#coWhoGuest");
  await p.fill("#coName", "Amal"); await p.fill("#coEmail", "amal@example.invalid"); await p.fill("#coPhone", "(343) 999-0002"); await p.fill("#coCard", "4242 4242 4242 4242");
  await p.click("#placeOrder"); await p.waitForSelector("#coJoinCard");
  return { p, sent };
}
{ const { p, sent } = await guest();
  const t = await p.textContent("#coJoinCard");
  ok(/This order earns/.test(t) && /559 points/.test(t) && /Join & keep my 559 points/.test(await p.textContent("#coJoin")), "join card: what this order earns (10 points per dollar, from the order's own subtotal)");
  ok(/amal@example\.invalid/.test(t) && !(await p.isChecked("#coOffers")), "…the order's email, and the offers box unticked (express consent only)");
  await p.locator("#coJoinCard").scrollIntoViewIfNeeded(); await p.screenshot({ path: "/tmp/member-v2-join.png" });
  await p.check("#coOffers"); await p.click("#coJoin");
  ok(await p.locator("#coJoinCard").isHidden() && await p.inputValue("#coAuthName") === "Amal" && await p.inputValue("#coAuthPhone") === "+13439990002", "Join: the form opens with name and mobile filled in, only the password is new");
  await p.fill("#coAuthPassword", "longenough"); await p.click("#coAuthSubmit"); await p.waitForTimeout(600);
  const c = calls(sent, /azal_set_offers/);
  ok(c.length === 1 && c[0].body.p_email === true && c[0].body.p_sms === true && c[0].body.p_source === "join_after_order", "the ticked box becomes the member's recorded consent, marked as given after the order");
  await p.close(); }
{ const { p, sent } = await guest({ confirm: true });
  await p.check("#coOffers"); await p.click("#coJoin"); await p.fill("#coAuthPassword", "longenough"); await p.click("#coAuthSubmit"); await p.waitForTimeout(600);
  const kept = await p.evaluate(() => JSON.parse(localStorage.getItem("azal-offers-pending") || "null"));
  ok(calls(sent, /azal_set_offers/).length === 0 && kept && kept.email === "amal@example.invalid", "email confirmation needed: the choice waits in this browser for that email");
  await p.close(); }
{ const { p, sent } = await guest();
  await p.click("#coJoin"); await p.fill("#coAuthPassword", "longenough"); await p.click("#coAuthSubmit"); await p.waitForTimeout(600);
  ok(calls(sent, /azal_set_offers/).length === 0, "box left unticked: no consent is sent or recorded");
  await p.close(); }
{ const { p } = await guest();
  await p.click("#coJoinLater");
  ok(await p.locator("#coJoinCard").count() === 0, "Not now closes the card");
  await p.close(); }

await b.close(); srv.close(); console.log(fails ? `${fails} failed` : "all passed"); process.exit(fails ? 1 : 0);
