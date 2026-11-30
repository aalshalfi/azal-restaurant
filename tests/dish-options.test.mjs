// 0023 dish options: the cart key, the choice rules (the same as place_order v5), the order body, and
// the menu.json options against their seed. Run: node --test tests/dish-options.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const O = require("../dish-options.js");
const C = require("../checkout.js");
const M = require("../menu-source.js");
const root = new URL("..", import.meta.url).pathname;
const menuDoc = JSON.parse(readFileSync(root + "menu.json", "utf8"));
const seed = readFileSync(root + "supabase/seed/azal-menu-options.sql", "utf8");

const menu = M.normalize(menuDoc);
const chicken = menu.items.find((i) => i.slug === "chicken-mandi");
const byName = (p, en) => { for (const g of p.groups) for (const c of g.choices) if (c.name.en === en) return c.id; throw new Error(en); };
const QUARTER = byName(chicken, "Quarter"), HALF = byName(chicken, "Half"), WHOLE = byName(chicken, "Whole");
const ONIONS = byName(chicken, "Fried Onions"), ALMONDS = byName(chicken, "Sliced Almonds"), RAISINS = byName(chicken, "Raisins");
const NO_RAISINS = byName(chicken, "No Raisins"), SAHAWIQ = byName(chicken, "Extra Sahawiq");

test("menu.json carries the owner's options for the dishes the menu has, with the seed's prices", () => {
  assert.deepEqual(chicken.groups.map((g) => g.name.en), ["Size", "Extra toppings", "Remove toppings", "Extra Sahawiq (hot sauce)"]);
  assert.deepEqual(chicken.groups[0].choices.map((c) => [c.name.en, c.deltaCents]), [["Quarter", 0], ["Half", 840], ["Whole", 3000]]);
  assert.equal(chicken.groups[0].required, true);
  assert.equal(chicken.groups[1].max, 3);
  assert.equal(chicken.groups[3].choices[0].maxQty, 10);
  // Every option in menu.json is in the seed with the same id and the same Ottawa price.
  for (const item of menuDoc.items) for (const g of item.options || []) {
    assert.ok(seed.includes(`select '${g.id}', mi.id`), `${item.slug}: group ${g.id} is not the seed's`);
    for (const c of g.choices) assert.ok(seed.includes(`select 'ottawa', o.id, ${c.deltaCents} from public.menu_item_options o where o.id = '${c.id}'`), `${item.slug}: ${c.name.en} price drifted from the seed`);
  }
  const hummus = menu.items.find((i) => i.slug === "hummus");
  assert.deepEqual(hummus.groups, [], "a dish with no options has none");
});

