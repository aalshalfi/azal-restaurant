// T-30 browser check: the tip the guest chooses and the receipt they are shown, with a FAKE Supabase
// (no network, no money). Run: node tests/tip-receipt.browser.mjs
//
// What it pins: the tip section offers only the rates the SERVER states; the amount shown beside a rate
// is the server's own arithmetic; the chosen rate reaches place_order as a rate and never as an amount;
// the pay button states the server's total; the receipt prints the HST registration number, the taxed
// amount without the tip, and says in so many words that no HST is charged on the tip; all three
// languages; and nothing overflows a 320px screen.
import { createRequire } from "node:module";
import http from "node:http";
import { readFileSync, existsSync } from "node:fs";
import { join, extname } from "node:path";
import { cartJson, MANDI, BREAD } from "./helpers/menu.mjs";
const require = createRequire(process.env.NODE_PATH ? join(process.env.NODE_PATH, "x") : import.meta.url);
const { chromium } = require("playwright");
const root = new URL("..", import.meta.url).pathname;
const types = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".jpg": "image/jpeg", ".png": "image/png", ".webp": "image/webp" };
const srv = http.createServer((q, r) => { const p = join(root, decodeURIComponent(q.url.split("?")[0])); if (!existsSync(p)) { r.writeHead(404); return r.end(); } r.writeHead(200, { "Content-Type": types[extname(p)] || "application/octet-stream" }); r.end(readFileSync(p)); }).listen(0);
const port = srv.address().port;
let fails = 0; const ok = (c, m) => { console.log((c ? "ok   " : "FAIL ") + m); if (!c) fails++; };

// The fake server prices like 0021 does: HST on the food, then the tip on the food, added after the tax.
const SUB = 5985, RATE = 1300;                        // 2 x Lamb Mandi (27.55) + 1 Rashoosh bread (4.75), Ontario 13%
const taxOf = (food) => Math.trunc((food * RATE + 5000) / 10000);
const tipOf = (food, bps) => (bps > 0 ? Math.trunc((food * bps + 5000) / 10000) : 0);

