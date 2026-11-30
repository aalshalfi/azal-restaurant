// Stripe Checkout (test mode) Edge Function logic, run under Node with a fake Stripe and a fake
// database. No network, no keys: every key below is a made-up test-shaped string.
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  isTestSecretKey, allowedOrigins, safeReturnPath, formEncode, sessionParams,
  createCheckoutHandler, createWebhookHandler, stripeSignature, verifyStripeSignature, callerJwt,
} from "../supabase/functions/_shared/stripe-core.mjs";

const ORDER = "11111111-2222-4333-8444-555555555555";
const NOW = Date.UTC(2026, 10, 29, 23, 0, 0);
const env = {
  STRIPE_SECRET_KEY: "sk_test_FAKEFAKEFAKEFAKE1234",
  STRIPE_WEBHOOK_SECRET: "whsec_fakefakefakefake",
  AZAL_SITE_ORIGINS: "https://aalshalfi.github.io, http://localhost:8000",
  SUPABASE_URL: "https://db.example.invalid",
  SUPABASE_ANON_KEY: "anon-key",
  SUPABASE_SERVICE_ROLE_KEY: "service-key",
};
const quiet = { error() {}, warn() {} };

function fakeWorld({ begin, stripe, record, mark } = {}) {
  const calls = [];
  const fetch = async (url, init) => {
    const body = init.body;
    calls.push({ url, headers: init.headers, body });
    const reply = (status, data) => new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json" } });
    if (url.endsWith("/rest/v1/rpc/azal_stripe_begin")) return begin ? begin(JSON.parse(body), init.headers) : reply(200, { order_id: ORDER, order_code: 4172, total_cents: 4972, currency: "cad" });
    if (url.endsWith("/rest/v1/rpc/azal_stripe_session_record")) return record ? record(JSON.parse(body), init.headers) : reply(200, { ok: true });
    if (url.endsWith("/rest/v1/rpc/azal_stripe_mark_paid")) return mark ? mark(JSON.parse(body), init.headers) : reply(200, { outcome: "paid" });
    if (url === "https://api.stripe.com/v1/checkout/sessions") return stripe ? stripe(body, init.headers) : reply(200, { id: "cs_test_a1B2c3", url: "https://checkout.stripe.com/c/pay/cs_test_a1B2c3", livemode: false });
    throw new Error("unexpected fetch " + url);
  };
  return { fetch, calls };
}
const post = (body, headers = {}) => new Request("https://fn.example.invalid/stripe-checkout", {
  method: "POST", headers: { origin: "https://aalshalfi.github.io", authorization: "Bearer caller.jwt.token", "content-type": "application/json", ...headers },
  body: JSON.stringify(body),
});

test("only a Stripe TEST key is accepted, never a live one", () => {
  assert.equal(isTestSecretKey("sk_test_FAKEFAKEFAKEFAKE1234"), true);
  assert.equal(isTestSecretKey("rk_test_FAKEFAKEFAKEFAKE1234"), true);
  assert.equal(isTestSecretKey("sk_live_FAKEFAKEFAKEFAKE1234"), false);
  assert.equal(isTestSecretKey("pk_test_FAKEFAKEFAKEFAKE1234"), false, "a publishable key is not a secret key");
  assert.equal(isTestSecretKey(""), false);
});

test("return paths cannot leave the site (no open redirect)", () => {
  assert.equal(safeReturnPath("/azal-restaurant/menu.html"), "/azal-restaurant/menu.html");
  for (const bad of ["https://evil.example/", "//evil.example/x", "/a/../../b", "menu.html", "/x?y=1", "/x#y", "", null]) assert.equal(safeReturnPath(bad), "/menu.html", String(bad));
  assert.deepEqual(allowedOrigins("https://a.example, http://localhost:8000/, javascript:alert(1), https://b.example/path"), ["https://a.example", "http://localhost:8000"]);
});

test("the session charges exactly the order's database total, in CAD, once", () => {
  const p = sessionParams({ order_id: ORDER, order_code: 4172, total_cents: 4972 }, { origin: "https://aalshalfi.github.io", returnPath: "/azal-restaurant/menu.html", lang: "fr", nowMs: NOW });
  assert.equal(p.mode, "payment");
  assert.equal(p.line_items[0].price_data.unit_amount, 4972);
  assert.equal(p.line_items[0].price_data.currency, "cad");
  assert.equal(p.line_items[0].quantity, 1);
  assert.equal(p.client_reference_id, ORDER);
  assert.equal(p.metadata.order_id, ORDER);
  assert.equal(p.success_url, `https://aalshalfi.github.io/azal-restaurant/menu.html?azal_pay=success&order=${ORDER}`);
  assert.equal(p.cancel_url, `https://aalshalfi.github.io/azal-restaurant/menu.html?azal_pay=cancel&order=${ORDER}`);
  assert.equal(p.expires_at, NOW / 1000 + 1800, "Stripe's 30-minute minimum");
  assert.equal(p.locale, "fr-CA");
  assert.match(p.line_items[0].price_data.product_data.description, /TEST MODE/);
  const form = formEncode(p);
  assert.match(form, /line_items%5B0%5D%5Bprice_data%5D%5Bunit_amount%5D=4972/);
  assert.doesNotMatch(form, /customer_email/, "no personal data is sent to Stripe");
});

