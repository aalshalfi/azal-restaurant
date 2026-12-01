// email-sender: sends AZAL's queued order emails through Resend (0033 outbox). Called once a minute by the
// database scheduler (pg_cron + pg_net) with the x-azal-cron header. Deployed with verify_jwt = false; the
// shared secret is the guard. Secrets: RESEND_API_KEY, EMAIL_CRON_SECRET, EMAIL_ENABLED ("true" to send),
// optional EMAIL_ALLOWLIST (staging), AZAL_SITE_URL, EMAIL_FROM, EMAIL_REPLY_TO.
// SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY are provided by the platform.
import { createSenderHandler } from "../_shared/email-sender-core.mjs";

const names = ["RESEND_API_KEY", "EMAIL_CRON_SECRET", "EMAIL_ENABLED", "EMAIL_ALLOWLIST", "AZAL_SITE_URL",
  "EMAIL_FROM", "EMAIL_REPLY_TO", "SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY"];
const env = Object.fromEntries(names.map((n) => [n, Deno.env.get(n) || ""]));

Deno.serve(createSenderHandler({ env, fetch: globalThis.fetch.bind(globalThis) }));
