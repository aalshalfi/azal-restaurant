// Live end-to-end on STAGING with Stripe in TEST MODE (run by the Staging migrations workflow, action
// "stripe-e2e"; never by CI on a pull request). It uses the shipped checkout.js and dish-options.js against
// the real staging project and Stripe's real hosted test page:
//   payments_mode -> stripe_test (staging only) -> a guest orders a configured Chicken Mandi priced by the
//   database -> the stripe-checkout Edge Function opens a Checkout Session -> Chromium pays on Stripe's page
//   with the test card 4242 4242 4242 4242 -> Stripe calls the stripe-webhook function -> the order is paid,
//   at exactly its total, with its options, and 0022's latch stays open.
// No card number other than Stripe's public test card is used; no real money can move (test keys only).
//
// Env: STAGING_DB_URL (staging only; the workflow's guard refuses production), SITE_ORIGIN (one of the
// origins in the function's AZAL_SITE_ORIGINS secret). The staging URL and publishable key come from
// supabase-config.js, where they are public by design.
import { execFileSync } from "node:child_process";
import { readFileSync, mkdirSync } from "node:fs";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const root = new URL("../..", import.meta.url).pathname;
const C = require(root + "checkout.js");
const O = require(root + "dish-options.js");

const DB = process.env.STAGING_DB_URL;
const ORIGIN = String(process.env.SITE_ORIGIN || "").replace(/\/+$/, "");
if (!DB || !ORIGIN) { console.error("set STAGING_DB_URL and SITE_ORIGIN"); process.exit(2); }
const cfg = readFileSync(root + "supabase-config.js", "utf8");
const block = /var STAGING = \{([\s\S]*?)\};/.exec(cfg);
const URL_ = block && /url:\s*"([^"]+)"/.exec(block[1]);
const KEY = block && /anonKey:\s*"([^"]+)"/.exec(block[1]);
if (!URL_ || !KEY) { console.error("STAGING url/anonKey not found in supabase-config.js"); process.exit(2); }
const SUPA = URL_[1], ANON = KEY[1];

let fails = 0; const ok = (c, m) => { console.log((c ? "PASS  " : "FAIL  ") + m); if (!c) fails++; return c; };
const psql = (sql) => execFileSync("psql", [DB, "-X", "-q", "-t", "-A", "-v", "ON_ERROR_STOP=1", "-c", sql], { encoding: "utf8" }).trim();
const shots = root + "e2e-shots"; mkdirSync(shots, { recursive: true });

// 1. Staging only: Stripe test mode on. 0023 keeps this from latching staging.
psql(`update public.app_settings set value = 'stripe_test', updated_at = now() where key = 'payments_mode'`);
ok(psql(`select locked::text from public.azal_payments_lock`) === "false", "staging's production latch is open after switching to stripe_test");

// 2. The dish as the storefront has it, from the database.
const groups = JSON.parse(psql(`select coalesce(json_agg(json_build_object('id', g.id, 'required', g.required, 'min', g.min_select, 'max', g.max_select,
  'name', json_build_object('en', g.name_en), 'choices', (select json_agg(json_build_object('id', o.id, 'name', json_build_object('en', o.name_en), 'maxQty', o.max_quantity,
  'deltaCents', bp.price_delta_cents) order by o.sort_order) from public.menu_item_options o join public.branch_option_prices bp on bp.option_id = o.id and bp.branch_slug = 'ottawa' where o.group_id = g.id and o.active))
  order by g.sort_order), '[]') from public.menu_item_option_groups g join public.menu_items mi on mi.id = g.menu_item_id where mi.slug = 'chicken-mandi'`));