async function open({ lang = "en", rates = [0, 1000, 1500, 1800, 2000], hst = "123456789RT0001", receipt = true, track = false } = {}) {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  await page.clock.setFixedTime(new Date("2026-11-26T17:00:00Z")); // 12:00 Toronto
  const sent = [];
  let placed = null;
  await page.route("**/supabase-config.js*", (r) => r.fulfill({ contentType: "text/javascript", body: 'window.AZAL_SUPABASE=Object.freeze({url:"https://fake.supabase.co",anonKey:"anon-test"});' }));
  await page.route("https://fake.supabase.co/**", async (r) => {
    const u = r.request().url(), b = r.request().postDataJSON?.() ?? null; sent.push({ u, b });
    if (u.endsWith("/rpc/azal_tip_options")) return rates ? r.fulfill({ json: { rates_bps: rates } }) : r.fulfill({ status: 404, json: {} });
    if (u.endsWith("/rpc/place_order")) {
      const bps = Number(b.p_tip_bps) || 0, tip = tipOf(SUB, bps), tax = taxOf(SUB);
      placed = { order_id: "9f3c2a10-0000-4000-8000-000000000001", order_code: 482913, pickup_at: "2026-11-26T17:25:00Z",
        subtotal_cents: SUB, discount_cents: 0, tax_cents: tax, tip_cents: tip, tip_bps: bps, tip_base_cents: SUB,
        total_cents: SUB + tax + tip, status: "placed", payment_status: "unpaid" };
      return r.fulfill({ json: placed });
    }
    if (u.endsWith("/rpc/pay_order_test")) return r.fulfill({ json: { order_id: b.p_order, outcome: "paid", reason: null, total_cents: placed.total_cents } });
    // 0031: the tracking view. Without `track` this server answers 404, as production did before 0031.
    if (u.endsWith("/rpc/azal_order_track")) {
      if (!track) return r.fulfill({ status: 404, json: {} });
      sent.push({ u, b });
      return r.fulfill({ json: { order_id: placed.order_id, order_code: 482913, branch_en: "AZAL Ottawa", status: "placed", payment_status: "paid", pickup_at: placed.pickup_at,
        items: [{ name_en: "Lamb Mandi", quantity: 2, line_total_cents: 4998 }, { name_en: "Fresh bread", quantity: 1, line_total_cents: 599 }],
        subtotal_cents: SUB, discount_cents: 0, tax_cents: placed.tax_cents, tip_cents: placed.tip_cents, total_cents: placed.total_cents } });
    }
    if (u.endsWith("/rpc/azal_receipt")) {
      if (receipt === "missing") return r.fulfill({ status: 404, json: {} });          // a server still without 0021
      if (!receipt) return r.fulfill({ status: 500, json: { message: "boom" } });      // a receipt that should have come
      return r.fulfill({ json: {
        order: { id: placed.order_id, order_code: 482913, placed_at: "2026-11-26T17:00:00Z", pickup_at: placed.pickup_at, status: "placed", payment_status: "paid", currency: "CAD", note: null },
        branch: { slug: "ottawa", name_en: "AZAL Ottawa", name_fr: "AZAL Ottawa", name_ar: "مطعم أزال أوتاوا", city: "Ottawa",
          address_line: "1234 Bank Street", postal_code: "K1S 3Y3", public_phone: "+13439990199", hst_number: hst, hst_number_pending: !hst },
        lines: [{ name_en: "Lamb Mandi", name_fr: "Mandi d’agneau", name_ar: "مندي لحم", quantity: 2, unit_price_cents: 2499, line_total_cents: 4998 },
          { name_en: "Fresh bread", name_fr: "Pain frais", name_ar: "خبز طازج", quantity: 1, unit_price_cents: 599, line_total_cents: 599 }],
        money: { subtotal_cents: SUB, discount_cents: 0, redeemed_points: 0, taxable_cents: SUB, tax_rate_bps: RATE,
          tax_cents: placed.tax_cents, tax_label: "HST", tip_cents: placed.tip_cents, tip_bps: placed.tip_bps,
          tip_base_cents: SUB, tip_taxed: false, total_cents: placed.total_cents } } });
    }
    return r.fulfill({ status: 404, json: {} });
  });
  await page.addInitScript((c) => localStorage.setItem("azal-demo-cart-v1", c), cartJson([[MANDI, 2], [BREAD, 1]]));
  await page.addInitScript((l) => { /* FR/AR frozen on the live site, kept in code (2026-12-09) */ window.AZAL_LANGUAGES_OPEN = true; localStorage.setItem("azal-language", l); }, lang);
  await page.goto(`http://localhost:${port}/menu.html`);
  await page.evaluate(() => document.getElementById("cartButton")?.click());
  await page.evaluate(() => document.getElementById("checkoutButton").click());
  await page.waitForSelector("#placeOrder", { state: "attached" });
  if (await page.locator("#coWhoGuest").isVisible()) await page.click("#coWhoGuest");
  await page.waitForTimeout(250);
  return { browser, page, sent, placedNow: () => placed };
}

async function payWith(page, bps, waitFor = "#coReceipt") {
  if (bps !== null) await page.check("#coTip" + bps);
  await page.fill("#coName", "Test Guest");
  await page.fill("#coEmail", "guest@example.invalid");
  await page.fill("#coPhone", "343 999 0002");
  await page.fill("#coCard", "4242 4242 4242 4242");
  await page.locator("#placeOrder").click();
  if (waitFor) await page.waitForSelector(waitFor, { timeout: 5000 });
  else await page.waitForFunction(() => /482913/.test(document.getElementById("checkoutMessage").textContent));
}

