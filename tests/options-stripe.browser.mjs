// 0023 in a real browser with a FAKE Supabase and a FAKE Stripe page (no network, no keys):
// choose options on a dish, see them and their price in the cart, pay on "Stripe" in stripe_test mode,
// come back, and see the order confirmed only once the database says it is paid.
// Also: one-tap Add still adds the menu version, the sheet is keyboard-safe, and the fake-card mode
// still works with options. Run: node tests/options-stripe.browser.mjs
import { createRequire } from "node:module";
import http from "node:http";
import { readFileSync, existsSync } from "node:fs";
import { join, extname } from "node:path";
import { nullConfig } from "./null-config.mjs";
import { ITEMS, dishId, CHICKEN, MANDI } from "./helpers/menu.mjs";
const require = createRequire(process.env.NODE_PATH ? join(process.env.NODE_PATH, "x") : import.meta.url);
const { chromium } = require("playwright");
const root = new URL("..", import.meta.url).pathname;
const types = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".woff": "font/woff" };
const srv = http.createServer((q, r) => { const p = join(root, decodeURIComponent(q.url.split("?")[0])); if (!existsSync(p)) { r.writeHead(404); return r.end(); } r.writeHead(200, { "Content-Type": types[extname(p)] || "application/octet-stream" }); r.end(readFileSync(p)); }).listen(0);
const base = `http://localhost:${srv.address().port}`;
let fails = 0; const ok = (c, m) => { console.log((c ? "ok   " : "FAIL ") + m); if (!c) fails++; };

const chicken = ITEMS.find((d) => d.slug === CHICKEN);
const opt = (en) => { for (const g of chicken.options) for (const c of g.choices) if (c.name.en === en) return c.id; throw new Error(en); };
const HALF = opt("Half"), QUARTER = opt("Quarter"), ONIONS = opt("Fried Onions"), SAHAWIQ = opt("Extra Sahawiq");
const ORDER_ID = "9f3c2a10-0000-4000-8000-0000000000aa";
// Half chicken with onions and 2 Sahawiq: the menu price + 8.40 + 0.95 + 1.90.
const UNIT = chicken.priceCents + 840 + 95 + 2 * 95;

const browser = nullConfig(await chromium.launch());
async function open({ mode = "stripe_test", lang = "en", paidAfter = 1, vp = { width: 390, height: 844 } } = {}) {
  const p = await browser.newPage({ viewport: vp });
  await p.clock.setFixedTime(new Date("2026-11-26T17:00:00Z"));
  const sent = []; let receipts = 0;
  await p.route("**/supabase-config.js*", (r) => r.fulfill({ contentType: "text/javascript", body: 'window.AZAL_SUPABASE=Object.freeze({url:"https://fake.supabase.co",anonKey:"anon-test"});' }));
  await p.route("https://fake.supabase.co/**", (r) => {
    const req = r.request(), u = req.url(); let body = null; try { body = req.postDataJSON(); } catch {}
    sent.push({ u, body });
    if (u.endsWith("/rpc/azal_payments_mode")) return r.fulfill({ json: { mode } });
    if (u.endsWith("/rpc/azal_tip_options")) return r.fulfill({ json: { rates_bps: [0, 1500] } });
    if (u.endsWith("/rpc/place_order")) {
      const sub = body.p_items.reduce((s, l) => s + l.quantity * (l.options && l.options.some((o) => o.option_id === HALF) ? UNIT : chicken.priceCents), 0);
      const tax = Math.floor((sub * 1300 + 5000) / 10000);
      return r.fulfill({ json: { order_id: ORDER_ID, order_code: 4172, pickup_at: "2026-11-26T17:25:00Z", subtotal_cents: sub, tax_cents: tax, tip_cents: 0, total_cents: sub + tax, status: "placed", payment_status: "unpaid" } });
    }
    if (u.endsWith("/functions/v1/stripe-checkout")) return r.fulfill({ json: { url: "https://checkout.stripe.com/c/pay/cs_test_fake", session_id: "cs_test_fake" } });
    if (u.endsWith("/rpc/pay_order_test")) return r.fulfill({ json: { order_id: ORDER_ID, outcome: "paid", total_cents: 1 } });
    if (u.endsWith("/rpc/azal_receipt")) {
      receipts++;
      const paid = receipts > paidAfter;
      return r.fulfill({ json: { order: { id: ORDER_ID, order_code: 4172, pickup_at: "2026-11-26T17:25:00Z", payment_status: paid ? "paid" : "unpaid" },
        branch: { name_en: "AZAL Ottawa", hst_number: "" }, lines: [{ name_en: "Chicken Mandi", quantity: 1, line_total_cents: UNIT, options: [{ name_en: "Half", quantity: 1 }, { name_en: "Fried Onions", quantity: 1 }, { name_en: "Extra Sahawiq", quantity: 2 }] }],
        money: { subtotal_cents: UNIT, taxable_cents: UNIT, tax_rate_bps: 1300, tax_cents: Math.floor((UNIT * 1300 + 5000) / 10000), total_cents: UNIT + Math.floor((UNIT * 1300 + 5000) / 10000) } } });
    }
    return r.fulfill({ status: 404, json: {} });
  });
  // The fake Stripe page: whatever the guest does there, it sends them back to the success URL.
  let stripeHits = 0;
  await p.route("https://checkout.stripe.com/**", (r) => { stripeHits++; r.fulfill({ contentType: "text/html", body: `<p>Fake Stripe</p><script>location.href=${JSON.stringify(base + "/menu.html?azal_pay=success&order=" + ORDER_ID)}</script>` }); });
  await p.addInitScript((l) => { try { if (!sessionStorage.getItem("seeded")) { localStorage.setItem("azal-language", l); localStorage.removeItem("azal-demo-cart-v1"); sessionStorage.setItem("seeded", "1"); } } catch {} }, lang);
  await p.goto(base + "/menu.html");
  await p.waitForSelector(`[data-add="${chicken.id}"]`);
  return { p, sent, stripe: () => stripeHits };
}
const cartKeys = (p) => p.evaluate(() => [...cart.entries()]);