test("every option in the seed has all three languages and a whole-cent price", () => {
  const rows = [...seed.matchAll(/insert into public\.menu_item_options [^\n]*\nselect '([^']+)', g\.id, '((?:[^']|'')*)', '((?:[^']|'')*)', '((?:[^']|'')*)', (\d+), true, \d+/g)];
  assert.ok(rows.length >= 100, `found ${rows.length} options`);
  for (const [, id, en, fr, ar, max] of rows) {
    assert.ok(en && fr && ar, id + ": a name is missing");
    assert.ok(Number(max) >= 1 && Number(max) <= 20, id);
    assert.match(seed, new RegExp(`select 'ottawa', o\\.id, \\d+ from public\\.menu_item_options o where o\\.id = '${id}'`), id + ": no Ottawa price");
  }
  assert.match(seed, /Pending owner/, "the wording we added and the one assumed limit are named for the owner");
});

test("a plain id is the dish as the menu lists it; other choices get their own sorted key", () => {
  assert.deepEqual([...O.defaults(chicken)], [[QUARTER, 1]]);
  assert.equal(O.canonicalKey(chicken, new Map([[QUARTER, 1]])), chicken.id);
  const k = O.canonicalKey(chicken, new Map([[SAHAWIQ, 2], [HALF, 1], [ONIONS, 1]]));
  assert.equal(k, chicken.id + "~" + [HALF, ONIONS, SAHAWIQ + "*2"].sort().join("."));
  assert.equal(O.canonicalKey(chicken, new Map([[ONIONS, 1], [SAHAWIQ, 2], [HALF, 1]])), k, "the order of choosing never splits a line");
  assert.equal(O.itemId(k), chicken.id);
  assert.deepEqual([...O.parseKey(k).sel].sort(), [[HALF, 1], [ONIONS, 1], [SAHAWIQ, 2]].sort());
  assert.equal(O.parseKey(chicken.id + "~not-a-uuid").ok, false);
  assert.equal(O.parseKey(chicken.id + "~" + HALF + "*0").ok, false);
});

test("the price shown is the menu price plus each choice", () => {
  assert.equal(O.unitCents(chicken, O.defaults(chicken)), chicken.priceCents);
  assert.equal(O.unitCents(chicken, new Map([[HALF, 1], [ONIONS, 1], [SAHAWIQ, 3]])), chicken.priceCents + 840 + 95 + 3 * 95);
  assert.equal(O.unitCents(chicken, new Map([[WHOLE, 1], [NO_RAISINS, 1]])), chicken.priceCents + 3000);
});

test("the choice rules match place_order v5", () => {
  const v = (entries) => O.validate(chicken, new Map(entries));
  assert.equal(v([[HALF, 1]]).ok, true);
  assert.equal(v([]).code, "options_required");
  assert.equal(v([[HALF, 1], [QUARTER, 1]]).code, "options_too_many");
  assert.equal(v([[HALF, 1], [ONIONS, 1], [ALMONDS, 1], [RAISINS, 1]]).ok, true, "three toppings are allowed");
  assert.equal(v([[HALF, 1], [ONIONS, 2]]).code, "options_too_many", "a once-only topping twice");
  assert.equal(v([[HALF, 1], [SAHAWIQ, 10]]).ok, true);
  assert.equal(v([[HALF, 1], [SAHAWIQ, 11]]).code, "options_too_many");
  assert.equal(v([[HALF, 1], ["00000000-0000-4000-8000-000000000000", 1]]).code, "option_unavailable");
});

test("a saved line is brought in line with today's menu, never silently dropped", () => {
  const gone = "00000000-0000-4000-8000-0000000000ff";
  assert.equal(O.normalizeKey(chicken, chicken.id), chicken.id, "a plain id stays the plain id");
  assert.equal(O.normalizeKey(chicken, chicken.id + "~" + gone), chicken.id, "a retired option falls away; the size falls back to the menu version");
  assert.equal(O.normalizeKey(chicken, chicken.id + "~" + ONIONS), O.canonicalKey(chicken, new Map([[QUARTER, 1], [ONIONS, 1]])), "a missing size takes the first one");
  assert.equal(O.normalizeKey(chicken, chicken.id + "~" + QUARTER), chicken.id, "the menu version spelled out is the plain id");
  assert.equal(O.normalizeKey(chicken, chicken.id + "~" + SAHAWIQ + "*15"), O.canonicalKey(chicken, new Map([[QUARTER, 1], [SAHAWIQ, 10]])), "a count over today's limit comes down to it, and the cart line shows it");
  assert.equal(O.normalizeKey(chicken, chicken.id + "~" + SAHAWIQ + "*21"), null, "an unreadable count is refused, not guessed");
  const hummus = menu.items.find((i) => i.slug === "hummus");
  assert.equal(O.normalizeKey(hummus, hummus.id + "~" + HALF), hummus.id);
});

test("the cart line reads the choices in the menu's order", () => {
  assert.equal(O.describe(chicken, new Map([[SAHAWIQ, 2], [HALF, 1], [ONIONS, 1]]), "en"), "Half · Fried Onions · Extra Sahawiq × 2");
  assert.equal(O.describe(chicken, new Map([[HALF, 1]]), "fr"), "Moitié");
  assert.equal(O.describe(chicken, new Map([[HALF, 1]]), "ar"), "نصف");
});

test("the order body carries option ids and counts, never a price", () => {
  const k = O.canonicalKey(chicken, new Map([[HALF, 1], [SAHAWIQ, 2]]));
  const body = C.buildOrder({ cart: new Map([[k, 2], [chicken.id + "~" + QUARTER, 1]]), choice: "asap", key: "co-test-key-123456", nowMs: Date.now() });
  const half = body.p_items.find((i) => i.options && i.options.some((o) => o.option_id === HALF));
  assert.equal(half.menu_item_id, chicken.id);
  assert.equal(half.quantity, 2);
  assert.deepEqual(half.options.sort((a, b) => a.option_id.localeCompare(b.option_id)), [{ option_id: HALF }, { option_id: SAHAWIQ, quantity: 2 }].sort((a, b) => a.option_id.localeCompare(b.option_id)));
  assert.doesNotMatch(JSON.stringify(body), /price|cents/i);
  assert.equal(C.buildOrder({ cart: new Map([[chicken.id + "~bogus", 1]]), choice: "asap", key: "co-test-key-123456", nowMs: Date.now() }), null, "an unreadable line is refused before sending");
  const plain = C.buildOrder({ cart: new Map([["a7a10000-0000-4000-8000-000000000007", 1]]), choice: "asap", key: "co-test-key-123456", nowMs: Date.now() });
  assert.deepEqual(plain.p_items, [{ menu_item_id: "a7a10000-0000-4000-8000-000000000007", quantity: 1 }], "a dish without options is sent exactly as before");
});

test("the client never sends an amount to the payment function", async () => {
  const sent = [];
  const co = C.createCheckout({ config: { url: "https://db.example.invalid", anonKey: "anon" }, getToken: async () => null,
    fetch: async (u, o) => { sent.push([u, o && o.body ? JSON.parse(o.body) : null]);
      if (u.endsWith("/rpc/place_order")) return { ok: true, json: async () => ({ order_id: "11111111-2222-4333-8444-555555555555", total_cents: 4972, subtotal_cents: 4400 }) };
      if (u.endsWith("/functions/v1/stripe-checkout")) return { ok: true, json: async () => ({ url: "https://checkout.stripe.com/c/pay/cs_test_1" }) };
      if (u.endsWith("/rpc/azal_payments_mode")) return { ok: true, json: async () => ({ mode: "stripe_test" }) };
      return { ok: false, status: 404, json: async () => ({}) }; } });
  assert.equal(await co.paymentsMode(), "stripe_test");
  await co.place({ cart: new Map([[chicken.id, 1]]), choice: "asap", nowMs: Date.now(), guest: { name: "A", email: "a@example.invalid" }, phone: "+16135550180" });
  const s = await co.stripeSession({ guestEmail: "a@example.invalid", returnPath: "/menu.html", lang: "en" });
  assert.equal(s.url, "https://checkout.stripe.com/c/pay/cs_test_1");
  const fn = sent.find(([u]) => u.endsWith("/functions/v1/stripe-checkout"))[1];
  assert.deepEqual(Object.keys(fn).sort(), ["guest_email", "lang", "order_id", "return_path"]);
  // A payment URL that is not Stripe's own Checkout is never followed.
  const evil = C.createCheckout({ config: { url: "https://db.example.invalid", anonKey: "anon" }, getToken: async () => null,
    fetch: async (u) => u.endsWith("/rpc/place_order") ? { ok: true, json: async () => ({ order_id: "11111111-2222-4333-8444-555555555555" }) } : { ok: true, json: async () => ({ url: "https://evil.example/pay" }) } });
  await evil.place({ cart: new Map([[chicken.id, 1]]), choice: "asap", nowMs: Date.now() });
  await assert.rejects(evil.stripeSession({}), (e) => e.code === "stripe_unavailable");
  // A server without 0023 runs the fake-card flow.
  const old = C.createCheckout({ config: { url: "https://db.example.invalid", anonKey: "anon" }, getToken: async () => null, fetch: async () => ({ ok: false, status: 404, json: async () => ({}) }) });
  assert.equal(await old.paymentsMode(), "test");
});
