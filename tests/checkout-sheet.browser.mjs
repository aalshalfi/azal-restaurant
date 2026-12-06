// #48 — the checkout sheet rebuilt to the owner-approved concept (docs/design-concepts/2026-12-03-checkout-*.png).
// Owner Decisions 26–31. Fake Supabase, no network. Run: node tests/checkout-sheet.browser.mjs
import { createRequire } from "node:module"; import http from "node:http"; import { readFileSync, existsSync } from "node:fs"; import { join, extname } from "node:path";
import { nullConfig } from "./null-config.mjs";
import { cartOf, ITEMS, MANDI, BREAD } from "./helpers/menu.mjs";
const require = createRequire(process.env.NODE_PATH ? join(process.env.NODE_PATH, "x") : import.meta.url); const { chromium } = require("playwright");
const root = new URL("..", import.meta.url).pathname;
const T = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".jpg": "image/jpeg", ".webp": "image/webp", ".png": "image/png", ".woff": "font/woff", ".woff2": "font/woff2" };
const srv = http.createServer((q, r) => { const p = join(root, decodeURIComponent(q.url.split("?")[0])); if (!existsSync(p)) { r.writeHead(404); return r.end(); } r.writeHead(200, { "Content-Type": T[extname(p)] || "application/octet-stream" }); r.end(readFileSync(p)); }).listen(0);
let fails = 0; const ok = (c, m) => { console.log((c ? "ok   " : "FAIL ") + m); if (!c) fails++; };
const b = nullConfig(await chromium.launch()); const base = `http://localhost:${srv.address().port}`;
const RULE = { step_points: 10000, cents_per_step: 1000, max_steps: 20 };
const ORDER_ID = "9f3c2a10-0000-4000-8000-000000000001";
const simple = ITEMS.filter((d) => !d.options || !d.options.length).slice(0, 15).map((d) => [d.slug, 1]);

async function open({ lang = "en", signedIn = false, balance = 30000, cart = [[MANDI, 1]], w = 390, h = 844, serverTotal = null, track = null, pay = null } = {}) {
  const p = await b.newPage({ viewport: { width: w, height: h }, timezoneId: "America/Toronto" }); const sent = [];
  await p.clock.setFixedTime(new Date("2026-11-26T17:00:00Z")); // 12:00 Toronto
  await p.route("**/supabase-config.js*", (r) => r.fulfill({ contentType: "text/javascript", body: 'window.AZAL_SUPABASE=Object.freeze({url:"https://fake.supabase.co",anonKey:"anon-test"});' }));
  await p.route("https://fake.supabase.co/**", async (r) => {
    const u = r.request().url(); let body = null; try { body = r.request().postDataJSON(); } catch {} sent.push({ u, body });
    if (u.endsWith("/rpc/azal_payments_mode") && pay) return r.fulfill({ json: { mode: pay } });
    if (u.endsWith("/rpc/redeem_options")) return r.fulfill({ json: { balance, ...RULE } });
    if (u.endsWith("/rpc/place_order")) {
      const sub = await p.evaluate(() => cartTotals([...cart.entries()]).sub); const d = body.p_redeem_points ? body.p_redeem_points / 10 : 0;
      const tax = Math.floor(((sub - d) * 1300 + 5000) / 10000); const total = serverTotal != null ? serverTotal : sub - d + tax;
      return r.fulfill({ json: { order_id: ORDER_ID, order_code: 482913, pickup_at: "2026-11-26T17:25:00Z", subtotal_cents: sub, discount_cents: d, tax_cents: serverTotal != null ? serverTotal - sub + d : tax, total_cents: total, status: "placed", payment_status: "unpaid" } });
    }
    if (u.endsWith("/rpc/pay_order_test")) return r.fulfill({ json: { order_id: body.p_order, outcome: "paid", total_cents: 1 } });
    if (u.endsWith("/rpc/azal_order_track") && track) return r.fulfill({ json: track });
    if (u.endsWith("/rpc/log_menu_photo_failure")) return r.fulfill({ status: 204, body: "" });
    return r.fulfill({ status: 404, json: {} });
  });
  await p.addInitScript(([l, s, c]) => { localStorage.setItem("azal-language", l); localStorage.setItem("azal-demo-cart-v1", JSON.stringify(c)); if (s) localStorage.setItem("azal-auth-v1", JSON.stringify({ access_token: "T", refresh_token: "R", expires_at: 4e12, user: { id: "u1", email: "sara@example.com" } })); }, [lang, signedIn, cartOf(cart)]);
  await p.goto(base + "/menu.html"); await p.waitForTimeout(300);
  await p.evaluate(() => document.getElementById("cartOpen").click());
  await p.waitForSelector("#placeOrder", { state: "attached" }); await p.waitForTimeout(400);
  return { p, sent };
}
const grand = (p) => p.evaluate(() => document.querySelector("#checkoutTotals .total-grand strong")?.textContent);
const btnAmt = (p) => p.evaluate(() => (document.getElementById("placeOrder").textContent.match(/\$[\d,.]+/) || [""])[0]);
const box = (p, s) => p.evaluate((sel) => { const r = document.querySelector(sel).getBoundingClientRect(); return { top: r.top, bottom: r.bottom, left: r.left, right: r.right }; }, s);
const cur = (p) => p.evaluate(() => Number(document.getElementById("coPoints").dataset.points || 0));