test("checkout: the caller's own token asks the database, then one idempotent session is created and recorded", async () => {
  const w = fakeWorld();
  const res = await createCheckoutHandler({ env, fetch: w.fetch, now: () => NOW, log: quiet })(post({ order_id: ORDER, guest_email: " Amal@Example.invalid", return_path: "/menu.html", lang: "en", total_cents: 1 }));
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { url: "https://checkout.stripe.com/c/pay/cs_test_a1B2c3", session_id: "cs_test_a1B2c3" });
  assert.equal(res.headers.get("access-control-allow-origin"), "https://aalshalfi.github.io");
  const [begin, stripe, record] = w.calls;
  assert.equal(begin.headers.Authorization, "Bearer caller.jwt.token", "azal_stripe_begin runs as the caller, not as the service role");
  assert.deepEqual(JSON.parse(begin.body), { p_order: ORDER, p_guest_email: "amal@example.invalid" });
  assert.equal(stripe.headers.Authorization, "Bearer " + env.STRIPE_SECRET_KEY);
  assert.equal(stripe.headers["Idempotency-Key"], `azal-checkout-${ORDER}-4972`);
  assert.match(stripe.body, /unit_amount%5D=4972/, "the browser's total_cents: 1 was ignored");
  assert.equal(record.headers.Authorization, "Bearer service-key");
  assert.deepEqual(JSON.parse(record.body), { p_order: ORDER, p_session: "cs_test_a1B2c3", p_amount: 4972 });
});

test("checkout refuses a live key, a foreign origin, a bad order id and a live session", async () => {
  const run = async (e, req, world) => createCheckoutHandler({ env: { ...env, ...e }, fetch: (world || fakeWorld()).fetch, now: () => NOW, log: quiet })(req);
  let r = await run({ STRIPE_SECRET_KEY: "sk_live_FAKEFAKEFAKEFAKE1234" }, post({ order_id: ORDER }));
  assert.equal(r.status, 503); assert.equal((await r.json()).error, "stripe_test_key_missing");
  r = await run({}, post({ order_id: ORDER }, { origin: "https://evil.example" }));
  assert.equal(r.status, 403); assert.equal(r.headers.get("access-control-allow-origin"), null);
  r = await run({}, post({ order_id: "not-a-uuid" }));
  assert.equal(r.status, 400);
  const live = fakeWorld({ stripe: () => new Response(JSON.stringify({ id: "cs_live_x", url: "https://checkout.stripe.com/x", livemode: true }), { status: 200 }) });
  r = await run({}, post({ order_id: ORDER }), live);
  assert.equal(r.status, 502); assert.equal((await r.json()).error, "not_test_mode");
  assert.equal(live.calls.filter((c) => c.url.endsWith("azal_stripe_session_record")).length, 0, "a live session is never recorded");
});

test("checkout passes the database's refusal through, and never calls Stripe for it", async () => {
  for (const [code, status] of [["already_paid", 409], ["payment_window_expired", 409], ["order_not_found", 404], ["payments_not_in_stripe_test_mode", 503]]) {
    const w = fakeWorld({ begin: () => new Response(JSON.stringify({ message: code }), { status: 400 }) });
    const r = await createCheckoutHandler({ env, fetch: w.fetch, now: () => NOW, log: quiet })(post({ order_id: ORDER }));
    assert.equal(r.status, status, code); assert.equal((await r.json()).error, code);
    assert.equal(w.calls.some((c) => c.url.includes("stripe.com")), false, code);
  }
});

test("CORS preflight is answered only for the site's own origins", async () => {
  const h = createCheckoutHandler({ env, fetch: fakeWorld().fetch, log: quiet });
  const ok = await h(new Request("https://fn.example.invalid/", { method: "OPTIONS", headers: { origin: "http://localhost:8000" } }));
  assert.equal(ok.status, 204); assert.equal(ok.headers.get("access-control-allow-origin"), "http://localhost:8000");
  const no = await h(new Request("https://fn.example.invalid/", { method: "OPTIONS", headers: { origin: "https://evil.example" } }));
  assert.equal(no.status, 403);
});

// ---------- webhook ----------
const event = (over = {}, session = {}) => JSON.stringify({
  id: "evt_test_1", type: "checkout.session.completed", livemode: false, ...over,
  data: { object: { object: "checkout.session", id: "cs_test_a1B2c3", livemode: false, payment_status: "paid", amount_total: 4972, currency: "cad",
    client_reference_id: ORDER, metadata: { order_id: ORDER }, payment_intent: "pi_test_1", ...session } },
});
async function signed(payload, { secret = env.STRIPE_WEBHOOK_SECRET, t = NOW / 1000 } = {}) {
  return new Request("https://fn.example.invalid/stripe-webhook", { method: "POST", headers: { "stripe-signature": `t=${t},v1=${await stripeSignature(secret, t, payload)}` }, body: payload });
}

