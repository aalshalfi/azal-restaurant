// stripe-webhook: Stripe calls this when a Checkout Session completes (TEST MODE ONLY). The signature
// is verified before anything else; the database then re-checks session, amount and currency.
// Deployed with verify_jwt = false (Stripe sends no Supabase token); the Stripe-Signature is the guard.
// Secrets: STRIPE_WEBHOOK_SECRET (whsec_...). SUPABASE_URL / SUPABASE_ANON_KEY / SUPABASE_SERVICE_ROLE_KEY
// are provided by the platform.
import { createWebhookHandler } from "../_shared/stripe-core.mjs";

const env = {
  STRIPE_WEBHOOK_SECRET: Deno.env.get("STRIPE_WEBHOOK_SECRET") || "",
  SUPABASE_URL: Deno.env.get("SUPABASE_URL") || "",
  SUPABASE_ANON_KEY: Deno.env.get("SUPABASE_ANON_KEY") || "",
  SUPABASE_SERVICE_ROLE_KEY: Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "",
};

Deno.serve(createWebhookHandler({ env, fetch: globalThis.fetch.bind(globalThis) }));