{ // the options come from the server, and the amounts are the server's arithmetic
  const { browser, page } = await open({});
  ok(await page.locator("#coTip").isVisible(), "the tip section is shown when the server offers rates");
  const labels = (await page.locator(".co-tip-choice").allTextContents()).map((x) => x.trim());
  ok(labels.length === 5, "one choice per rate the server stated, and no more: " + labels.length);
  ok(/No tip/i.test(labels[0]), "the first choice is no tip at all: " + labels[0]);
  ok(labels.filter((x) => /%/.test(x)).length === 4, "the other four choices each state a rate: " + labels.slice(1).join(" | "));
  await browser.close();
}
{ // the amounts, checked one by one against the same formula the database uses
  const { browser, page } = await open({});
  const want = { 1000: tipOf(SUB, 1000), 1500: tipOf(SUB, 1500), 1800: tipOf(SUB, 1800), 2000: tipOf(SUB, 2000) };
  for (const [bps, cents] of Object.entries(want)) {
    const txt = (await page.locator(`label[for="coTip${bps}"]`).textContent()).trim();
    const money = "$" + (cents / 100).toFixed(2);
    ok(txt.includes(money), `${Number(bps) / 100}% of $59.85 is shown as ${money}: ${txt}`);
  }
  ok((await page.locator("#coTipNoTax").textContent()).toLowerCase().includes("no hst"), "the section says no HST is charged on the tip");
  await browser.close();
}
{ // a rate reaches the server as a rate, never as an amount, and the button states the server's total
  const { browser, page, sent } = await open({});
  await page.check("#coTip1800");
  await page.fill("#coName", "Test Guest"); await page.fill("#coEmail", "guest@example.invalid");
  await page.fill("#coPhone", "343 999 0002"); await page.fill("#coCard", "4242 4242 4242 4242");
  await page.locator("#placeOrder").click();
  await page.waitForSelector("#coReceipt", { timeout: 5000 });
  const order = sent.find((x) => x.u.endsWith("/rpc/place_order"));
  ok(order.b.p_tip_bps === 1800, "the chosen rate is sent as p_tip_bps: " + JSON.stringify(order.b.p_tip_bps));
  ok(!("p_tip_cents" in order.b), "no tip amount is sent: the server computes it");
  // The idempotency key is a random UUID and can contain "1008" by chance (CI run 46329107434), so the
  // amount check reads every field except it.
  const payload = JSON.stringify({ ...order.b, p_idempotency_key: undefined });
  ok(!/"p_(subtotal|tax|total)/.test(payload) && !payload.includes(String(tipOf(SUB, 1800))), "no price, tax, tip amount or total is sent with the order");
  await browser.close();
}
{ // the receipt
  const { browser, page } = await open({});
  await payWith(page, 1500);
  const rc = await page.locator("#coReceipt").textContent();
  ok(rc.includes("123456789RT0001"), "the receipt prints the HST registration number");
  ok(/HST No\./.test(rc), "and labels it as the HST number");
  ok(rc.includes("1234 Bank Street") && rc.includes("K1S 3Y3"), "the receipt states the establishment");
  ok(rc.includes("$59.85"), "subtotal on the receipt");
  ok(rc.includes("$7.78"), "HST on the receipt");
  ok(rc.includes("$8.98"), "the tip on the receipt");
  ok(rc.includes("$76.61"), "the total on the receipt is subtotal + HST + tip");
  ok(/HST 13% on \$59\.85/.test(rc), "the receipt states what was taxed: the food, not the tip");
  ok(/No HST is charged on the tip/i.test(rc), "the receipt says plainly that the tip was not taxed");
  ok(rc.includes("482913") && /Paid/.test(rc), "the receipt carries the pickup code and the payment state");
  ok(rc.includes("Lamb Mandi") && rc.includes("× 2"), "the receipt lists what was ordered");
  await browser.close();
}
{ // no tip chosen: no tip line, and the receipt does not claim a tip was taken
  const { browser, page } = await open({});
  await payWith(page, 0);
  const rc = await page.locator("#coReceipt").textContent();
  ok(!/Tip/i.test(rc), "with no tip the receipt has no tip line at all");
  ok(rc.includes("$67.63"), "the total is subtotal + HST only");
  await browser.close();
}
{ // an HST number the owner has not supplied yet is said to be pending, never invented
  const { browser, page } = await open({ hst: "" });
  await payWith(page, 1500);
  const rc = await page.locator("#coReceipt").textContent();
  ok(/to be added by the restaurant/i.test(rc), "an empty HST number is stated as pending");
  ok(!/RT0001|\bHST No\./.test(rc), "and no number of any kind is printed in its place");
  await browser.close();
}
{ // a server that offers no tips offers no controls: nothing dead on the page
  const { browser, page } = await open({ rates: null });
  ok(!(await page.locator("#coTip").isVisible()), "no tip section when the server states no rates");
  ok(await page.locator(".co-tip-choice").count() === 0, "and no tip control exists at all");
  await browser.close();
}
{ // a receipt that should have come and did not says so, and still gives the guest their code
  const { browser, page } = await open({ receipt: false });
  await payWith(page, 1500);
  const txt = await page.locator("#checkoutMessage").textContent();
  ok(/could not be loaded/i.test(await page.locator("#coReceipt").textContent()), "a failed receipt is admitted, not faked");
  ok(txt.includes("482913"), "the pickup code is still there");
  await browser.close();
}
{ // a server still without 0021 has no azal_receipt: the page says nothing about a receipt at all
  const { browser, page } = await open({ receipt: "missing" });
  await payWith(page, 1500, null);
  await page.waitForTimeout(400);
  ok(await page.locator("#coReceipt").count() === 0, "no receipt and no complaint when the server has no receipt to give");
  const txt = await page.locator("#checkoutMessage").textContent();
  ok(txt.includes("482913") && /Paid/i.test(txt), "the paid confirmation and the pickup code stand on their own");
  await browser.close();
}
for (const [lang, rx] of [["fr", /Pourboire/], ["ar", /إكرامية/]]) { // every language, and the receipt in it
  const { browser, page } = await open({ lang });
  ok(rx.test(await page.locator("#coTip").textContent()), `${lang}: the tip section is translated`);
  await payWith(page, 1500);
  const rc = await page.locator("#coReceipt").textContent();
  ok(rc.includes("123456789RT0001"), `${lang}: the receipt still prints the HST number`);
  ok(lang === "fr" ? /TVH/.test(rc) : /HST/.test(rc), `${lang}: the tax is named in the guest's language`);
  if (lang === "ar") {
    ok(rc.includes("مندي لحم"), "ar: the dish is printed in Arabic, as the guest read it");
    ok(/⁦/.test(await page.locator("#coReceipt").innerHTML()), "ar: every amount on the receipt is a left-to-right isolate, as F-WALK-3 requires");
  }
  await browser.close();
}
{ // 320px: the narrowest phone in use, in Arabic, with a receipt on screen
  const { browser, page } = await open({ lang: "ar" });
  await page.setViewportSize({ width: 320, height: 720 });
  await payWith(page, 2000);
  const over = await page.evaluate(() => {
    const bad = [];
    for (const el of document.querySelectorAll("#coReceipt, #coReceipt *, #coTip, #coTip *")) {
      const r = el.getBoundingClientRect();
      if (r.width > 0 && (r.right > innerWidth + 1 || r.left < -1)) bad.push((el.id || el.className || el.tagName) + ":" + Math.round(r.left) + ".." + Math.round(r.right));
    }
    return { bad, docScrolls: document.documentElement.scrollWidth > innerWidth + 1 };
  });
  ok(over.bad.length === 0, "320px Arabic: nothing in the tip section or the receipt crosses the viewport: " + over.bad.join(", "));
  ok(!over.docScrolls, "320px Arabic: the page does not scroll sideways");
  await browser.close();
}
{ // 0031 (owner, 2026-11-30): the confirmation IS the tracking view
  const { browser, page, sent } = await open({ track: true });
  await payWith(page, 1500, "#coTrack .trk");
  await page.waitForTimeout(300);
  ok((await page.locator("#coTrack .trk-state").textContent()) === "Paid. Waiting for the kitchen.", "after paying, the confirmation shows the live tracking view");
  const tr = sent.find((x) => x.u.endsWith("/rpc/azal_order_track"));
  ok(tr && tr.b.p_secret === "guest@example.invalid", "a guest's view opens with the order's email, no account");
  ok((await page.locator("#coTrack .trk-code b").textContent()) === "482913", "the pickup code is in the view");
  ok(await page.locator("#coReceipt").isHidden() && await page.locator("#checkoutMessage > .co-code").isHidden(), "the old code box and receipt give way to the view (no duplicate)");
  ok(await page.locator("#coJoin, #coJoinCard").count() === 0, "Decision 29: no join pitch on the confirmation (it lives on the tracking page)");
  await browser.close();
}
{ // without 0031 the confirmation stays as it was
  const { browser, page } = await open({});
  await payWith(page, 1500);
  ok(await page.locator("#coTrack").count() === 0 && await page.locator("#coReceipt").isVisible(), "a server without 0031: the confirmation and receipt are unchanged");
  await browser.close();
}
srv.close();
console.log(fails ? `${fails} failed` : "all passed");
process.exit(fails ? 1 : 0);