const base = JSON.parse(psql(`select json_build_object('id', mi.id, 'priceCents', bmi.price_cents) from public.menu_items mi join public.branch_menu_items bmi on bmi.menu_item_id = mi.id and bmi.branch_slug = 'ottawa' where mi.slug = 'chicken-mandi'`) || "null");
if (!ok(base && groups.length > 0, "Chicken Mandi is on the staging menu with its options")) process.exit(1);
const chicken = { ...base, groups };
const find = (en) => { for (const g of groups) for (const c of g.choices || []) if (c.name.en === en) return c.id; return null; };
const sel = new Map([[find("Half"), 1]]); if (find("Fried Onions")) sel.set(find("Fried Onions"), 1);
if (!ok(!sel.has(null), "the Half size is offered at Ottawa")) process.exit(1);
const key = O.keyOf(chicken.id, sel);
const shown = O.unitCents(chicken, O.parseKey(key).sel);

// 3. The shipped checkout client against staging. A browser sends its Origin itself; here we state it.
const fetchWithOrigin = (u, o = {}) => fetch(u, String(u).includes("/functions/v1/") ? { ...o, headers: { ...(o.headers || {}), Origin: ORIGIN } } : o);
const co = C.createCheckout({ config: { url: SUPA, anonKey: ANON }, fetch: fetchWithOrigin, getToken: async () => null });
ok(await co.paymentsMode() === "stripe_test", "the page is told to pay on Stripe");
const email = `staging-e2e-${Date.now()}@example.com`;
const guest = { name: "Staging E2E", email };
// Staging had no pickup hours, so every time was "closed". Load the staging sample hours (the same rows as
// supabase/seed/staging-sample-menu.sql: 11:00-21:00 daily, illustrative) only where a day has none.
const added = psql(`with ins as (insert into public.branch_hours (branch_slug, weekday, opens_local, closes_local, closed)
  select 'ottawa', d, time '11:00', time '21:00', false from generate_series(0, 6) d on conflict (branch_slug, weekday) do nothing returning 1)
  select count(*) from ins`);
if (added !== "0") console.log("      loaded staging sample pickup hours for " + added + " day(s) that had none");
console.log("      Ottawa hours on staging: " + (psql(`select coalesce(string_agg(weekday || ' ' || opens_local || '-' || closes_local || case when closed then ' closed' else '' end, ', ' order by weekday), 'none') from public.branch_hours where branch_slug = 'ottawa'`) || "none")
  + "  (timezone " + (psql(`select coalesce((select timezone from public.branches where slug = 'ottawa'), 'missing')`)) + ")");
let order = null, lastErr = null;
for (const plan of [{ choice: "asap" }, { choice: 12 * 60, day: "tomorrow" }, { choice: 13 * 60, day: "tomorrow" }]) {
  try { order = await co.place({ cart: new Map([[key, 1]]), ...plan, nowMs: Date.now(), guest, phone: "+16135550180" }); break; }
  catch (e) { lastErr = e; console.log("      (order " + JSON.stringify(plan) + " refused: " + (e.code || e.message) + ")"); }
}
if (!ok(order && order.order_id, "the order is placed" + (order ? "" : ": " + (lastErr && (lastErr.code || lastErr.message))))) process.exit(1);
ok(order.subtotal_cents === shown, `the database priced the configured dish at $${(order.subtotal_cents / 100).toFixed(2)}, the price the page shows`);
ok(psql(`select string_agg(x.option_name_en_snapshot, ',' order by x.option_name_en_snapshot) from public.order_item_options x join public.order_items i on i.id = x.order_item_id where i.order_id = '${order.order_id}'`).includes("Half"),
  "the order lines carry the chosen size");

