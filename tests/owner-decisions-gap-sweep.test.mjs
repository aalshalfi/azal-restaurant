// Owner decisions D1, D2, D3, D5, D6 (site gap sweep, 2026-12-05, end of MUSE-REQUESTS.md). D7 was cancelled by the owner and is not tested.
// Source-level spec tests: no network, no database. A test WITHOUT a `todo` flag pins what exists on main today.
// A test WITH `todo` is a SPEC for a decision that is not built yet: it runs, it fails honestly today (node reports it as a
// todo failure and does not fail the suite), and it must be turned into a normal test by the PR that builds the decision.
// Nothing here changes app code, and no spec passes by accident: each one looks for the thing the decision requires.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

const root = new URL("..", import.meta.url).pathname;
const read = (p) => readFileSync(join(root, p), "utf8");
const migrationsDir = join(root, "supabase/migrations");
const migrations = readdirSync(migrationsDir).filter((f) => f.endsWith(".sql")).sort().map((f) => ({ f, sql: read("supabase/migrations/" + f) }));
const allSql = migrations.map((m) => m.sql).join("\n");
const fn = (sql, name) => { // body of the LAST definition of public.<name>, or ""
  const parts = sql.split(new RegExp(`create (?:or replace )?function public\\.${name}\\s*\\(`, "i"));
  return parts.length < 2 ? "" : parts[parts.length - 1].split(/\n\$[a-z_]*\$;/i)[0];
};
const client = ["track.js", "member-history.js", "staff.js", "admin.js", "admin-actions.js", "admin-shell.js", "script.js"].map(read).join("\n");
const todo = (why) => ({ todo: "NOT BUILT: " + why });

// ---------------------------------------------------------------- D1 customer self-cancel before acceptance
test("D1 foundation: today only staff reject a placed order, and only before acceptance", () => {
  const reject = fn(read("supabase/migrations/0028_asap_flag_reject_before_accept.sql"), "staff_update_order");
  assert.match(reject, /<> 'placed' then raise exception 'already_accepted'/);
  assert.match(reject, /unpaid_order/);
});

test("D1 foundation: the customer-facing tracking page has no cancel control today", () => {
  assert.doesNotMatch(read("track.js"), /cancelOrder|trkCancel|cancel-order|data-cancel/i);
});

test("D1 spec: a customer RPC cancels only a placed order of the caller (or holder of the tracking token)", todo("no customer cancel RPC exists"), () => {
  const rpc = fn(allSql, "azal_customer_cancel_order") || fn(allSql, "customer_cancel_order") || fn(allSql, "cancel_my_order");
  assert.ok(rpc, "a customer cancel function must exist");
  assert.match(rpc, /fulfilment_status\s*<>\s*'placed'|fulfilment_status\s*is distinct from\s*'placed'/);
  assert.match(rpc, /already_accepted|too_late/);
});

test("D1 spec: the cancel is full, automatic and needs NO admin approval", todo("no customer cancel RPC exists"), () => {
  const rpc = fn(allSql, "azal_customer_cancel_order") || fn(allSql, "customer_cancel_order") || fn(allSql, "cancel_my_order");
  assert.ok(rpc);
  assert.match(rpc, /refund_requests/, "queues the refund itself");
  assert.doesNotMatch(rpc, /approv|admin_confirm|pending_approval/i);
  assert.match(rpc, /fulfilment_status\s*=\s*'cancelled'/, "the kitchen card is marked cancelled, not deleted");
  assert.doesNotMatch(rpc, /delete\s+from\s+public\.orders/i);
});

test("D1 spec: points are untouched by a customer cancel except returning redeemed points", todo("no customer cancel RPC exists"), () => {
  const rpc = fn(allSql, "azal_customer_cancel_order") || fn(allSql, "customer_cancel_order") || fn(allSql, "cancel_my_order");
  assert.ok(rpc);
  assert.doesNotMatch(rpc, /entry_type\s*=?\s*'(earn|earned|order_earn)'/);
});

