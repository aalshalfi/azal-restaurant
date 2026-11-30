// The whole pickup journey against a REAL PostgreSQL 16 database (0001..0023 + the owner's menu and
// options seeds), driven by the SHIPPED code: checkout.js builds and places the order, the stripe-checkout
// Edge Function logic creates the session, a Stripe-signed webhook marks it paid, the kitchen hands it
// over, and the guest's points claim appears. Stripe itself is faked (no network, no keys); every
// database call runs as the role the real request would have (anon, authenticated, service_role).
//
// Run: DATABASE_URL=postgres://... node tests/sql/stripe-journey.mjs
import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";
import { createCheckoutHandler, createWebhookHandler, stripeSignature } from "../../supabase/functions/_shared/stripe-core.mjs";
const require = createRequire(import.meta.url);
const C = require("../../checkout.js");
const O = require("../../dish-options.js");

const DB = process.env.DATABASE_URL;
if (!DB) { console.error("set DATABASE_URL to a disposable PostgreSQL 16 database"); process.exit(2); }
let fails = 0; const ok = (c, m) => { console.log((c ? "PASS  " : "FAIL  ") + m); if (!c) fails++; };
const psql = (sql) => execFileSync("psql", [DB, "-X", "-q", "-t", "-A", "-v", "ON_ERROR_STOP=1", "-c", sql], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
const lit = (v) => (v === null || v === undefined ? "null" : typeof v === "number" ? String(v) : typeof v === "object" ? `'${JSON.stringify(v).replace(/'/g, "''")}'::jsonb` : `'${String(v).replace(/'/g, "''")}'`);

const SERVICE = "service-key", ANON = "anon-key";
const env = { STRIPE_SECRET_KEY: "sk_test_JOURNEYFAKEKEY1234", STRIPE_WEBHOOK_SECRET: "whsec_journeyfake", AZAL_SITE_ORIGINS: "http://localhost:8000",
  SUPABASE_URL: "https://db.local", SUPABASE_ANON_KEY: ANON, SUPABASE_SERVICE_ROLE_KEY: SERVICE };
const STAFF = "00000000-0000-0000-0000-00000000aa01";

// PostgREST stand-in: /rest/v1/rpc/<fn> runs the function as the role the bearer token stands for.
const stripeCalls = [];
async function fakeFetch(url, init = {}) {
  const reply = (status, data) => new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json" } });
  if (url === "https://api.stripe.com/v1/checkout/sessions") {
    stripeCalls.push({ headers: init.headers, body: new URLSearchParams(init.body) });
    return reply(200, { id: "cs_test_journey" + stripeCalls.length, url: "https://checkout.stripe.com/c/pay/cs_test_journey", livemode: false });
  }
  const m = /\/rest\/v1\/rpc\/([a-z_]+)$/.exec(url);
  if (!m) return reply(404, {});
  const auth = String((init.headers && init.headers.Authorization) || "");
  const role = auth === "Bearer " + SERVICE ? "service_role" : auth.startsWith("Bearer user:") ? "authenticated" : "anon";
  const sub = role === "authenticated" ? auth.slice("Bearer user:".length) : "";
  const args = Object.entries(JSON.parse(init.body || "{}")).map(([k, v]) => `${k} => ${lit(v)}`).join(", ");
  try {
    const out = psql(`select set_config('request.jwt.claim.sub', ${lit(sub)}, false); set role ${role}; select public.${m[1]}(${args})::text;`);
    const last = out.split("\n").pop();
    return reply(200, last ? JSON.parse(last) : null);
  } catch (e) {
    const msg = (/ERROR:\s+([^\n]+)/.exec(String(e.stderr)) || [])[1] || "error";
    return reply(/permission denied/.test(msg) ? 401 : 400, { message: msg.trim() });
  }
}

// Fixtures: the owner's menu and options, Ottawa open around the clock for the test, Stripe test mode.
psql(`update public.branch_hours set opens_local = '00:31', closes_local = '00:30', closed = false where branch_slug = 'ottawa';
      update public.app_settings set value = 'stripe_test' where key = 'payments_mode';
      insert into auth.users(id,email) values ('${STAFF}','journeystaff@example.invalid') on conflict do nothing;
      insert into public.user_roles(user_id,role) values ('${STAFF}','staff') on conflict do nothing;
      insert into public.staff_branch_access(user_id,branch_slug) values ('${STAFF}','ottawa') on conflict do nothing;`);

// The menu as the storefront has it, read back from the database the seeds built.
const groups = JSON.parse(psql(`select coalesce(json_agg(json_build_object('id', g.id, 'required', g.required, 'min', g.min_select, 'max', g.max_select,
  'name', json_build_object('en', g.name_en), 'choices', (select json_agg(json_build_object('id', o.id, 'name', json_build_object('en', o.name_en), 'maxQty', o.max_quantity,
  'deltaCents', bp.price_delta_cents) order by o.sort_order) from public.menu_item_options o join public.branch_option_prices bp on bp.option_id = o.id and bp.branch_slug = 'ottawa' where o.group_id = g.id))
  order by g.sort_order), '[]') from public.menu_item_option_groups g join public.menu_items mi on mi.id = g.menu_item_id where mi.slug = 'chicken-mandi'`));
const base = JSON.parse(psql(`select json_build_object('id', mi.id, 'priceCents', bmi.price_cents) from public.menu_items mi join public.branch_menu_items bmi on bmi.menu_item_id = mi.id and bmi.branch_slug = 'ottawa' where mi.slug = 'chicken-mandi'`));
const chicken = { ...base, groups };
const id = (en) => { for (const g of groups) for (const c of g.choices) if (c.name.en === en) return c.id; throw new Error(en); };
ok(chicken.priceCents === 1555 && groups.length === 4, "the owner's Chicken Mandi ($15.55) is on the menu with its four option groups");

// 1. The guest chooses a Whole chicken, no raisins, 2 Extra Sahawiq, and a deal with a Coke.
const deal = { ...JSON.parse(psql(`select json_build_object('id', mi.id, 'priceCents', bmi.price_cents) from public.menu_items mi join public.branch_menu_items bmi on bmi.menu_item_id = mi.id and bmi.branch_slug = 'ottawa' where mi.slug = 'lamb-mandi-special-deal'`)) };
const cart = new Map([
  [O.keyOf(chicken.id, new Map([[id("Whole"), 1], [id("No Raisins"), 1], [id("Extra Sahawiq"), 2]])), 1],
  [O.keyOf(deal.id, new Map([[psql(`select o.id from public.menu_item_options o join public.menu_item_option_groups g on g.id = o.group_id join public.menu_items mi on mi.id = g.menu_item_id where mi.slug = 'lamb-mandi-special-deal' and o.name_en = 'Coke'`), 1]])), 2],
]);
const shown = O.unitCents(chicken, O.parseKey([...cart.keys()][0]).sel);
ok(shown === 1555 + 3000 + 0 + 2 * 95, `the page shows $${(shown / 100).toFixed(2)} for the configured chicken`);

const co = C.createCheckout({ config: { url: "https://db.local", anonKey: ANON }, fetch: fakeFetch, getToken: async () => null });
ok(await co.paymentsMode() === "stripe_test", "the page is told to pay on Stripe");
const order = await co.place({ cart, choice: "asap", nowMs: Date.now(), guest: { name: "Amal", email: "amal.journey@example.invalid" }, phone: "+13439990199" });
const want = (1555 + 3000 + 190) + 2 * 1495;
ok(order.subtotal_cents === want, `the server priced it from the database: $${(order.subtotal_cents / 100).toFixed(2)} (want $${(want / 100).toFixed(2)})`);
ok(order.tax_cents === Math.floor((want * 1300 + 5000) / 10000) && order.total_cents === want + order.tax_cents, "HST 13% on the food with its extras; total = subtotal + HST");
ok(psql(`select string_agg(x.option_name_en_snapshot || 'x' || x.quantity, ',' order by x.option_name_en_snapshot) from public.order_item_options x join public.order_items i on i.id = x.order_item_id where i.order_id = '${order.order_id}'`)
   === "Cokex1,Extra Sahawiqx2,No Raisinsx1,Wholex1", "the kitchen's order lines carry every choice");

// 2. The stripe-checkout function, called with the guest's own (anon) token.
const checkout = createCheckoutHandler({ env, fetch: fakeFetch, log: { error: (...a) => console.error(...a) } });
const res = await checkout(new Request("https://fn.local/stripe-checkout", { method: "POST",
  headers: { origin: "http://localhost:8000", authorization: "Bearer " + ANON, "content-type": "application/json" },
  body: JSON.stringify({ order_id: order.order_id, guest_email: "amal.journey@example.invalid", return_path: "/menu.html", lang: "en" }) }));
const sess = await res.json();
ok(res.status === 200 && sess.url.startsWith("https://checkout.stripe.com/"), "the guest is sent to Stripe's hosted page");
ok(stripeCalls[0].body.get("line_items[0][price_data][unit_amount]") === String(order.total_cents), "Stripe is asked for exactly the order's database total");
ok(psql(`select count(*) from public.payment_sessions where order_id = '${order.order_id}' and session_id = '${sess.session_id}'`) === "1", "the session is recorded against the order");
ok(psql(`select payment_status from public.orders where id = '${order.order_id}'`) === "unpaid", "nothing is paid until Stripe says so");
const stranger = await checkout(new Request("https://fn.local/stripe-checkout", { method: "POST",
  headers: { origin: "http://localhost:8000", authorization: "Bearer " + ANON, "content-type": "application/json" },
  body: JSON.stringify({ order_id: order.order_id, guest_email: "someone.else@example.invalid" }) }));
ok(stranger.status === 404, "someone without the order's email cannot open a payment for it");

// 3. Stripe calls the webhook, signed.
const webhook = createWebhookHandler({ env, fetch: fakeFetch, log: { error() {}, warn() {} } });
const evt = (eid, amount = order.total_cents) => JSON.stringify({ id: eid, type: "checkout.session.completed", livemode: false, data: { object: {
  object: "checkout.session", id: sess.session_id, livemode: false, payment_status: "paid", amount_total: amount, currency: "cad",
  client_reference_id: order.order_id, metadata: { order_id: order.order_id }, payment_intent: "pi_test_journey" } } });
const deliver = async (payload) => { const t = Math.floor(Date.now() / 1000); return webhook(new Request("https://fn.local/stripe-webhook", { method: "POST", headers: { "stripe-signature": `t=${t},v1=${await stripeSignature(env.STRIPE_WEBHOOK_SECRET, t, payload)}` }, body: payload })); };
const wrong = await deliver(evt("evt_journey_wrong", order.total_cents - 1));
ok(wrong.status === 400 && psql(`select payment_status from public.orders where id = '${order.order_id}'`) === "unpaid", "a signed event for the wrong amount is refused and pays nothing");
const paid = await deliver(evt("evt_journey_paid"));
ok(paid.status === 200 && (await paid.json()).outcome === "paid", "the signed webhook marks the order paid");
const again = await deliver(evt("evt_journey_paid"));
ok(again.status === 200 && (await again.json()).outcome === "duplicate", "Stripe's retry of the same event changes nothing");
ok(psql(`select count(*) from public.payment_events where order_id = '${order.order_id}' and event_type = 'payment_succeeded'`) === "1", "exactly one payment is recorded");

// 4. The guest's page reads the receipt; the kitchen sees the options and hands the order over.
const rc = await co.receipt(order.order_id, "amal.journey@example.invalid");
ok(rc.order.payment_status === "paid" && rc.money.total_cents === order.total_cents, "the receipt says paid, at the order's total");
ok(rc.lines.some((l) => l.options.some((o) => o.name_en === "Whole")), "the receipt lists the dish's choices");
const act = (a) => fakeFetch("https://db.local/rest/v1/rpc/staff_update_order", { method: "POST", headers: { Authorization: "Bearer user:" + STAFF }, body: JSON.stringify({ p_order: order.order_id, p_action: a }) });
for (const a of ["accept", "prepare", "ready", "hand_over"]) { const r = await act(a); ok(r.status === 200, `the kitchen can ${a.replace("_", " ")} the paid order`); }
ok(psql(`select points from public.points_claims where order_id = '${order.order_id}'`) === String(Math.floor(want * 10 / 100)), "handed over: the guest's points (10 per $1 of food) wait to be claimed");

console.log(fails ? `${fails} failed` : "all passed");
process.exit(fails ? 1 : 0);