// 4. The deployed stripe-checkout function opens Stripe's hosted page.
let sess = null;
try { sess = await co.stripeSession({ guestEmail: email, returnPath: "/menu.html", lang: "en" }); }
catch (e) { console.log("      stripe-checkout refused: " + (e.code || e.message)); }
if (!ok(sess && /^https:\/\/checkout\.stripe\.com\//.test(sess.url), "the stripe-checkout function returns a Stripe Checkout page")) process.exit(1);
ok(psql(`select count(*) from public.payment_sessions where order_id = '${order.order_id}' and session_id like 'cs_test_%'`) === "1", "a test-mode session is recorded for the order");

// 5. Pay on Stripe's real test page with Stripe's public test card.
const { chromium } = require("playwright");
const browser = await chromium.launch();
const page = await browser.newPage({ locale: "en-CA" });
let returned = false;
try {
  await page.goto(sess.url, { waitUntil: "load", timeout: 60000 });
  // Stripe's hosted page renders its fields late and may put them in a frame: look in every frame, by id or name.
  const inAnyFrame = async (sels) => {
    for (const f of page.frames()) for (const sl of sels) {
      const l = f.locator(sl);
      try { if (await l.count() && await l.first().isVisible()) return l.first(); } catch { /* detached frame */ }
    }
    return null;
  };
  const CARD = ["#payment-numberInput", "#cardNumber", "input[name=cardNumber]", "input[name=cardnumber]", "input[autocomplete='cc-number']"];
  const deadline = Date.now() + 60000;
  let card = null;
  while (!card && Date.now() < deadline) {
    const acc = await inAnyFrame(["[data-testid='card-accordion-item-button']", "button[value=card]", "[data-testid='card-tab']"]);
    if (acc) { try { await acc.click({ timeout: 3000 }); } catch { /* already open */ } }
    card = await inAnyFrame(CARD);
    if (!card) await page.waitForTimeout(1500);
  }
  if (!card) {
    const dump = [];
    for (const f of page.frames()) {
      let fields = [];
      try { fields = await f.$$eval("input, select, button", (els) => els.slice(0, 40).map((e) => e.tagName.toLowerCase() + (e.id ? "#" + e.id : "") + (e.name ? "[name=" + e.name + "]" : "") + (e.getAttribute("data-testid") ? "[testid=" + e.getAttribute("data-testid") + "]" : "") + (e.tagName === "BUTTON" ? "{" + (e.textContent || "").trim().slice(0, 30) + "}" : ""))); } catch { /* detached */ }
      dump.push(String(f.url()).slice(0, 90) + " -> " + fields.join(" "));
    }
    let text = ""; try { text = (await page.locator("body").innerText()).replace(/\s+/g, " ").slice(0, 400); } catch { /* no body */ }
    console.log("      Stripe page title: " + (await page.title()) + "\n      text: " + text + "\n      frames:\n        " + dump.join("\n        "));
    throw new Error("the card field never appeared");
  }
  const fill = async (sels, v) => { const l = await inAnyFrame([].concat(sels)); if (l) { await l.fill(v); return true; } return false; };
  await fill(["#email", "input[name=email]"], email);
  await card.fill("4242 4242 4242 4242");
  // Stripe's newer page puts the card in a Payment Element (ids payment-*Input) and picks the billing country from
  // the visitor's location, so the postal code is set after the country, in that country's format.
  await fill(["#payment-expiryInput", "#cardExpiry", "input[name=cardExpiry]", "input[name=exp-date]"], "1234");
  await fill(["#payment-cvcInput", "#cardCvc", "input[name=cardCvc]", "input[name=cvc]"], "123");
  await fill(["#payment-nameInput", "#billingName", "input[name=billingName]"], "Staging E2E");
  const country = await inAnyFrame(["#payment-countryInput", "#billingCountry", "select[name=billingCountry]"]);
  let cc = "";
  if (country) { try { await country.selectOption("CA"); } catch { /* keep the default */ } try { cc = await country.inputValue(); } catch { /* unknown */ } }
  await fill(["#payment-postalCodeInput", "#billingPostalCode", "input[name=billingPostalCode]"], cc === "US" ? "10001" : "K1A 0B1");
  // Do not sign the test guest up for Link: untick its "save my information" box when the page shows one.
  const link = await inAnyFrame(["input[type=checkbox][id*=link i]", "input[type=checkbox][name*=link i]"]);
  if (link) { try { if (await link.isChecked()) await link.uncheck({ timeout: 3000 }); } catch { /* not a checkbox we can change */ } }
  await page.waitForTimeout(500);
  if (await inAnyFrame(["#payment-linkMobilePhoneInput"])) console.log("      Link still asks for a phone number; the test does not give one");
  await page.screenshot({ path: shots + "/1-filled.png", fullPage: true });
  const pay = await inAnyFrame(["[data-testid='hosted-payment-submit-button']", "button.SubmitButton", "button[type=submit]"]);
  if (!pay) throw new Error("no visible Pay button");
  const state = async () => { let t = ""; try { t = (await page.locator("body").innerText()).replace(/\s+/g, " ").slice(0, 600); } catch { /* none */ } return t; };
  try { await pay.click({ timeout: 20000 }); }
  catch (e) { console.log("      Pay button: " + (await pay.evaluate((b) => (b.disabled ? "disabled " : "") + b.outerHTML.slice(0, 200)).catch(() => "?")) + "\n      page text: " + await state()); throw e; }
  try { await page.waitForURL((u) => String(u).startsWith(ORIGIN), { timeout: 90000 }); }
  catch (e) {
    // Say what Stripe's page shows: field errors, alerts, invalid fields, and any challenge frame.
    const notes = [];
    for (const f of page.frames()) {
      try {
        const got = await f.$$eval("[role=alert], .FieldError, .Notice, [aria-invalid=true], iframe", (els) => els.slice(0, 20).map((x) =>
          x.tagName === "IFRAME" ? "iframe(" + String(x.src).slice(0, 80) + ")" : x.tagName.toLowerCase() + (x.id ? "#" + x.id : "") + (x.getAttribute("aria-invalid") === "true" ? "[invalid]" : "") + ":" + (x.textContent || "").trim().slice(0, 80)));
        if (got.length) notes.push(String(f.url()).slice(0, 60) + " => " + got.join(" ; "));
      } catch { /* detached */ }
    }
    console.log("      after Pay, still on " + page.url().slice(0, 60) + "\n        " + notes.join("\n        "));
    await page.screenshot({ path: shots + "/2-after-pay.png", fullPage: true }).catch(() => {});
    throw e;
  }
  returned = /azal_pay=success/.test(page.url());
} catch (e) {
  console.log("      Stripe page step: " + e.message.split("\n").slice(0, 8).join(" | "));
  try { console.log("      page text at failure: " + (await page.locator("body").innerText()).replace(/\s+/g, " ").slice(0, 600)); } catch { /* no page */ }
  try { await page.screenshot({ path: shots + "/2-failed.png", fullPage: true }); } catch { /* no page */ }
}
await browser.close();
ok(returned, "Stripe took the test card and sent the guest back to the site (success)");

// 6. Stripe -> stripe-webhook -> the database marks the order paid. The page trusts the database, not the URL.
let rc = null;
for (let i = 0; i < 30; i++) {
  try { rc = await co.receipt(order.order_id, email); } catch { rc = null; }
  if (rc && rc.order && rc.order.payment_status === "paid") break;
  await new Promise((r) => setTimeout(r, 3000));
}
ok(rc && rc.order && rc.order.payment_status === "paid", "the webhook marked the order paid (read back as the guest's receipt)");
ok(rc && rc.money && rc.money.total_cents === order.total_cents, "the receipt's total is the order's total");
ok(rc && (rc.lines || []).some((l) => (l.options || []).some((o) => o.name_en === "Half")), "the receipt lists the dish's choices");
const ev = psql(`select coalesce(string_agg(provider || ':' || amount_cents, ','), '') from public.payment_events where order_id = '${order.order_id}'`);
ok(ev === `stripe_test:${order.total_cents}`, `one Stripe test payment event, at exactly the order's total (${ev})`);
ok(psql(`select locked::text from public.azal_payments_lock`) === "false", "after a real Stripe test payment, staging's latch is still open");
console.log(`order ${order.order_id}  code ${order.order_code ?? ""}  total $${(order.total_cents / 100).toFixed(2)}  (staging, test mode)`);
console.log(fails ? `${fails} failed` : "all passed");
process.exit(fails ? 1 : 0);
