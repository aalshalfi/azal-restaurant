// email-sender Edge Function logic under Node, with a fake Resend and a fake database. No network, no keys.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createSenderHandler, sameSecret, allowed, allowlist } from "../supabase/functions/_shared/email-sender-core.mjs";

const env = { EMAIL_ENABLED: "true", RESEND_API_KEY: "re_fake_key", EMAIL_CRON_SECRET: "cron-secret-123", SUPABASE_URL: "https://db.example.invalid", SUPABASE_SERVICE_ROLE_KEY: "service-key" };
const row = (id, event_type = "ORDER_CONFIRMED", to = "guest@example.invalid") => ({ id, event_type, to_email: to, attempts: 1,
  payload: { order_code: 762593, branch_name: "Ottawa", asap: true, items: [{ name: "Adeni Chai", quantity: 1, line_total_cents: 399 }], tax_cents: 52, total_cents: 451, track_path: "order.html" } });
const quiet = { error() {} };

// resvRows: the 0037 booking outbox. null = a database without 0037 (PostgREST answers 404), like production today.
function harness({ rows = [], resvRows = null, resvStatus = 200, resend = () => ({ status: 200, body: { id: "msg_" + Math.random() } }) } = {}) {
  const calls = { results: [], resvResults: [], sends: [], resvClaims: 0 };
  const fetch = async (url, init) => {
    const body = JSON.parse(init.body);
    if (url.endsWith("/rpc/azal_email_claim")) return new Response(JSON.stringify(rows), { status: 200 });
    if (url.endsWith("/rpc/azal_email_result")) { calls.results.push(body); return new Response('"ok"', { status: 200 }); }
    if (url.endsWith("/rpc/azal_reservation_email_claim")) {
      calls.resvClaims++;
      if (resvRows === null) return new Response(JSON.stringify({ code: "PGRST202", message: "Could not find the function" }), { status: 404 });
      return new Response(JSON.stringify(resvStatus === 200 ? resvRows : { message: "boom" }), { status: resvStatus });
    }
    if (url.endsWith("/rpc/azal_reservation_email_result")) { calls.resvResults.push(body); return new Response('"ok"', { status: 200 }); }
    if (url === "https://api.resend.com/emails") {
      calls.sends.push({ headers: init.headers, body });
      const r = resend(body); return new Response(JSON.stringify(r.body), { status: r.status });
    }
    throw new Error("unexpected " + url);
  };
  return { calls, fetch };
}
const post = (secret = "cron-secret-123") => new Request("https://fn.invalid/email-sender", { method: "POST", headers: secret ? { "x-azal-cron": secret } : {} });

test("only the scheduler's secret starts a run", async () => {
  const h = harness({ rows: [row(1)] });
  const run = createSenderHandler({ env, fetch: h.fetch, log: quiet });
  assert.equal((await run(post(""))).status, 401);
  assert.equal((await run(post("wrong-secret-12"))).status, 401);
  assert.equal(h.calls.sends.length, 0);
  assert.equal((await run(new Request("https://fn.invalid", { method: "GET" }))).status, 405);
});

test("switched off: nothing is claimed or sent", async () => {
  const h = harness({ rows: [row(1)] });
  const res = await createSenderHandler({ env: { ...env, EMAIL_ENABLED: "false" }, fetch: h.fetch, log: quiet })(post());
  assert.deepEqual(await res.json(), { status: "disabled" });
  assert.equal(h.calls.sends.length + h.calls.results.length, 0);
});

