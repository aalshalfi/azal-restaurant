// AZAL × Stripe refunds, TEST MODE ONLY (Claude, 2026-12-01). Shared by the stripe-refund Edge Function and
// tests/stripe-refund.test.mjs. One run: claim due refund requests (0034 azal_refund_claim), send each to
// Stripe (POST /v1/refunds, or GET /v1/refunds/<id> for one Stripe left pending), record the answer
// (azal_refund_result). The database decides the amount; this file only carries it.
//
// Rules this file keeps, whatever the configuration says:
//   * Only a TEST secret key is used; a live key is refused before any call (isTestSecretKey).
//   * Only a caller with REFUND_CRON_SECRET (the scheduler) can start a run.
//   * Each request is sent with Idempotency-Key "azal-refund-<request id>": a retry can never refund twice.
//   * Keys never reach a log line or a response.
import { isTestSecretKey, formEncode } from "./stripe-core.mjs";
import { sameSecret } from "./email-sender-core.mjs";

const json = (status, body) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

export function createRefundHandler({ env, fetch, log = console }) {
  const db = String(env.SUPABASE_URL || "").replace(/\/+$/, "");
  const service = env.SUPABASE_SERVICE_ROLE_KEY || "";
  const key = env.STRIPE_SECRET_KEY || "";

  async function rpc(name, body) {
    const r = await fetch(`${db}/rest/v1/rpc/${name}`, {
      method: "POST",
      headers: { apikey: service, authorization: `Bearer ${service}`, "content-type": "application/json" },
      body: JSON.stringify(body),
    });
    if (!r.ok) throw new Error(`rpc_${name}_${r.status}`);
    return r.json();
  }

  async function stripe(row) {
    if (row.stripe_refund_id) {
      return fetch(`https://api.stripe.com/v1/refunds/${encodeURIComponent(row.stripe_refund_id)}`, {
        method: "GET", headers: { authorization: `Bearer ${key}` } });
    }
    return fetch("https://api.stripe.com/v1/refunds", {
      method: "POST",
      headers: { authorization: `Bearer ${key}`, "content-type": "application/x-www-form-urlencoded", "idempotency-key": `azal-refund-${row.id}` },
      body: formEncode({ payment_intent: row.payment_intent, amount: row.amount_cents, reason: "requested_by_customer",
        metadata: { refund_request_id: row.id, order_id: row.order_id, kind: row.kind } }),
    });
  }

  async function one(row) {
    let r, body = null;
    try { r = await stripe(row); } catch { await rpc("azal_refund_result", { p_id: row.id, p_status: "failed", p_error: "network_error" }); return "failed"; }
    try { body = await r.json(); } catch { /* non-JSON */ }
    if (!r.ok || !body || body.object !== "refund") {
      const code = body && body.error && (body.error.code || body.error.type);
      await rpc("azal_refund_result", { p_id: row.id, p_status: "failed", p_error: `stripe_${r.status}` + (code ? "_" + String(code).slice(0, 60) : "") });
      return "failed";
    }
    // Refuse only an explicitly live refund object. Current Stripe API versions omit the
    // livemode field from API objects entirely (undefined here), which the old !== false
    // check refused as well — it rejected every legitimate test refund on the sandbox
    // account (proven live 2026-12-01: refund re_3UhhosRsTuwmeHOs0Y23v6vN succeeded in
    // Stripe while this guard recorded live_refund_refused). The mode guarantee is the
    // test-key gate above: a live key is refused before any call, so an object answered
    // to a test key cannot be a live refund.
    if (body.livemode === true) {
      await rpc("azal_refund_result", { p_id: row.id, p_status: "failed", p_refund_id: body.id, p_error: "live_refund_refused" });
      return "failed";
    }
    const st = body.status === "succeeded" ? "succeeded" : body.status === "pending" || body.status === "requires_action" ? "pending" : "failed";
    await rpc("azal_refund_result", { p_id: row.id, p_status: st, p_refund_id: body.id, p_amount: body.amount,
      p_error: st === "failed" ? `stripe_refund_${String(body.status).slice(0, 30)}` + (body.failure_reason ? "_" + String(body.failure_reason).slice(0, 40) : "") : null });
    return st;
  }

  return async function handler(req) {
    if (req.method !== "POST") return json(405, { error: "method_not_allowed" });
    if (!env.REFUND_CRON_SECRET || !sameSecret(req.headers.get("x-azal-cron"), env.REFUND_CRON_SECRET)) return json(401, { error: "unauthorized" });
    if (!isTestSecretKey(key)) return json(200, { status: "disabled", reason: "test_key_required" });
    if (!db || !service) return json(500, { error: "not_configured" });
    let rows;
    try { rows = await rpc("azal_refund_claim", { p_limit: 10 }); } catch (e) {
      log.error("stripe-refund: claim failed", String(e && e.message)); return json(502, { error: "claim_failed" });
    }
    const out = { claimed: rows.length, succeeded: 0, pending: 0, failed: 0 };
    for (const row of rows) {
      let st;
      try { st = await one(row); } catch (e) { log.error("stripe-refund: record failed", row.id, String(e && e.message)); st = "failed"; }
      out[st] = (out[st] || 0) + 1;
    }
    return json(200, out);
  };
}