test("the signature check follows Stripe's scheme and refuses tampering, staleness and a wrong secret", async () => {
  const p = event(), t = NOW / 1000, sig = await stripeSignature(env.STRIPE_WEBHOOK_SECRET, t, p);
  assert.deepEqual(await verifyStripeSignature(p, `t=${t},v1=${sig}`, env.STRIPE_WEBHOOK_SECRET, NOW), { ok: true });
  assert.deepEqual(await verifyStripeSignature(p, `t=${t},v1=deadbeef,v1=${sig}`, env.STRIPE_WEBHOOK_SECRET, NOW), { ok: true }, "secret rotation: any v1 may match");
  assert.equal((await verifyStripeSignature(p.replace("4972", "1"), `t=${t},v1=${sig}`, env.STRIPE_WEBHOOK_SECRET, NOW)).reason, "mismatch");
  assert.equal((await verifyStripeSignature(p, `t=${t},v1=${sig}`, env.STRIPE_WEBHOOK_SECRET, NOW + 301e3)).reason, "stale");
  assert.equal((await verifyStripeSignature(p, `t=${t},v1=${sig}`, "whsec_other", NOW)).reason, "mismatch");
  assert.equal((await verifyStripeSignature(p, "garbage", env.STRIPE_WEBHOOK_SECRET, NOW)).reason, "malformed");
  assert.equal((await verifyStripeSignature(p, `t=${t},v1=${sig}`, "", NOW)).reason, "no_secret");
  // Pinned against an independently computed HMAC (openssl dgst -sha256 -hmac whsec_fakefakefakefake of "1764457200.{}").
  assert.equal(await stripeSignature("whsec_fakefakefakefake", 1764457200, "{}"), "9320f27c8e6f9bff4d2b7ae6063f5e29e35106cd3889e5610740350d1578cd23");
});

test("a verified paid session is handed to the database with the session's own figures", async () => {
  const w = fakeWorld();
  const r = await createWebhookHandler({ env, fetch: w.fetch, now: () => NOW, log: quiet })(await signed(event()));
  assert.equal(r.status, 200); assert.equal((await r.json()).outcome, "paid");
  const call = w.calls[0];
  assert.equal(call.headers.Authorization, "Bearer service-key");
  assert.deepEqual(JSON.parse(call.body), { p_order: ORDER, p_session: "cs_test_a1B2c3", p_event_id: "evt_test_1", p_amount: 4972, p_currency: "cad", p_payment_intent: "pi_test_1" });
});

test("the webhook refuses unsigned, live, mismatched and unpaid events before the database", async () => {
  const h = (w) => createWebhookHandler({ env, fetch: w.fetch, now: () => NOW, log: quiet });
  const cases = [
    [new Request("https://fn/", { method: "POST", body: event() }), 400, "bad_signature"],
    [await signed(event(), { secret: "whsec_attacker" }), 400, "bad_signature"],
    [await signed(event({ livemode: true })), 400, "live_events_refused"],
    [await signed(event({}, { livemode: true })), 400, "bad_payload"],
    [await signed(event({}, { client_reference_id: "99999999-2222-4333-8444-555555555555" })), 400, "bad_payload"],
  ];
  for (const [req, status, error] of cases) {
    const w = fakeWorld();
    const r = await h(w)(req);
    assert.equal(r.status, status, error); assert.equal((await r.json()).error, error);
    assert.equal(w.calls.length, 0, error + ": the database was not called");
  }
  const w = fakeWorld();
  const unpaid = await h(w)(await signed(event({}, { payment_status: "unpaid" })));
  assert.equal(unpaid.status, 200); assert.equal((await unpaid.json()).ignored, "not_paid_yet");
  const other = await h(w)(await signed(event({ type: "customer.created" })));
  assert.equal((await other.json()).ignored, "customer.created");
  assert.equal(w.calls.length, 0);
});

test("a database refusal is a visible 400; a database outage is a 500 so Stripe retries", async () => {
  const mk = (status, message) => fakeWorld({ mark: () => new Response(JSON.stringify({ message }), { status }) });
  let r = await createWebhookHandler({ env, fetch: mk(400, "amount_mismatch").fetch, now: () => NOW, log: quiet })(await signed(event()));
  assert.equal(r.status, 400); assert.equal((await r.json()).error, "amount_mismatch");
  r = await createWebhookHandler({ env, fetch: mk(503, "upstream timeout").fetch, now: () => NOW, log: quiet })(await signed(event()));
  assert.equal(r.status, 500);
});

test("a guest's publishable key is not forwarded as a token; a member's JWT is", async () => {
  assert.equal(callerJwt("Bearer sb_publishable_6_VggE_-6rXdkjZg7Q3lnw"), "");
  assert.equal(callerJwt("Bearer eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJ1In0.c2ln"), "Bearer eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJ1In0.c2ln");
  assert.equal(callerJwt(null), "");
  assert.equal(callerJwt("Bearer a.b.c d"), "");
});