{ // D27(a)+(b): the bag opens ONE sheet in the decided order; a short order hugs its content (concept frame 1:
  // one item, a guest, Stripe's page takes the card). Measured on a 430×932 phone: on 390×844 this sheet is ~860px
  // of content, so it starts 28px from the top there (one scroll, button fixed), which frame 2 covers.
  const { p } = await open({ cart: [[MANDI, 1]], pay: "stripe_test", w: 430, h: 932 });
  ok(await p.evaluate(() => document.getElementById("checkoutModal").classList.contains("open")) && await p.evaluate(() => document.getElementById("cartDrawer").getAttribute("aria-hidden")) === "true", "D27: the bag opens the checkout sheet directly (no separate tray step)");
  const order = await p.evaluate(() => ["coItems", "pickup", "coPoints", "coFields", "checkoutTotals", "placeOrder"].map((id) => document.getElementById(id)).map((el, i, a) => i === 0 || (a[i - 1].compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING) ? 1 : 0).join(""));
  ok(order === "111111", "D27(b): items → pickup → points → details → one summary → the button, in that order");
  const panel = await box(p, ".checkout-panel");
  ok(panel.top > 60, `D27(a): a short order's sheet hugs its content (top at ${Math.round(panel.top)}px, not full height)`);
  ok(await grand(p) === await btnAmt(p) && /^Place order and pay \$/.test((await p.textContent("#placeOrder")).trim()), `D27(b): the button carries the summary's amount (${await btnAmt(p)})`);
  ok(await p.locator("#checkoutTotals .total-grand").count() === 1, "D27(b): one Total in the sheet");
  await p.close();
}
{ // D27(b): one amount, updated together when points change; D31: one compact line, − / + with words
  const { p } = await open({ signedIn: true, cart: [[MANDI, 2], [BREAD, 1]] });
  ok(await p.locator("input[name=coPts]").count() === 0 && await p.locator("#coPtsLess").isDisabled() && await p.locator("#coPtsMore").isEnabled(), "D31: no radios; − disabled at zero, + enabled");
  const before = await btnAmt(p);
  await p.click("#coPtsMore"); await p.waitForTimeout(80);
  ok(await cur(p) === 10000 && await grand(p) === await btnAmt(p) && await btnAmt(p) !== before, `D27: after +, summary and button both read ${await btnAmt(p)} (was ${before})`);
  ok(/Use points · \$10\.00/.test(await p.textContent("#coPtsUse")) && /You have 30,000 · using 10,000/.test(await p.textContent("#coPtsBalance")), "D31: the line says the amount in use and the balance");
  const line = await box(p, ".co-pts-line"); ok(line.bottom - line.top <= 72, `D31: the points control is one compact line (${Math.round(line.bottom - line.top)}px tall)`);
  await p.focus("#coPtsMore"); await p.keyboard.press("Enter"); await p.waitForTimeout(80);
  ok(await cur(p) === 20000, "D31: the stepper works from the keyboard");
  // D27(c): close with ✕, reopen: points and pickup kept
  const slot = await p.evaluate(() => { const r = [...document.querySelectorAll("input[name=pickup]")][2]; r.click(); return r.value; });
  await p.click("#modalClose"); await p.waitForTimeout(100);
  await p.evaluate(() => document.getElementById("cartOpen").click()); await p.waitForTimeout(400);
  ok(await cur(p) === 20000 && await p.evaluate(() => pickupState.choice) === slot && await p.evaluate(() => cart.size) === 2, "D27(c): ✕ then reopen: cart, pickup time and points just as they were");
  await p.keyboard.press("Escape"); await p.waitForTimeout(100);
  await p.evaluate(() => document.getElementById("cartOpen").click()); await p.waitForTimeout(400);
  ok(await cur(p) === 20000 && await p.evaluate(() => pickupState.choice) === slot, "D27(c): Escape then reopen: the same");
  await p.reload(); await p.waitForTimeout(300); await p.evaluate(() => document.getElementById("cartOpen").click()); await p.waitForTimeout(500);
  ok(await cur(p) === 20000 && await p.evaluate(() => pickupState.choice) === slot, "D27(c): a page refresh keeps the pickup time and the points for this tab");
  await p.close();
}
{ // D27(c): a kept pickup time that has passed is replaced, and the sheet says so
  const { p } = await open({ cart: [[MANDI, 1]] });
  await p.evaluate(() => { sessionStorage.setItem("azal-co-pickup", "600"); pickupState.keep = "600"; pickupState.choice = null; document.getElementById("modalClose").click(); document.getElementById("cartOpen").click(); });
  await p.waitForTimeout(300);
  ok(/The time you chose has passed/.test(await p.textContent("#pickupNote")) && await p.evaluate(() => pickupState.choice) !== "600", "a passed time is replaced by the nearest one, in one honest line");
  await p.close();
}
{ // D27(b) pinning: if the server prices the order differently, nothing is paid; the sheet shows the server's figure
  const { p, sent } = await open({ cart: [[MANDI, 1]], serverTotal: 9999 });
  await p.fill("#coName", "Amal"); await p.fill("#coEmail", "amal@example.invalid"); await p.fill("#coPhone", "343 999 0002"); await p.fill("#coCard", "4242 4242 4242 4242");
  const shown = await btnAmt(p);
  await p.click("#placeOrder"); await p.waitForTimeout(400);
  ok(!sent.some((s) => s.u.endsWith("/rpc/pay_order_test")), `a server total ($99.99) different from the button (${shown}) charges nothing`);
  ok(/now \$99\.99/.test(await p.textContent("#coError")) && await btnAmt(p) === "$99.99" && await grand(p) === "$99.99", "the sheet says the new total, and summary and button both show it");
  await p.fill("#coCard", "4242 4242 4242 4242"); await p.click("#placeOrder"); await p.waitForTimeout(400);
  ok(sent.filter((s) => s.u.endsWith("/rpc/pay_order_test")).length === 1 && sent.filter((s) => s.u.endsWith("/rpc/place_order")).length === 1, "pressing again pays that same order (no second order)");
  await p.close();
}
{ // D27(a): fifteen items on a short phone: one scroll, the button stays, the last line is never under it
  const { p } = await open({ cart: simple, w: 375, h: 667 });
  const sc = await p.evaluate(() => { const el = document.querySelector(".checkout-panel"); return el.scrollHeight > el.clientHeight; });
  ok(sc, "a long order scrolls inside the sheet");
  ok((await box(p, "#placeOrder")).bottom <= 667, "the button is on screen before scrolling");
  const lastRow = await p.evaluate(() => { const rows = document.querySelectorAll("#coItems .cart-row"); const r = rows[rows.length - 1]; r.scrollIntoView({ block: "end" }); const a = r.getBoundingClientRect(), f = document.querySelector(".co-foot").getBoundingClientRect(); return { rowBottom: a.bottom, footTop: f.top }; });
  ok(lastRow.rowBottom <= lastRow.footTop + 1, `the last line ends above the footer (${Math.round(lastRow.rowBottom)} ≤ ${Math.round(lastRow.footTop)})`);
  await p.evaluate(() => { const el = document.querySelector(".checkout-panel"); el.scrollTop = el.scrollHeight; });
  ok((await box(p, "#modalClose")).top >= 0 && (await box(p, "#placeOrder")).bottom <= 667, "scrolled to the end: ✕ and the button both on screen");
  await p.close();
}
{ // D28: guest first, no identity wall; D31: the ✕ never overlaps an input (320 px, Arabic and English)
  for (const lang of ["en", "ar"]) {
    const { p } = await open({ lang, w: 320, h: 640 });
    ok(await p.locator("#coWho").count() === 0 && await p.locator("#coName").isVisible() && await p.locator("#coWhoBack").isVisible(), `${lang} D28: the details are there at once with the quiet sign-in line, no wall`);
    const overlap = await p.evaluate(() => { const x = document.getElementById("modalClose").getBoundingClientRect(); return [...document.querySelectorAll(".checkout-panel input, .checkout-panel textarea, .checkout-panel .quantity-controls")].some((el) => { const r = el.getBoundingClientRect(); return r.width && !(r.right <= x.left || r.left >= x.right || r.bottom <= x.top || r.top >= x.bottom); }); });
    const xs = await box(p, "#modalClose");
    ok(!overlap && xs.right - xs.left >= 44 && xs.bottom - xs.top >= 44, `${lang} D31: the ✕ has its own 44 px target and overlaps no input`);
    ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth && document.querySelector(".checkout-panel").scrollWidth <= document.querySelector(".checkout-panel").clientWidth + 1), `${lang} @320: no sideways scroll`);
    // Concept: the words are inside the field; once filled, the short name stays visible and clear of the typed number.
    const empty = await p.evaluate(() => ({ ph: document.getElementById("coPhone").placeholder, label: document.querySelector("label[for=coPhone]").textContent }));
    await p.fill("#coPhone", "343 555 0142");
    const filled = await p.evaluate(() => { const i = document.getElementById("coPhone"), h = i.parentNode.querySelector(".co-in-short"), r = h.getBoundingClientRect(); const rg = document.createRange(); rg.selectNodeContents(i); const w = i.scrollWidth; const ir = i.getBoundingClientRect(); const cs = getComputedStyle(i); const textL = cs.textAlign === "right" ? ir.right - parseFloat(cs.paddingRight) - 110 : ir.left + parseFloat(cs.paddingLeft); return { shown: r.width > 0, text: h.textContent, clear: r.right <= textL || r.left >= textL + 110 }; });
    ok(empty.ph && empty.label.length > empty.ph.length && filled.shown && filled.text === empty.ph && filled.clear, `${lang}: the mobile field names itself inside ("${empty.ph}"), and keeps that name beside the typed number`);
    // D26: quantity first, at the reading start
    const q = await p.evaluate(() => { const row = document.querySelector("#coItems .cart-row"); const s = row.querySelector(".quantity-controls").getBoundingClientRect(), d = row.querySelector(".cart-line-dish").getBoundingClientRect(); return { first: row.firstElementChild.className, sx: s.left, dx: d.left }; });
    ok(q.first === "quantity-controls" && (lang === "ar" ? q.sx > q.dx : q.sx < q.dx), `${lang} D26: the stepper leads the line at the ${lang === "ar" ? "right" : "left"}`);
    await p.close();
  }
}
{ // D26: options under the dish, the line price last
  const { p } = await open({ cart: [[MANDI, 2]] });
  const row = await p.evaluate(() => [...document.querySelector("#coItems .cart-row").children].map((c) => c.className));
  ok(row.join(",") === "quantity-controls,cart-line-dish,cart-line-price", "D26: quantity → dish (options beneath) → price");
  await p.close();
}
{ // D29: the confirmation in the sheet carries no points pitch
  const { p } = await open({ cart: [[MANDI, 1]] });
  await p.fill("#coName", "Amal"); await p.fill("#coEmail", "amal@example.invalid"); await p.fill("#coPhone", "343 999 0002"); await p.fill("#coCard", "4242 4242 4242 4242");
  await p.click("#placeOrder"); await p.waitForTimeout(500);
  ok(/Paid/.test(await p.textContent("#checkoutMessage")) && await p.locator("#coJoinCard, .trk-points").count() === 0, "D29: no points invitation on the checkout confirmation");
  await p.close();
}

