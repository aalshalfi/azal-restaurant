// AZAL email sender (Claude, 2026-12-01). Shared by the email-sender Edge Function and by
// tests/email-sender.test.mjs under Node, so everything is plain JavaScript with its dependencies passed in.
//
// One run: claim a batch from the order outbox (0033 azal_email_claim, service role), render each row with
// email-templates.mjs, send it through Resend, record the result (azal_email_result). Then the same for the
// table-booking outbox (0037 azal_reservation_email_claim / azal_reservation_email_result). A database without
// 0037 (or without 0005) answers the booking claim with 404: that is "no booking emails", never an error, so
// the order emails keep going out exactly as before.
//
// Rules this file keeps, whatever the configuration says:
//   * Nothing is sent unless EMAIL_ENABLED is exactly "true" and RESEND_API_KEY is set.
//   * Only a caller holding EMAIL_CRON_SECRET may start a run (the scheduler); everyone else gets 401.
//   * Each row is sent with Idempotency-Key "azal-outbox-<order id>-<row id>", so a retry after a crash cannot send
//     twice. The order id (a random uuid) keeps keys apart between databases that share one Resend account: staging
//     and production both number their rows from 1, and a bare "azal-outbox-<id>" collided (Resend 409).
//   * When EMAIL_ALLOWLIST is set (staging), mail goes only to those addresses or @domains; others fail
//     visibly with "not_on_allowlist" and are never sent.
//   * The API key, the service key and the email bodies never reach a log line or a response.
import { renderEmail } from "./email-templates.mjs";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function idempotencyKey(row) {
  const rid = String((row && row.payload && row.payload.reservation_id) || "");
  if (UUID.test(rid)) return `azal-resv-${rid.toLowerCase()}-${row.id}`;   // booking rows: own numbering, own prefix
  const oid = String((row && row.payload && row.payload.order_id) || "");
  return UUID.test(oid) ? `azal-outbox-${oid.toLowerCase()}-${row.id}` : `azal-outbox-${row.id}`;
}

const RESEND_URL = "https://api.resend.com/emails";
export const DEFAULTS = Object.freeze({
  from: "AZAL <order@azalrestaurant.com>",
  replyTo: "info@azalrestaurant.com",
  siteUrl: "https://aalshalfi.github.io/azal-restaurant/",
  batch: 20,
});

export function sameSecret(a, b) {
  const x = String(a || ""), y = String(b || "");
  if (!x || !y || x.length !== y.length) return false;
  let d = 0;
  for (let i = 0; i < x.length; i++) d |= x.charCodeAt(i) ^ y.charCodeAt(i);
  return d === 0;
}

export function allowlist(raw) {
  return String(raw || "").split(",").map((s) => s.trim().toLowerCase()).filter(Boolean);
}
export function allowed(list, to) {
  if (!list.length) return true;
  const t = String(to || "").toLowerCase();
  return list.some((e) => (e.startsWith("@") ? t.endsWith(e) : t === e));
}

const json = (status, body) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

export function createSenderHandler({ env, fetch, log = console }) {
  const cfg = {
    enabled: env.EMAIL_ENABLED === "true",
    key: env.RESEND_API_KEY || "",
    secret: env.EMAIL_CRON_SECRET || "",
    from: env.EMAIL_FROM || DEFAULTS.from,
    replyTo: env.EMAIL_REPLY_TO || DEFAULTS.replyTo,
    siteUrl: env.AZAL_SITE_URL || DEFAULTS.siteUrl,
    allow: allowlist(env.EMAIL_ALLOWLIST),
    db: String(env.SUPABASE_URL || "").replace(/\/+$/, ""),
    service: env.SUPABASE_SERVICE_ROLE_KEY || "",
  };

  async function rpc(name, body) {
    const r = await fetch(`${cfg.db}/rest/v1/rpc/${name}`, {
      method: "POST",
      headers: { apikey: cfg.service, authorization: `Bearer ${cfg.service}`, "content-type": "application/json" },
      body: JSON.stringify(body),
    });
    if (!r.ok) throw Object.assign(new Error(`rpc_${name}_${r.status}`), { status: r.status });
    return r.json();
  }
  // Two outboxes, each with its own claim and its own result door. Row ids are only unique inside one outbox.
  const SOURCES = [
    { claim: "azal_email_claim", result: "azal_email_result", optional: false },
    { claim: "azal_reservation_email_claim", result: "azal_reservation_email_result", optional: true },
  ];

  async function sendOne(row, source) {
    const record = (id, ok, providerId, error) =>
      rpc(source.result, { p_id: id, p_ok: ok, p_provider_id: providerId || null, p_error: error || null });
    let msg;
    try {
      msg = renderEmail(row.event_type, row.payload, { siteUrl: cfg.siteUrl });
    } catch (e) {
      await record(row.id, false, null, "render_" + String(e && e.message || "error").slice(0, 80));
      return "failed";
    }
    if (!allowed(cfg.allow, row.to_email)) {
      await record(row.id, false, null, "not_on_allowlist");
      return "failed";
    }
    let r;
    try {
      r = await fetch(RESEND_URL, {
        method: "POST",
        headers: { authorization: `Bearer ${cfg.key}`, "content-type": "application/json", "idempotency-key": idempotencyKey(row) },
        body: JSON.stringify({ from: cfg.from, to: [row.to_email], reply_to: cfg.replyTo, subject: msg.subject, html: msg.html, text: msg.text }),
      });
    } catch {
      await record(row.id, false, null, "network_error");
      return "failed";
    }
    let body = null;
    try { body = await r.json(); } catch { /* a non-JSON answer */ }
    if (r.ok && body && body.id) {
      await record(row.id, true, String(body.id), null);
      return "sent";
    }
    const why = `resend_${r.status}` + (body && body.name ? `_${String(body.name).slice(0, 60)}` : "");
    await record(row.id, false, null, why);
    return r.status === 429 ? "rate_limited" : "failed";
  }

  return async function handler(req) {
    if (req.method !== "POST") return json(405, { error: "method_not_allowed" });
    if (!cfg.secret || !sameSecret(req.headers.get("x-azal-cron"), cfg.secret)) return json(401, { error: "unauthorized" });
    if (!cfg.enabled || !cfg.key) return json(200, { status: "disabled" });
    if (!cfg.db || !cfg.service) return json(500, { error: "not_configured" });
    const out = { claimed: 0, sent: 0, failed: 0 };
    for (const source of SOURCES) {
      let rows;
      try {
        rows = await rpc(source.claim, { p_limit: DEFAULTS.batch });
      } catch (e) {
        if (source.optional && e && e.status === 404) continue;          // this database has no booking outbox yet
        log.error("email-sender: claim failed", source.claim, String(e && e.message));
        if (!source.optional) return json(502, { error: "claim_failed" });
        out.reservation_claim_failed = true;                             // order emails already went out; say so
        continue;
      }
      out.claimed += rows.length;
      for (const row of rows) {
        let res;
        try { res = await sendOne(row, source); } catch (e) {
          log.error("email-sender: record failed", source.result, row.id, String(e && e.message));
          res = "failed";
        }
        if (res === "sent") out.sent++; else out.failed++;
        if (res === "rate_limited") { out.rate_limited = true; break; }   // the rest stay leased and return in 5 minutes
      }
      if (out.rate_limited) break;                                       // Resend said slow down: the next run continues
    }
    return json(200, out);
  };
}
