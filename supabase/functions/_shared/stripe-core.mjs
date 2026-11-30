// AZAL × Stripe Checkout, TEST MODE ONLY (Claude, 2026-11-29). Shared by the stripe-checkout and
// stripe-webhook Edge Functions, and imported directly by tests/stripe-core.test.mjs under Node, so
// everything here is plain JavaScript with its dependencies passed in (env, fetch, clock).
//
// Rules this file enforces, whatever the configuration says:
//   * Only a TEST secret key (sk_test_ / rk_test_) is ever used. A live key is refused before any call.
//   * The amount charged is the order's total_cents as the database states it (azal_stripe_begin).
//     The browser sends an order id and, for a guest, the email it was placed with. Nothing else.
//   * No card data passes through here: the guest pays on Stripe's own hosted page.
//   * A webhook is acted on only after its Stripe-Signature verifies, only for a test-mode event, and
//     the database then checks the session, amount and currency again (azal_stripe_mark_paid).

const enc = new TextEncoder();
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
export const SESSION_MINUTES = 30; // Stripe's minimum; the order's own 15-minute window is checked first

export function isTestSecretKey(key) {
  return typeof key === "string" && /^(sk|rk)_test_[A-Za-z0-9]{10,}$/.test(key);
}

// Site origins allowed to start a checkout and to be sent back to. Comma-separated, exact origins.
export function allowedOrigins(raw) {
  return String(raw || "").split(",").map((s) => s.trim().replace(/\/+$/, "")).filter((s) => /^https?:\/\/[^/\s]+$/.test(s));
}

// The path the guest came from, so Stripe can send them back to the same page. Only a plain site path:
// no scheme, no host, no "//", no query or fragment. Anything else falls back to menu.html.
export function safeReturnPath(raw) {
  const p = String(raw || "");
  if (!/^\/[A-Za-z0-9._~\-/]{0,200}$/.test(p) || p.includes("//") || p.includes("/../") || p.endsWith("/..")) return "/menu.html";
  return p;
}

export function formEncode(obj, prefix = "", out = []) {
  for (const [k, v] of Object.entries(obj)) {
    if (v === undefined || v === null) continue;
    const key = prefix ? `${prefix}[${k}]` : k;
    if (typeof v === "object") formEncode(v, key, out);
    else out.push(encodeURIComponent(key) + "=" + encodeURIComponent(String(v)));
  }
  return out.join("&");
}

const STRIPE_LOCALES = { en: "en", fr: "fr-CA" };

// The Checkout Session, from the order row only. One line, the order's exact total: the dishes, the
// options, the HST and the tip were all priced by place_order, and splitting them again here would be
// a second place where money is computed.
export function sessionParams(order, { origin, returnPath, lang, nowMs }) {
  const back = origin + safeReturnPath(returnPath);
  const q = (state) => `${back}?azal_pay=${state}&order=${encodeURIComponent(order.order_id)}`;
  const code = order.order_code != null ? String(order.order_code) : "";
  return {
    mode: "payment",
    client_reference_id: order.order_id,
    success_url: q("success"),
    cancel_url: q("cancel"),
    locale: STRIPE_LOCALES[lang] || "auto",
    expires_at: Math.floor(nowMs / 1000) + SESSION_MINUTES * 60,
    metadata: { order_id: order.order_id, order_code: code, mode: "stripe_test" },
    payment_intent_data: { metadata: { order_id: order.order_id, order_code: code } },
    line_items: { 0: {
      quantity: 1,
      price_data: {
        currency: "cad",
        unit_amount: order.total_cents,
        product_data: { name: code ? `AZAL pickup order ${code}` : "AZAL pickup order",
          description: "Pickup order, priced by AZAL. Includes HST and any tip. TEST MODE: no real payment." },
      },
    } },
  };
}

const json = (status, body, headers = {}) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json", ...headers } });

function corsFor(req, origins) {
  const o = req.headers.get("origin") || "";
  const allow = origins.includes(o) ? o : "";
  const h = { "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS", Vary: "Origin" };
  if (allow) h["Access-Control-Allow-Origin"] = allow;
  return { allow, headers: h };
}