// D30: three photo states on the menu
async function menu({ img404 = [], slow = [] } = {}) {
  const p = await b.newPage({ viewport: { width: 390, height: 900 } }); const sent = [];
  await p.route("**/supabase-config.js*", (r) => r.fulfill({ contentType: "text/javascript", body: 'window.AZAL_SUPABASE=Object.freeze({url:"https://fake.supabase.co",anonKey:"anon-test"});' }));
  await p.route("https://fake.supabase.co/**", (r) => { let body = null; try { body = r.request().postDataJSON(); } catch {} sent.push({ u: r.request().url(), body }); return r.fulfill({ status: 404, json: {} }); });
  await p.route("**/assets/dishes/**", async (r) => {
    const u = r.request().url();
    if (img404.some((s) => u.includes(s))) return r.fulfill({ status: 404, body: "" });
    if (slow.some((s) => u.includes(s))) return; // never answers: stays loading
    return r.continue();
  });
  await p.addInitScript(() => localStorage.setItem("azal-language", "en"));
  await p.goto(base + "/menu.html"); await p.waitForSelector(".product-card");
  return { p, sent };
}
{ const withPhoto = ITEMS.filter((d) => d.image); const noPhoto = ITEMS.find((d) => !d.image);
  const broken = withPhoto[0], slow = withPhoto[1];
  const { p, sent } = await menu({ img404: [broken.image.split("/").pop()], slow: [slow.image.split("/").pop()] });
  await p.evaluate(() => document.querySelectorAll(".product-card").forEach((c) => c.scrollIntoView())); await p.waitForTimeout(2600);
  const st = (slug) => p.evaluate((s) => { const box = document.querySelector(`.product-card[data-slug="${s}"] .product-image`); return box ? { cls: box.className, img: !!box.querySelector("img"), card: !!box.querySelector(".dish-photo-soon"), text: box.textContent.trim() } : null; }, slug);
  const sl = await st(slow.slug), br = await st(broken.slug), np = await st(noPhoto.slug);
  ok(sl && /is-loading/.test(sl.cls) && sl.img && !sl.card, "D30 loading: the photo's space shimmers, no card, no broken icon");
  ok(np && /is-empty/.test(np.cls) && np.card && /Photo coming soon/.test(np.text), "D30 no photo: the designed AZAL card with its words");
  ok(br && /is-failed/.test(br.cls) && br.card && !br.img, "D30 failed: after one retry, the same designed card (no broken image)");
  const logs = sent.filter((s) => s.u.endsWith("/rpc/log_menu_photo_failure"));
  ok(logs.length === 1 && logs[0].body.p_item === broken.id && logs[0].body.p_cause === "load_error", "D30: the failure is logged once, dish id and cause class only");
  ok(await p.evaluate((slug) => AZAL_MENU.items.find((i) => i.slug === slug).image !== "", broken.slug), "D30: the catalogue still says the dish has a photo");
  const h = await p.evaluate(() => [...document.querySelectorAll("#productGrid .product-image")].slice(0, 6).map((e) => Math.round(e.getBoundingClientRect().height)));
  ok(h.every((x) => x > 0), "D30: every photo box keeps its size (no layout shift)");
  await p.close();
}

