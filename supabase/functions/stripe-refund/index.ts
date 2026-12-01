// stripe-refund: sends AZAL's refund requests (0034) to Stripe, TEST MODE ONLY. Called once a minute by the
// database scheduler with the x-azal-cron header; deployed with verify_jwt = false (the secret is the guard).
// Secrets: STRIPE_SECRET_KEY (sk_test_..., already set for stripe-checkout), REFUND_CRON_SECRET.
// SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY are provided by the platform.
import { createRefundHandler } from "../_shared/stripe-refund-core.mjs";

const names = ["STRIPE_SECRET_KEY", "REFUND_CRON_SECRET", "SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY"];
const env = Object.fromEntries(names.map((n) => [n, Deno.env.get(n) || ""]));

Deno.serve(createRefundHandler({ env, fetch: globalThis.fetch.bind(globalThis) }));
