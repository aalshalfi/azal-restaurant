// stripe-refund Edge Function logic under Node, with a fake Stripe and a fake database. No network, no real keys.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createRefundHandler } from "../supabase/functions/_shared/stripe-refund-core.mjs";

const env = { STRIPE_SECRET_KEY: "sk_test_FAKEFAKEFAKEFAKE1234", REFUND_CRON_SECRET: "cron-refund-123", SUPABASE_URL: "https://db.example.invalid", SUPABASE_SERVICE_ROLE_KEY: "service-key" };
const row = (o = {}) => ({ id: "11111111-2222-4333-8444-555555555555", order_id: "aaaaaaaa-2222-4333-8444-555555555555", kind: "full", amount_cents: 4026, payment_intent: "pi_test_1", stripe_refund_id: null, attempts: 1, ...o });
const quiet = { error() {} };
function harness(rows, stripeAnswer) {
  const calls = { results: [], stripe: [] };
  const fetch = async (url, init) => {
    if (url.endsWith("/rpc/azal_refund_claim")) return new Response(JSON.stringify(rows), { status: 200 });
    if (url.endsWith("/rpc/azal_refund_result")) { calls.results.push(JSON.parse(init.body)); return new Response('"ok"', { status: 200 }); }
    if (url.startsWith("https://api.stripe.com/v1/refunds")) { calls.stripe.push({ url, init }); const a = stripeAnswer(url, init); return new Response(JSON.stringify(a.body), { status: a.status }); }
    throw new Error("unexpected " + url);
  };
  return { calls, fetch };
}
const post = (s = "cron-refund-123") => new Request("https://fn.invalid/stripe-refund", { method: "POST", headers: s ? { "x-azal-cron": s } : {} });
const ok = (status = "succeeded", amount = 4026) => () => ({ status: 200, body: { object: "refund", id: "re_test_9", status, amount, livemode: false } });

test("only the scheduler's secret starts a run", async () => {
  const h = harness([row()], ok());
  assert.equal((await createRefundHandler({ env, fetch: h.fetch, log: quiet })(post("nope-nope-nope1"))).status, 401);
  assert.equal(h.calls.stripe.length, 0);
});

test("a live key is refused before any call", async () => {
  const h = harness([row()], ok());
  const res = await createRefundHandler({ env: { ...env, STRIPE_SECRET_KEY: "sk_live_REALREALREAL1234" }, fetch: h.fetch, log: quiet })(post());
  assert.deepEqual(await res.json(), { status: "disabled", reason: "test_key_required" });
  assert.equal(h.calls.stripe.length + h.calls.results.length, 0);
});

test("a refund is sent with the database's amount and one idempotency key per request", async () => {
  const h = harness([row()], ok());
  const out = await (await createRefundHandler({ env, fetch: h.fetch, log: quiet })(post())).json();
  assert.equal(out.succeeded, 1);
  const c = h.calls.stripe[0];
  assert.equal(c.init.method, "POST");
  assert.equal(c.init.headers["idempotency-key"], "azal-refund-11111111-2222-4333-8444-555555555555");
  const body = new URLSearchParams(c.init.body);
  assert.equal(body.get("payment_intent"), "pi_test_1");
  assert.equal(body.get("amount"), "4026");
  assert.equal(body.get("metadata[refund_request_id]"), "11111111-2222-4333-8444-555555555555");
  assert.deepEqual(h.calls.results[0], { p_id: row().id, p_status: "succeeded", p_refund_id: "re_test_9", p_amount: 4026, p_error: null });
});

test("a pending refund is checked again by id, not sent again", async () => {
  const h = harness([row({ stripe_refund_id: "re_test_9" })], ok("pending"));
  await createRefundHandler({ env, fetch: h.fetch, log: quiet })(post());
  assert.equal(h.calls.stripe[0].init.method, "GET");
  assert.match(h.calls.stripe[0].url, /\/v1\/refunds\/re_test_9$/);
  assert.equal(h.calls.results[0].p_status, "pending");
});

test("a Stripe error is recorded with its code, never the key", async () => {
  const h = harness([row()], () => ({ status: 400, body: { error: { code: "charge_already_refunded", message: "x" } } }));
  await createRefundHandler({ env, fetch: h.fetch, log: quiet })(post());
  assert.equal(h.calls.results[0].p_error, "stripe_400_charge_already_refunded");
  assert.ok(!JSON.stringify(h.calls.results).includes("sk_test_"));
});

test("a live-mode refund object is refused", async () => {
  const h = harness([row()], () => ({ status: 200, body: { object: "refund", id: "re_1", status: "succeeded", amount: 4026, livemode: true } }));
  await createRefundHandler({ env, fetch: h.fetch, log: quiet })(post());
  assert.equal(h.calls.results[0].p_error, "live_refund_refused");
});

test("a refund object with no livemode field (current Stripe API versions) is accepted", async () => {
  const h = harness([row()], () => ({ status: 200, body: { object: "refund", id: "re_3", status: "succeeded", amount: 4026 } }));
  const out = await (await createRefundHandler({ env, fetch: h.fetch, log: quiet })(post())).json();
  assert.equal(out.succeeded, 1);
  assert.equal(h.calls.results[0].p_status, "succeeded");
  assert.equal(h.calls.results[0].p_refund_id, "re_3");
});

test("a failed refund names Stripe's reason", async () => {
  const h = harness([row()], () => ({ status: 200, body: { object: "refund", id: "re_2", status: "failed", failure_reason: "expired_or_canceled_card", amount: 4026, livemode: false } }));
  await createRefundHandler({ env, fetch: h.fetch, log: quiet })(post());
  assert.equal(h.calls.results[0].p_status, "failed");
  assert.equal(h.calls.results[0].p_error, "stripe_refund_failed_expired_or_canceled_card");
});