{ // one tap still adds the dish as the menu lists it
  const { p } = await open();
  await p.click(`[data-add="${dishId(MANDI)}"]`);
  ok(await p.locator("#dishOptions").count() === 0, "Add on a dish with a priced size adds the menu version in one tap, no sheet");
  ok(JSON.stringify(await cartKeys(p)) === JSON.stringify([[dishId(MANDI), 1]]), "…as its plain id, so saved carts and shared trays keep working");
  await p.close();
}
{ // the sheet: choices, live price, keyboard, Escape
  const { p, sent, stripe } = await open();
  await p.click(`[data-options="${chicken.id}"]`);
  ok(await p.locator("#dishOptions").isVisible(), "Choose options opens the sheet");
  ok(await p.evaluate(() => document.activeElement && document.activeElement.closest("#dishOptions") !== null), "focus moves into the sheet");
  ok(await p.locator(`#dishOptions input[value="${QUARTER}"]`).isChecked(), "the size starts at the menu version (Quarter)");
  const price = () => p.locator("#dishOptionsAdd").textContent();
  ok((await price()).includes((chicken.priceCents / 100).toFixed(2)), "the Add button states the menu price: " + (await price()));
  await p.click(`#dishOptions input[value="${HALF}"]`);
  await p.click(`#dishOptions input[value="${ONIONS}"]`);
  await p.click(`#dishOptions [data-opt="${SAHAWIQ}"][data-step="plus"]`);
  await p.click(`#dishOptions [data-opt="${SAHAWIQ}"][data-step="plus"]`);
  ok((await price()).includes((UNIT / 100).toFixed(2)), `the running price follows every choice (${await price()})`);
  // A full group disables only the boxes still unticked.
  const t = chicken.options.find((g) => g.name.en === "Extra toppings").choices.map((c) => c.id);
  await p.click(`#dishOptions input[value="${t[1]}"]`); await p.click(`#dishOptions input[value="${t[2]}"]`);
  ok(await p.evaluate(() => [...document.querySelectorAll('#dishOptions fieldset')].some((f) => [...f.querySelectorAll('input[type=checkbox]')].length === 3 && [...f.querySelectorAll('input[type=checkbox]')].every((x) => x.checked))), "three toppings is the limit and all three are chosen");
  await p.click(`#dishOptions input[value="${t[1]}"]`); await p.click(`#dishOptions input[value="${t[2]}"]`);
  const fits = await p.evaluate(() => { const s = document.getElementById("dishOptions").getBoundingClientRect(), a = document.getElementById("dishOptionsAdd").getBoundingClientRect(); return s.bottom <= innerHeight + 1 && a.bottom <= innerHeight + 1 && document.documentElement.scrollWidth <= innerWidth; });
  ok(fits, "@390: the sheet and its Add button fit the screen, no sideways scroll");
  await p.click("#dishOptionsAdd");
  ok(await p.locator("#dishOptions").count() === 0, "Add closes the sheet");
  const keys = await cartKeys(p);
  ok(keys.length === 1 && keys[0][0].startsWith(chicken.id + "~") && keys[0][1] === 1, "the cart holds one configured line");
  await p.evaluate(() => document.getElementById("cartOpen").click());
  const row = await p.locator("#cartItems .cart-row").first().textContent();
  ok(row.includes("Half") && row.includes("Fried Onions") && row.includes("Extra Sahawiq") && row.includes((UNIT / 100).toFixed(2)), "the cart line names the choices and the configured price: " + row.replace(/\s+/g, " "));
  // Same choices again: one line, two dishes.
  await p.evaluate(() => { document.getElementById("cartClose").click(); document.getElementById("modalClose").click(); });
  await p.click(`[data-options="${chicken.id}"]`);
  await p.keyboard.press("Escape");
  ok(await p.locator("#dishOptions").count() === 0 && (await cartKeys(p)).length === 1, "Escape closes the sheet and adds nothing");

  // Checkout in stripe_test mode.
  await p.evaluate(() => document.getElementById("cartOpen").click());
  await p.evaluate(() => { if (!document.getElementById("checkoutModal").classList.contains("open")) document.getElementById("checkoutButton").click(); }); await p.waitForTimeout(300);
  ok(await p.locator("#coCard").isHidden(), "stripe_test: this page shows no card field; the card is typed on Stripe's page");
  ok(/^Place order and pay \$\d+\.\d\d$/.test((await p.locator("#placeOrder").textContent()).trim()), "D27: in Stripe mode too the button is \"Place order and pay $X\"");
  await p.fill("#coName", "Amal"); await p.fill("#coEmail", "amal@example.com"); await p.fill("#coPhone", "6135550180");
  await Promise.all([p.waitForURL(/azal_pay=success|menu\.html$/, { timeout: 15000 }).catch(() => {}), p.click("#placeOrder")]);
  await p.waitForSelector(".co-code", { timeout: 20000 }).catch(() => {});
  const po = sent.find((s) => s.u.endsWith("/rpc/place_order")).body;
  const line = po.p_items[0];
  ok(line.menu_item_id === chicken.id && line.quantity === 1 && line.options.length === 3, "place_order got the dish with its three choices");
  ok(!/price|cents/i.test(JSON.stringify(po.p_items)), "…and no price");
  const fn = sent.find((s) => s.u.endsWith("/functions/v1/stripe-checkout"));
  ok(fn && fn.body.order_id === ORDER_ID && fn.body.guest_email === "amal@example.com" && !("total_cents" in fn.body), "the payment function got the order id and the guest's email, never an amount");
  ok(stripe() === 1, "the guest went to Stripe's page once");
  ok(!p.url().includes("azal_pay"), "the return URL is cleaned up after reading it");
  const msg = await p.locator("#checkoutMessage").textContent();
  ok(msg.includes("Paid") && msg.includes("4172"), "back from Stripe: paid, with the pickup code, only after the database said paid: " + msg.slice(0, 80));
  ok(sent.filter((s) => s.u.endsWith("/rpc/azal_receipt")).length >= 2, "the page asked the database until the webhook had marked it paid");
  ok((await p.locator("#coReceipt").textContent()).includes("Extra Sahawiq"), "the receipt lists the dish's choices");
  ok((await cartKeys(p)).length === 0, "the cart is cleared once payment is confirmed");
  ok(await p.evaluate(() => sessionStorage.getItem("azal-stripe-pending")) === null, "the pending-payment note is gone");
  await p.close();
}
{ // coming back from Stripe without paying
  const { p } = await open();
  await p.click(`[data-add="${dishId(MANDI)}"]`);
  await p.evaluate((id) => { sessionStorage.setItem("azal-stripe-pending", JSON.stringify({ order_id: id, email: "a@example.com", code: 4172 })); }, ORDER_ID);
  await p.goto(base + "/menu.html?azal_pay=cancel&order=" + ORDER_ID);
  await p.waitForTimeout(600);
  ok((await p.locator("#coError").textContent()).includes("not completed"), "cancelled on Stripe: told plainly that nothing was charged");
  ok((await cartKeys(p)).length === 1, "…and the cart is still there");
  await p.goto(base + "/menu.html?azal_pay=success&order=00000000-0000-4000-8000-000000000000");
  await p.waitForTimeout(600);
  ok(!(await p.locator("#checkoutModal").evaluate((m) => m.classList.contains("open"))), "a success link for an order this tab did not start says nothing");
  await p.close();
}
{ // fake-card test mode still works with options
  const { p, sent } = await open({ mode: "test" });
  await p.click(`[data-options="${chicken.id}"]`); await p.click(`#dishOptions input[value="${HALF}"]`);
  await p.click(`#dishOptions input[value="${ONIONS}"]`);
  await p.click(`#dishOptions [data-opt="${SAHAWIQ}"][data-step="plus"]`); await p.click(`#dishOptions [data-opt="${SAHAWIQ}"][data-step="plus"]`);
  await p.click("#dishOptionsAdd");
  await p.evaluate(() => document.getElementById("cartOpen").click()); await p.evaluate(() => { if (!document.getElementById("checkoutModal").classList.contains("open")) document.getElementById("checkoutButton").click(); }); await p.waitForTimeout(300);
  ok(await p.locator("#coCard").isVisible(), "test mode: the test-card field is still there");
  await p.fill("#coName", "Amal"); await p.fill("#coEmail", "amal@example.com"); await p.fill("#coPhone", "6135550180"); await p.fill("#coCard", "4242 4242 4242 4242");
  await p.click("#placeOrder"); await p.waitForSelector(".co-code", { timeout: 10000 }).catch(() => {});
  ok(sent.some((s) => s.u.endsWith("/rpc/pay_order_test")) && !sent.some((s) => s.u.includes("stripe-checkout")), "test mode pays with the test card, Stripe is not called");
  await p.close();
}
{ // a server that ignores options (place_order v4) must never be paid at the wrong price
  const { p, sent } = await open({ mode: "test" });
  await p.unroute("https://fake.supabase.co/**");
  await p.route("https://fake.supabase.co/**", (r) => { const u = r.request().url(); let body = null; try { body = r.request().postDataJSON(); } catch {} sent.push({ u, body });
    if (u.endsWith("/rpc/place_order")) return r.fulfill({ json: { order_id: ORDER_ID, order_code: 1, pickup_at: "2026-11-26T17:25:00Z", subtotal_cents: chicken.priceCents, tax_cents: 0, total_cents: chicken.priceCents, payment_status: "unpaid" } });
    if (u.endsWith("/rpc/azal_payments_mode")) return r.fulfill({ status: 404, json: {} });
    return r.fulfill({ status: 404, json: {} }); });
  await p.click(`[data-options="${chicken.id}"]`); await p.click(`#dishOptions input[value="${HALF}"]`); await p.click("#dishOptionsAdd");
  await p.evaluate(() => document.getElementById("cartOpen").click()); await p.evaluate(() => { if (!document.getElementById("checkoutModal").classList.contains("open")) document.getElementById("checkoutButton").click(); }); await p.waitForTimeout(300);
  await p.fill("#coName", "Amal"); await p.fill("#coEmail", "amal@example.com"); await p.fill("#coPhone", "6135550180"); await p.fill("#coCard", "4242 4242 4242 4242");
  await p.click("#placeOrder"); await p.waitForTimeout(800);
  ok(!sent.some((s) => s.u.endsWith("/rpc/pay_order_test")), "an order priced without the chosen Half is NOT paid");
  ok((await p.locator("#coError").textContent()).includes("price"), "…and the guest is told a price changed");
  await p.close();
}
{ // Arabic: the sheet reads right-to-left with isolated prices
  const { p } = await open({ lang: "ar" });
  await p.click(`[data-options="${chicken.id}"]`);
  const t = await p.locator("#dishOptions").textContent();
  ok(t.includes("نصف") && t.includes("الحجم") && t.includes("⁦"), "Arabic: choices and group names in Arabic, prices as LTR isolates");
  await p.close();
}
await browser.close(); srv.close();
console.log(fails ? `${fails} failed` : "all passed"); process.exit(fails ? 1 : 0);