// A signed-in member sends a session JWT, passed on so the database sees who they are. A guest sends the
// site's publishable key (sb_publishable_…), which is not a JWT: the call then goes as plain anon.
export function callerJwt(authHeader) {
  const h = String(authHeader || "");
  return /^Bearer [A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(h) ? h : "";
}

async function rpc(fetchFn, env, name, body, authHeader, useServiceKey) {
  const key = useServiceKey ? env.SUPABASE_SERVICE_ROLE_KEY : env.SUPABASE_ANON_KEY;
  const res = await fetchFn(String(env.SUPABASE_URL).replace(/\/+$/, "") + "/rest/v1/rpc/" + name, {
    method: "POST",
    headers: { apikey: key, Authorization: useServiceKey ? "Bearer " + key : callerJwt(authHeader) || "Bearer " + key, "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  let data = null; try { data = await res.json(); } catch { /* empty body */ }
  if (!res.ok) {
    const m = String((data && data.message) || "error");
    throw Object.assign(new Error(m), { code: /^[a-z_]+$/.test(m) ? m : "error", status: res.status });
  }
  return data;
}

// POST /functions/v1/stripe-checkout  { order_id, guest_email?, return_path?, lang? }  ->  { url }
export function createCheckoutHandler({ env, fetch: fetchFn, now = () => Date.now(), log = console }) {
  const origins = allowedOrigins(env.AZAL_SITE_ORIGINS);
  return async function handle(req) {
    const cors = corsFor(req, origins);
    if (req.method === "OPTIONS") return new Response(null, { status: cors.allow ? 204 : 403, headers: cors.headers });
    if (req.method !== "POST") return json(405, { error: "method_not_allowed" }, cors.headers);
    if (!cors.allow) return json(403, { error: "origin_not_allowed" }, cors.headers);
    if (!isTestSecretKey(env.STRIPE_SECRET_KEY)) return json(503, { error: "stripe_test_key_missing" }, cors.headers);
    if (!env.SUPABASE_URL || !env.SUPABASE_ANON_KEY || !env.SUPABASE_SERVICE_ROLE_KEY) return json(503, { error: "not_configured" }, cors.headers);

    let body = null; try { body = await req.json(); } catch { body = null; }
    const orderId = body && typeof body.order_id === "string" ? body.order_id : "";
    if (!UUID.test(orderId)) return json(400, { error: "invalid_order" }, cors.headers);
    const email = body && typeof body.guest_email === "string" ? body.guest_email.trim().toLowerCase() : "";
    if (email && (email.length > 254 || !EMAIL.test(email))) return json(400, { error: "invalid_guest" }, cors.headers);

    try {
      // As the caller: the database decides whether this person may pay this order, and for how much.
      const order = await rpc(fetchFn, env, "azal_stripe_begin", email ? { p_order: orderId, p_guest_email: email } : { p_order: orderId },
        req.headers.get("authorization"), false);
      if (!order || order.order_id !== orderId || !Number.isSafeInteger(order.total_cents) || order.total_cents < 50 || order.currency !== "cad") {
        return json(409, { error: "order_not_payable" }, cors.headers);
      }
      const params = sessionParams(order, { origin: cors.allow, returnPath: body.return_path, lang: body.lang, nowMs: now() });
      const res = await fetchFn("https://api.stripe.com/v1/checkout/sessions", {
        method: "POST",
        headers: { Authorization: "Bearer " + env.STRIPE_SECRET_KEY, "Content-Type": "application/x-www-form-urlencoded",
          // One session per order and amount: a double tap or a retry gets the same session back.
          "Idempotency-Key": `azal-checkout-${orderId}-${order.total_cents}` },
        body: formEncode(params),
      });
      let s = null; try { s = await res.json(); } catch { s = null; }
      if (!res.ok || !s || typeof s.id !== "string" || typeof s.url !== "string") {
        log.error("[stripe-checkout] session create failed", { status: res.status, type: s && s.error && s.error.type });
        return json(502, { error: "stripe_unavailable" }, cors.headers);
      }
      if (s.livemode !== false || !s.id.startsWith("cs_test_")) return json(502, { error: "not_test_mode" }, cors.headers);
      if (!/^https:\/\/checkout\.stripe\.com\//.test(s.url)) return json(502, { error: "stripe_unavailable" }, cors.headers);
      await rpc(fetchFn, env, "azal_stripe_session_record", { p_order: orderId, p_session: s.id, p_amount: order.total_cents }, null, true);
      return json(200, { url: s.url, session_id: s.id }, cors.headers);
    } catch (e) {
      const code = (e && e.code) || "error";
      const status = ["order_not_found"].includes(code) ? 404
        : ["already_paid", "order_closed", "payment_window_expired", "points_insufficient", "amount_too_small"].includes(code) ? 409
        : code === "payments_not_in_stripe_test_mode" ? 503 : 500;
      if (status === 500) log.error("[stripe-checkout] failed", { code, message: e && e.message });
      return json(status, { error: status === 500 ? "error" : code }, cors.headers);
    }
  };
}

// ---------- webhook signature (Stripe's scheme: HMAC-SHA256 over "t.payload", hex, header v1=) ----------
function hex(buf) { return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join(""); }
function safeEqual(a, b) {
  if (typeof a !== "string" || typeof b !== "string" || a.length !== b.length) return false;
  let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}
export async function stripeSignature(secret, timestamp, payload) {
  const key = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return hex(await crypto.subtle.sign("HMAC", key, enc.encode(`${timestamp}.${payload}`)));
}
export async function verifyStripeSignature(payload, header, secret, nowMs, toleranceSec = 300) {
  if (typeof secret !== "string" || !secret.startsWith("whsec_")) return { ok: false, reason: "no_secret" };
  const parts = String(header || "").split(",").map((p) => p.trim().split("="));
  const t = Number((parts.find(([k]) => k === "t") || [])[1]);
  const sigs = parts.filter(([k]) => k === "v1").map(([, v]) => v);
  if (!Number.isSafeInteger(t) || !sigs.length) return { ok: false, reason: "malformed" };
  if (Math.abs(Math.floor(nowMs / 1000) - t) > toleranceSec) return { ok: false, reason: "stale" };
  const want = await stripeSignature(secret, t, payload);
  return sigs.some((s) => safeEqual(s, want)) ? { ok: true } : { ok: false, reason: "mismatch" };
}

const PAID_EVENTS = new Set(["checkout.session.completed", "checkout.session.async_payment_succeeded"]);

// POST /functions/v1/stripe-webhook  (Stripe calls this; deploy with verify_jwt = false)
export function createWebhookHandler({ env, fetch: fetchFn, now = () => Date.now(), log = console }) {
  return async function handle(req) {
    if (req.method !== "POST") return json(405, { error: "method_not_allowed" });
    const payload = await req.text();
    const v = await verifyStripeSignature(payload, req.headers.get("stripe-signature"), env.STRIPE_WEBHOOK_SECRET, now());
    if (!v.ok) return json(400, { error: "bad_signature" });
    let event = null; try { event = JSON.parse(payload); } catch { return json(400, { error: "bad_payload" }); }
    if (!event || event.livemode !== false) return json(400, { error: "live_events_refused" });
    if (!PAID_EVENTS.has(event.type)) return json(200, { received: true, ignored: event.type });
    const s = event.data && event.data.object;
    if (!s || s.object !== "checkout.session" || s.livemode !== false) return json(400, { error: "bad_payload" });
    if (s.payment_status !== "paid") return json(200, { received: true, ignored: "not_paid_yet" });
    const orderId = (s.metadata && s.metadata.order_id) || s.client_reference_id;
    if (!UUID.test(String(orderId || "")) || (s.client_reference_id && s.client_reference_id !== orderId)) return json(400, { error: "bad_payload" });
    try {
      const r = await rpc(fetchFn, env, "azal_stripe_mark_paid", {
        p_order: orderId, p_session: s.id, p_event_id: event.id, p_amount: s.amount_total, p_currency: s.currency,
        p_payment_intent: typeof s.payment_intent === "string" ? s.payment_intent : null,
      }, null, true);
      if (r && r.outcome !== "paid" && r.outcome !== "duplicate") log.warn("[stripe-webhook] payment needs a refund", { order: orderId, outcome: r.outcome });
      return json(200, { received: true, outcome: r && r.outcome });
    } catch (e) {
      const code = (e && e.code) || "error";
      // A refused event (unknown session, wrong amount) is answered 400 so it shows as failed in the
      // Stripe dashboard; anything else is 500 so Stripe retries it.
      const refused = ["unknown_session", "amount_mismatch", "currency_mismatch", "invalid_event", "order_not_found", "payments_not_in_stripe_test_mode"].includes(code);
      log.error("[stripe-webhook] mark_paid failed", { code, order: orderId });
      return json(refused ? 400 : 500, { error: refused ? code : "error" });
    }
  };
}