test("a row is sent once, from AZAL, with its idempotency key, and recorded", async () => {
  const h = harness({ rows: [row(41)], resend: () => ({ status: 200, body: { id: "msg_41" } }) });
  const out = await (await createSenderHandler({ env, fetch: h.fetch, log: quiet })(post())).json();
  assert.deepEqual(out, { claimed: 1, sent: 1, failed: 0 });
  const s = h.calls.sends[0];
  assert.equal(s.headers["idempotency-key"], "azal-outbox-41");
  assert.equal(s.headers.authorization, "Bearer re_fake_key");
  assert.equal(s.body.from, "AZAL <order@azalrestaurant.com>");
  assert.equal(s.body.reply_to, "info@azalrestaurant.com");
  assert.deepEqual(s.body.to, ["guest@example.invalid"]);
  assert.match(s.body.subject, /762593/);
  assert.ok(s.body.html && s.body.text);
  assert.deepEqual(h.calls.results[0], { p_id: 41, p_ok: true, p_provider_id: "msg_41", p_error: null });
});

test("a provider failure is recorded with its status, never with the key", async () => {
  const h = harness({ rows: [row(7)], resend: () => ({ status: 422, body: { name: "validation_error", message: "bad" } }) });
  const out = await (await createSenderHandler({ env, fetch: h.fetch, log: quiet })(post())).json();
  assert.equal(out.failed, 1);
  assert.equal(h.calls.results[0].p_ok, false);
  assert.equal(h.calls.results[0].p_error, "resend_422_validation_error");
  assert.ok(!JSON.stringify(h.calls.results).includes("re_fake_key"));
});

test("rate limited: the run stops; the rest stay leased for later", async () => {
  const h = harness({ rows: [row(1), row(2), row(3)], resend: () => ({ status: 429, body: { name: "rate_limit_exceeded" } }) });
  const out = await (await createSenderHandler({ env, fetch: h.fetch, log: quiet })(post())).json();
  assert.equal(h.calls.sends.length, 1);
  assert.equal(out.rate_limited, true);
});

test("a row that cannot be rendered fails visibly and is not sent", async () => {
  const bad = row(9); bad.payload.order_code = null;
  const h = harness({ rows: [bad] });
  await createSenderHandler({ env, fetch: h.fetch, log: quiet })(post());
  assert.equal(h.calls.sends.length, 0);
  assert.equal(h.calls.results[0].p_error, "render_order_code_required");
});

test("staging allowlist: only listed addresses or domains receive mail", async () => {
  const h = harness({ rows: [row(1, "ORDER_CONFIRMED", "muse@azalrestaurant.com"), row(2, "ORDER_CONFIRMED", "real.guest@gmail.com")] });
  await createSenderHandler({ env: { ...env, EMAIL_ALLOWLIST: "@azalrestaurant.com" }, fetch: h.fetch, log: quiet })(post());
  assert.equal(h.calls.sends.length, 1);
  assert.deepEqual(h.calls.sends[0].body.to, ["muse@azalrestaurant.com"]);
  assert.equal(h.calls.results.find((r) => r.p_id === 2).p_error, "not_on_allowlist");
  assert.ok(allowed(allowlist(""), "anyone@x.invalid"));
  assert.ok(!allowed(allowlist("a@b.invalid"), "A@b.invalid.evil"));
});

test("secret comparison", () => {
  assert.ok(sameSecret("abc", "abc"));
  assert.ok(!sameSecret("abc", "abd"));
  assert.ok(!sameSecret("", ""));
});

// Production 2026-12-01: staging and production share one Resend account and both number outbox rows from 1, so
// "azal-outbox-<id>" collided and Resend answered 409 invalid_idempotent_request. The order's uuid keeps them apart.
test("the idempotency key carries the order id, so two databases never share a key", async () => {
  const a = row(7), b = row(7);
  a.payload = { ...a.payload, order_id: "6F1C0B6E-1111-4222-8333-444455556666" };
  b.payload = { ...b.payload, order_id: "0a1b2c3d-1111-4222-8333-444455556666" };
  const h = harness({ rows: [a], resend: () => ({ status: 200, body: { id: "msg_a" } }) });
  await createSenderHandler({ env, fetch: h.fetch, log: quiet })(post());
  const h2 = harness({ rows: [b], resend: () => ({ status: 200, body: { id: "msg_b" } }) });
  await createSenderHandler({ env, fetch: h2.fetch, log: quiet })(post());
  const ka = h.calls.sends[0].headers["idempotency-key"], kb = h2.calls.sends[0].headers["idempotency-key"];
  assert.equal(ka, "azal-outbox-6f1c0b6e-1111-4222-8333-444455556666-7");
  assert.notEqual(ka, kb);
});