// D29: the private tracking page's points card
const ID = "a1b2c3d4-0000-4000-8000-000000000002", TOKEN = "e".repeat(64);
const trk = (set) => Object.assign({ order_id: ID, order_code: 762593, branch_en: "Ottawa", status: "placed", payment_status: "paid", placed_at: new Date().toISOString(), pickup_at: new Date(Date.now() + 1.2e6).toISOString(),
  items: [{ name_en: "Adeni Chai", quantity: 1, line_total_cents: 475, options: [] }], subtotal_cents: 475, discount_cents: 0, tax_cents: 62, tip_cents: 0, total_cents: 537 }, set);
async function orderPage({ data, lang = "en", signedIn = false, path = `order.html?o=${ID}&t=${TOKEN}` }) {
  const p = await b.newPage({ viewport: { width: 390, height: 900 } });
  await p.route("**/supabase-config.js*", (r) => r.fulfill({ contentType: "text/javascript", body: 'window.AZAL_SUPABASE=Object.freeze({url:"https://fake.supabase.co",anonKey:"anon"});' }));
  await p.route("https://fake.supabase.co/**", (r) => r.request().url().includes("azal_order_track") ? r.fulfill({ json: data }) : r.fulfill({ status: 401, json: {} }));
  await p.addInitScript(([l, s]) => { localStorage.setItem("azal-language", l); if (s) localStorage.setItem("azal-auth-v1", JSON.stringify({ access_token: "T", refresh_token: "R", expires_at: 4e12, user: { id: "u1", email: "m@example.com" } })); }, [lang, signedIn]);
  await p.goto(`${base}/${path}`); await p.waitForSelector(".trk"); await p.waitForTimeout(200);
  return p;
}
{ let p = await orderPage({ data: trk({ guest_points: { state: "pending", points: null } }) });
  ok(/Collect points from this order/.test(await p.textContent(".trk-points")) && /Points pending/.test(await p.textContent(".trk-points")) && !/\d/.test(await p.textContent(".trk-points p:not(.trk-pts-kicker)")), "D29 before pickup: the card, \"points pending\", no number");
  await p.close();
  p = await orderPage({ data: trk({ status: "handed_over", handed_over_at: new Date().toISOString(), guest_points: { state: "ready", points: 168 } }) });
  ok(/earned 168 points/.test(await p.textContent(".trk-points")) && await p.getAttribute(".trk-pts-go", "href") === "member.html#signin" && await p.locator(".trk-pts-later").isVisible(), "D29 after pickup: this order's 168 points, Sign in to collect, Not now");
  await p.click(".trk-pts-later"); await p.waitForTimeout(100);
  ok(await p.locator(".trk-points").count() === 0, "Not now hides the card");
  await p.reload(); await p.waitForSelector(".trk"); await p.waitForTimeout(200);
  ok(await p.locator(".trk-points").count() === 0, "…and it is not asked again for this order");
  await p.close();
  p = await orderPage({ data: trk({ guest_points: { state: "claimed", points: 168 } }) });
  ok(await p.locator(".trk-points").count() === 0, "D29: already collected: no card");
  await p.close();
  p = await orderPage({ data: trk({ guest_points: null }), signedIn: true, path: `order.html?o=${ID}` });
  ok(await p.locator(".trk-points").count() === 0, "D29: a member's own order: no guest card");
  await p.close();
  p = await orderPage({ data: trk({ guest_points: { state: "ready", points: 1680 } }), lang: "ar" });
  ok(/كسب هذا الطلب 1,680 نقطة/.test(await p.textContent(".trk-points")) && await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "D29 Arabic: the card reads in Arabic with Latin digits, no sideways scroll");
  await p.close();
}
await b.close(); srv.close(); if (fails) { console.log(fails + " failed"); process.exit(1); } else console.log("all passed");