test("D1 spec: tracking page and member history offer Cancel only while placed, and drop it after acceptance", todo("no cancel action in track.js or member-history.js"), () => {
  const t = read("track.js"), h = read("member-history.js");
  for (const src of [t, h]) assert.match(src, /cancel/i);
  assert.match(t, /status\s*===\s*["']placed["'][^;\n]*cancel|cancel[^;\n]*status\s*===\s*["']placed["']/is);
});

// ---------------------------------------------------------------- D2 unaccepted-order safety net
test("D2 foundation: refunds are idempotent in the database (one per order and kind) and in Stripe", () => {
  const r = read("supabase/migrations/0034_stripe_refunds.sql");
  assert.match(r, /constraint refund_requests_once unique \(order_id, kind\)/);
  assert.match(r, /on conflict \(order_id, kind\) do nothing/);
  assert.match(read("supabase/functions/_shared/stripe-refund-core.mjs"), /dempotency/);
});

test("D2 foundation: an accepted order can never be rejected by the server path that exists today", () => {
  assert.match(read("supabase/migrations/0028_asap_flag_reject_before_accept.sql"), /<> 'placed' then raise exception 'already_accepted'/);
});

test("D2 spec: an auto-cancel function exists, re-checks 'placed' at execution time and locks the row", todo("no auto-cancel function"), () => {
  const f = fn(allSql, "azal_auto_cancel_unaccepted") || fn(allSql, "azal_autocancel_unaccepted") || fn(allSql, "azal_cancel_unaccepted");
  assert.ok(f, "an auto-cancel function must exist");
  assert.match(f, /for update/i, "row lock so a last-second acceptance cannot race it");
  assert.match(f, /fulfilment_status\s*=\s*'placed'|fulfilment_status\s*<>\s*'placed'/);
  assert.doesNotMatch(f, /fulfilment_status\s+in\s*\([^)]*'accepted'/i, "never selects an accepted order");
});

test("D2 spec: threshold defaults to 10 minutes and is adjustable from the admin panel", todo("no threshold setting"), () => {
  assert.match(allSql, /(auto_?cancel|unaccepted)[a-z_]*\s*(minutes|_min)[^;]*default\s*10|default\s*10[^;]*(auto_?cancel|unaccepted)/i);
  assert.match(client, /(auto_?cancel|unaccepted)[a-z_]*(minutes|_min)/i, "an admin control writes it");
});

test("D2 spec: the clock starts at placement for ASAP and at queue entry for scheduled orders", todo("no clock rule"), () => {
  const f = fn(allSql, "azal_auto_cancel_unaccepted") || fn(allSql, "azal_autocancel_unaccepted") || fn(allSql, "azal_cancel_unaccepted");
  assert.ok(f);
  assert.match(f, /asap/i);
  assert.match(f, /placed_at/);
  assert.match(f, /pickup_at|ready_by|queue_entry|due_at/i, "scheduled orders count from their queue-entry moment, not from placement");
});

test("D2 spec: auto-cancel queues a full refund through the same idempotent path (no double refund)", todo("no auto-cancel function"), () => {
  const f = fn(allSql, "azal_auto_cancel_unaccepted") || fn(allSql, "azal_autocancel_unaccepted") || fn(allSql, "azal_cancel_unaccepted");
  assert.ok(f);
  assert.match(f, /refund_requests|azal_admin_refund_effects/);
  assert.match(f, /on conflict|already_cancelled|fulfilment_status\s*=\s*'cancelled'/i, "a second run does nothing");
});

test("D2 spec: one exception email and one Today critical-attention entry per auto-cancel", todo("no auto-cancel email or Today entry"), () => {
  assert.match(allSql + read("supabase/functions/_shared/email-templates.mjs"), /AUTO_CANCEL|ORDER_AUTO_CANCELLED|unaccepted_cancel/i);
  assert.match(read("admin-shell.js"), /auto[_-]?cancel|unaccepted/i);
});

// ---------------------------------------------------------------- D3 special dates block ordering server-side
test("D3 foundation: bookings already have per-date closures; ordering uses weekly hours only", () => {
  assert.match(read("supabase/migrations/0005_reservations.sql"), /create table if not exists public\.reservation_closures/);
  assert.doesNotMatch(fn(read("supabase/migrations/0040_no_slot_cap.sql"), "place_order"), /reservation_closures|special_dates/);
});

test("D3 spec: one special-dates table is shared by ordering and bookings", todo("no shared special-dates table"), () => {
  assert.match(allSql, /create table (if not exists )?public\.(special_dates|branch_special_dates|branch_closures)/i);
});

test("D3 spec: place_order revalidates against the special-dates table server-side", todo("place_order ignores special dates"), () => {
  assert.match(fn(allSql, "place_order"), /special_dates|branch_special_dates|branch_closures/i);
});

test("D3 spec: checkout never offers a slot a closure forbids", todo("checkout slot builder ignores special dates"), () => {
  assert.match(read("checkout.js") + read("script.js"), /special_?dates|specialDates|closures/i);
});

// ---------------------------------------------------------------- D5 admin resend confirmation / copy tracking link
test("D5 foundation: the order detail exists and admin actions are audited through admin_audit_log", () => {
  assert.match(read("supabase/migrations/0025_admin_cancel_refund_points.sql"), /insert into public\.admin_audit_log\(actor_user_id, action, target_type, target_id/);
});

test("D5 spec: 'Resend confirmation email' re-queues ORDER_CONFIRMED through the outbox and is audited", todo("no resend RPC"), () => {
  const f = fn(allSql, "azal_admin_resend_confirmation") || fn(allSql, "azal_admin_order_resend_email");
  assert.ok(f, "an admin resend function must exist");
  assert.match(f, /ORDER_CONFIRMED/);
  assert.match(f, /email_outbox|azal_email/i);
  assert.match(f, /admin_audit_log/, "actor, order, time");
});

test("D5 spec: resend cannot be hammered into duplicate emails (idempotent per request key or throttled)", todo("no resend RPC"), () => {
  const f = fn(allSql, "azal_admin_resend_confirmation") || fn(allSql, "azal_admin_order_resend_email");
  assert.ok(f);
  assert.match(f, /request_key|p_key|rate_limited/);
});

test("D5 spec: the order detail has Resend and Copy tracking link, and copying is audited", todo("no buttons in admin.js / admin-actions.js"), () => {
  const ui = read("admin.js") + read("admin-actions.js");
  assert.match(ui, /resend/i);
  assert.match(ui, /copy.{0,20}track|track.{0,20}copy/i);
  assert.match(ui, /clipboard/i);
  assert.match(allSql, /tracking_link_copied|order_tracking_copied/i, "copy writes an audit row");
});

// ---------------------------------------------------------------- D6 Not collected terminal state
test("D6 foundation: Ready is not terminal today; the only way out is hand-over", () => {
  const baseline = read("docs/schema-reference/0001_azal_staging_baseline.sql");
  assert.match(baseline, /fulfilment_status in \('placed','accepted','preparing','ready','handed_over','cancelled'\)/);
  assert.doesNotMatch(allSql, /not_collected/i);
});

test("D6 spec: 'not_collected' is an allowed terminal status", todo("status constraint has no not_collected"), () => {
  assert.match(allSql, /fulfilment_status in \([^)]*'not_collected'/i);
});

test("D6 spec: only a past-day Ready order can be marked, by staff, with actor + timestamp in History", todo("no mark-not-collected RPC"), () => {
  const f = fn(allSql, "azal_mark_not_collected") || fn(allSql, "staff_mark_not_collected") || fn(allSql, "azal_kitchen_mark_not_collected");
  assert.ok(f, "a mark-not-collected function must exist");
  assert.match(f, /fulfilment_status\s*(<>|!=|is distinct from)\s*'ready'|fulfilment_status\s*=\s*'ready'/);
  assert.match(f, /order_events/);
  assert.match(f, /auth\.uid\(\)/);
});

test("D6 spec: money stays collected and no points move", todo("no mark-not-collected RPC"), () => {
  const f = fn(allSql, "azal_mark_not_collected") || fn(allSql, "staff_mark_not_collected") || fn(allSql, "azal_kitchen_mark_not_collected");
  assert.ok(f);
  assert.doesNotMatch(f, /refund_requests|payment_status\s*=\s*'refunded'|points_ledger|redeem_refund/i);
});

test("D6 spec: the kitchen offers one-tap marking and the Reports ready-not-collected measure is computable", todo("no UI or report measure"), () => {
  assert.match(read("staff.js"), /not_collected/);
  assert.match(allSql, /not_collected/i);
});