// 0037 (2026-12-01): table-booking emails go through the same sender, from their own outbox and doors.
const RID = "5d0c3a9e-2222-4333-8444-555566667777";
const resv = (id, event_type = "RESERVATION_CONFIRMED", to = "sara@example.invalid") => ({ id, event_type, to_email: to, attempts: 1,
  payload: { reservation_id: RID, code: "ABCD2345", branch_name: "Ottawa", guest_name: "Sara A.", guest_phone: "+13435550101", party_size: 4,
    starts_at: "2026-12-05T00:00:00Z", now: "2026-12-04T12:00:00Z" } });

test("booking emails are sent and recorded at the booking door, with their own idempotency key", async () => {
  const h = harness({ rows: [row(41)], resvRows: [resv(41), resv(42, "RESERVATION_NOTICE", "info@azalrestaurant.com")] });
  const out = await (await createSenderHandler({ env, fetch: h.fetch, log: quiet })(post())).json();
  assert.deepEqual(out, { claimed: 3, sent: 3, failed: 0 });
  const keys = h.calls.sends.map((x) => x.headers["idempotency-key"]);
  assert.deepEqual(keys, ["azal-outbox-41", `azal-resv-${RID}-41`, `azal-resv-${RID}-42`]);   // same row id, never the same key
  assert.match(h.calls.sends[1].body.subject, /AZAL table for 4/);
  assert.match(h.calls.sends[2].body.subject, /New booking ABCD2345/);
  assert.deepEqual(h.calls.results.map((r) => r.p_id), [41]);              // the order door hears only about the order row
  assert.deepEqual(h.calls.resvResults.map((r) => r.p_id), [41, 42]);      // the booking door only about booking rows
});

test("a database without 0037 (production today): order emails go out and nothing else changes", async () => {
  const h = harness({ rows: [row(5)] });
  const out = await (await createSenderHandler({ env, fetch: h.fetch, log: quiet })(post())).json();
  assert.deepEqual(out, { claimed: 1, sent: 1, failed: 0 });
  assert.equal(h.calls.resvClaims, 1);
});

test("a broken booking claim never stops the order emails, and is reported", async () => {
  const errors = [];
  const h = harness({ rows: [row(5)], resvRows: [], resvStatus: 500 });
  const out = await (await createSenderHandler({ env, fetch: h.fetch, log: { error: (...a) => errors.push(a.join(" ")) } })(post())).json();
  assert.deepEqual(out, { claimed: 1, sent: 1, failed: 0, reservation_claim_failed: true });
  assert.ok(errors.some((e) => e.includes("azal_reservation_email_claim")));
});

test("rate limited on orders: the booking outbox waits for the next run", async () => {
  const h = harness({ rows: [row(1)], resvRows: [resv(1)], resend: () => ({ status: 429, body: { name: "rate_limit_exceeded" } }) });
  const out = await (await createSenderHandler({ env, fetch: h.fetch, log: quiet })(post())).json();
  assert.equal(out.rate_limited, true);
  assert.equal(h.calls.resvClaims, 0);
  assert.equal(h.calls.sends.length, 1);
});

test("a booking row that cannot be rendered fails at the booking door and is not sent", async () => {
  const bad = resv(3); bad.payload.code = "";
  const h = harness({ resvRows: [bad] });
  await createSenderHandler({ env, fetch: h.fetch, log: quiet })(post());
  assert.equal(h.calls.sends.length, 0);
  assert.equal(h.calls.resvResults[0].p_error, "render_reservation_code_required");
  assert.equal(h.calls.results.length, 0);
});
