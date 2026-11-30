// stripe-checkout: create a Stripe Checkout Session (TEST MODE ONLY) for one unpaid pickup order.
// All logic lives in ../_shared/stripe-core.mjs, which the Node suite tests directly.
// Secrets (Supabase Edge Function secrets, never the repository): STRIPE_SECRET_KEY (sk_test_...),
// AZAL_SITE_ORIGINS (comma-separated site origins). SUPABASE_URL / SUPABASE_ANON_KEY /
// SUPABASE_SERVICE_ROLE_KEY are provided by the platform.
import { createCheckoutHandler } from "../_shared/stripe-core.mjs";

const env = {
  STRIPE_SECRET_KEY: Deno.env.get("STRIPE_SECRET_KEY") || "",
  AZAL_SITE_ORIGINS: Deno.env.get("AZAL_SITE_ORIGINS") || "",
  SUPABASE_URL: Deno.env.get("SUPABASE_URL") || "",
  SUPABASE_ANON_KEY: Deno.env.get("SUPABASE_ANON_KEY") || "",
  SUPABASE_SERVICE_ROLE_KEY: Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "",
};

Deno.serve(createCheckoutHandler({ env, fetch: globalThis.fetch.bind(globalThis) }));
