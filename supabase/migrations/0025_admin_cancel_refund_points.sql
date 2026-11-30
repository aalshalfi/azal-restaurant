-- AZAL 0025: Cancel, refund and points adjustment for the Admin (T-20 and T-13, phase 1c) (Claude, 2026-11-30).
-- Apply after 0024. Idempotent. Staging first; production only on the owner's word.
--
-- Admin only. Managers, staff, branch Orders accounts, customers and guests get not_allowed.
-- Every action:
--   * is one SECURITY DEFINER function with an empty search_path;
--   * takes a request key, so a second click or a retry returns the first outcome and changes nothing;
--   * writes one admin_audit_log row;
--   * never deletes or edits a ledger row, and never touches an order's snapshots or totals.
--
-- Money: refunds here are TEST refunds only. A refund is recorded only for an order paid through the test
-- provider (azal-test). Any other provider (Stripe test or live) gets refund_requires_provider: a real refund
-- must come from that provider, and this database must never claim one it did not see.
--
-- Points: a cancel or refund returns the points redeemed on the order (redeem_refund) and takes back the
-- points it earned (earn_reversal). A pending guest claim for that order is voided. Each happens at most once:
-- the ledger's unique indexes, plus `on conflict do nothing`, make a retry a no-op.
-- An adjustment is a new ledger entry type, 'adjustment', with either sign. It may not take a balance below 0.

-- ---------- ledger: a new entry type for adjustments ----------
alter table public.points_ledger drop constraint if exists points_ledger_entry_type_check;
alter table public.points_ledger add constraint points_ledger_entry_type_check
  check (entry_type in ('earn', 'redeem', 'earn_reversal', 'redeem_refund', 'adjustment'));
alter table public.points_ledger drop constraint if exists points_event_sign;
alter table public.points_ledger add constraint points_event_sign check (
  (entry_type in ('earn', 'redeem_refund') and delta_points > 0)
  or (entry_type in ('redeem', 'earn_reversal') and delta_points < 0)
  or (entry_type = 'adjustment' and delta_points <> 0));

-- Why the restaurant cancelled an order, as the customer sees it. Kept apart from rejection_reason, which
-- means "the kitchen rejected it" and keeps its own wording on the customer's screens.
alter table public.orders add column if not exists cancel_reason text;
alter table public.orders drop constraint if exists orders_cancel_reason_length;
alter table public.orders add constraint orders_cancel_reason_length
  check (cancel_reason is null or char_length(cancel_reason) between 1 and 500);

-- A guest claim for a cancelled or refunded order can no longer be claimed.
alter table public.points_claims drop constraint if exists points_claims_status_check;
alter table public.points_claims add constraint points_claims_status_check
  check (status in ('pending', 'claimed', 'voided'));

-- Finds an earlier outcome for the same request key (idempotency).
create index if not exists admin_audit_log_request_key_idx
  on public.admin_audit_log ((metadata ->> 'request_key')) where metadata ? 'request_key';

-- ---------- shared checks ----------
create or replace function public.azal_admin_clean_reason(p_reason text)
returns text
language plpgsql
immutable
set search_path = ''
as $fn$
declare v text;
begin
  v := pg_catalog.btrim(p_reason, U&'\0009\000A\000B\000C\000D\0020\0085\00A0\1680\2000\2001\2002\2003\2004\2005\2006\2007\2008\2009\200A\2028\2029\202F\205F\3000\FEFF');
  if v is null or v = '' then raise exception 'reason_required'; end if;
  if pg_catalog.char_length(v) > 500 then raise exception 'reason_too_long'; end if;
  return v;
end;
$fn$;
revoke all on function public.azal_admin_clean_reason(text) from public, anon, authenticated;

create or replace function public.azal_admin_check_key(p_key text)
returns void
language plpgsql
immutable
set search_path = ''
as $fn$
begin
  if p_key is null or p_key !~ '^[A-Za-z0-9_-]{16,128}$' then raise exception 'invalid_request_key'; end if;
end;
$fn$;
revoke all on function public.azal_admin_check_key(text) from public, anon, authenticated;

-- The earlier outcome of this request key for this action and target, or null.
create or replace function public.azal_admin_prior_outcome(p_action text, p_target text, p_key text)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $fn$
  select a.metadata -> 'result'
  from public.admin_audit_log a
  where a.metadata ->> 'request_key' = p_key and a.action = p_action and a.target_id = p_target
  order by a.id limit 1;
$fn$;
revoke all on function public.azal_admin_prior_outcome(text, text, text) from public, anon, authenticated;

-- Refund money (test provider only) and undo the order's points. Called with the order row locked.
create or replace function public.azal_admin_refund_effects(p_order uuid, p_reason text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  v_o public.orders;
  v_provider text;
  v_earn record;
  v_returned integer := 0;
  v_reversed integer := 0;
  v_claim_voided boolean := false;
begin
  select * into v_o from public.orders where id = p_order;
  if v_o.payment_status <> 'paid' then raise exception 'not_paid'; end if;
  -- Who took the money. Orders paid before payment_events existed carry only a 'paid' order event: test money.
  select pe.provider into v_provider from public.payment_events pe
   where pe.order_id = p_order and pe.event_type = 'payment_succeeded' order by pe.id desc limit 1;
  if coalesce(v_provider, 'azal-test') <> 'azal-test' then raise exception 'refund_requires_provider'; end if;

  insert into public.payment_events (order_id, provider, provider_event_id, event_type, amount_cents)
  values (p_order, 'azal-test', 'test_refund_' || p_order, 'refund_succeeded', v_o.total_cents)
  on conflict (provider, provider_event_id) do nothing;
  update public.orders set payment_status = 'refunded', updated_at = pg_catalog.now() where id = p_order;

  if v_o.redeemed_points > 0 and v_o.user_id is not null then
    insert into public.points_ledger (user_id, order_id, event_key, entry_type, delta_points, reason)
    values (v_o.user_id, v_o.id, 'redeem_refund:' || v_o.id, 'redeem_refund', v_o.redeemed_points,
            'Order ' || v_o.order_code || ' refunded: points returned')
    on conflict do nothing;
    if found then v_returned := v_o.redeemed_points; end if;
  end if;

  select l.user_id, l.delta_points into v_earn from public.points_ledger l
   where l.order_id = p_order and l.entry_type = 'earn' limit 1;
  if found then
    insert into public.points_ledger (user_id, order_id, event_key, entry_type, delta_points, reason)
    values (v_earn.user_id, p_order, 'earn_reversal:' || p_order, 'earn_reversal', -v_earn.delta_points,
            'Order ' || v_o.order_code || ' refunded: points taken back')
    on conflict do nothing;
    if found then v_reversed := v_earn.delta_points; end if;
  end if;

  update public.points_claims set status = 'voided' where order_id = p_order and status = 'pending';
  v_claim_voided := found;

  return pg_catalog.jsonb_build_object('refunded_cents', v_o.total_cents, 'test_mode', true,
    'points_returned', v_returned, 'points_reversed', v_reversed, 'claim_voided', v_claim_voided);
end;
$fn$;
revoke all on function public.azal_admin_refund_effects(uuid, text) from public, anon, authenticated;

-- ---------- T-20: cancel an order before hand-over (refunds it if it was paid) ----------
create or replace function public.azal_admin_order_cancel(p_order uuid, p_reason text, p_key text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  v_o public.orders;
  v_reason text;
  v_prior jsonb;
  v_effects jsonb := '{}'::jsonb;
  v_result jsonb;
begin
  if auth.uid() is null or not public.azal_is_admin() then raise exception 'not_allowed' using errcode = '42501'; end if;
  perform public.azal_admin_check_key(p_key);
  v_reason := public.azal_admin_clean_reason(p_reason);
  select * into v_o from public.orders where id = p_order for update;
  if not found then raise exception 'order_not_found'; end if;
  v_prior := public.azal_admin_prior_outcome('order_cancelled', p_order::text, p_key);
  if v_prior is not null then return v_prior || '{"duplicate": true}'::jsonb; end if;
  if v_o.fulfilment_status = 'cancelled' then raise exception 'already_cancelled'; end if;
  if v_o.fulfilment_status = 'handed_over' then raise exception 'handed_over'; end if;

  if v_o.payment_status = 'paid' then v_effects := public.azal_admin_refund_effects(p_order, v_reason); end if;
  update public.orders set fulfilment_status = 'cancelled', cancel_reason = v_reason, updated_at = pg_catalog.now()
   where id = p_order;
  update public.points_claims set status = 'voided' where order_id = p_order and status = 'pending';
  insert into public.order_events (order_id, actor_user_id, event_type, from_status, to_status, details)
  values (p_order, auth.uid(), 'admin_cancel', v_o.fulfilment_status, 'cancelled',
          pg_catalog.jsonb_build_object('reason', v_reason) || v_effects);

  select pg_catalog.jsonb_build_object('order_id', p_order, 'order_code', v_o.order_code,
    'fulfilment_status', 'cancelled', 'payment_status', o.payment_status, 'duplicate', false) || v_effects
    into v_result from public.orders o where o.id = p_order;
  insert into public.admin_audit_log(actor_user_id, action, target_type, target_id, branch_slug, metadata)
  values (auth.uid(), 'order_cancelled', 'order', p_order::text, v_o.branch_slug,
          pg_catalog.jsonb_build_object('request_key', p_key, 'reason', v_reason, 'from_status', v_o.fulfilment_status,
            'payment_before', v_o.payment_status, 'result', v_result));
  return v_result;
end;
$fn$;
revoke all on function public.azal_admin_order_cancel(uuid, text, text) from public, anon;
grant execute on function public.azal_admin_order_cancel(uuid, text, text) to authenticated;

-- ---------- T-20: refund a paid order that is closed (handed over, or rejected by the kitchen) ----------
create or replace function public.azal_admin_order_refund(p_order uuid, p_reason text, p_key text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  v_o public.orders;
  v_reason text;
  v_prior jsonb;
  v_effects jsonb;
  v_result jsonb;
begin
  if auth.uid() is null or not public.azal_is_admin() then raise exception 'not_allowed' using errcode = '42501'; end if;
  perform public.azal_admin_check_key(p_key);
  v_reason := public.azal_admin_clean_reason(p_reason);
  select * into v_o from public.orders where id = p_order for update;
  if not found then raise exception 'order_not_found'; end if;
  v_prior := public.azal_admin_prior_outcome('order_refunded', p_order::text, p_key);
  if v_prior is not null then return v_prior || '{"duplicate": true}'::jsonb; end if;
  if v_o.payment_status = 'refunded' then raise exception 'already_refunded'; end if;
  if v_o.payment_status <> 'paid' then raise exception 'not_paid'; end if;
  -- An open order is cancelled instead (which refunds too). Handed-over orders get a goodwill refund; an order
  -- the kitchen rejected stays paid until the Admin refunds it here.
  if v_o.fulfilment_status not in ('handed_over', 'cancelled') then raise exception 'cancel_instead'; end if;

  v_effects := public.azal_admin_refund_effects(p_order, v_reason);
  insert into public.order_events (order_id, actor_user_id, event_type, from_status, to_status, details)
  values (p_order, auth.uid(), 'admin_refund', v_o.fulfilment_status, v_o.fulfilment_status,
          pg_catalog.jsonb_build_object('reason', v_reason) || v_effects);
  v_result := pg_catalog.jsonb_build_object('order_id', p_order, 'order_code', v_o.order_code,
    'fulfilment_status', v_o.fulfilment_status, 'payment_status', 'refunded', 'duplicate', false) || v_effects;
  insert into public.admin_audit_log(actor_user_id, action, target_type, target_id, branch_slug, metadata)
  values (auth.uid(), 'order_refunded', 'order', p_order::text, v_o.branch_slug,
          pg_catalog.jsonb_build_object('request_key', p_key, 'reason', v_reason, 'result', v_result));
  return v_result;
end;
$fn$;
revoke all on function public.azal_admin_order_refund(uuid, text, text) from public, anon;
grant execute on function public.azal_admin_order_refund(uuid, text, text) to authenticated;

-- ---------- T-13: adjust a member's points ----------
-- p_category is shown to the member (goodwill, correction, missed_points, other); p_note stays in the audit log.
create or replace function public.azal_admin_points_adjust(
  p_user uuid, p_delta integer, p_category text, p_note text, p_key text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  v_note text;
  v_before integer;
  v_prior public.points_ledger;
  v_id bigint;
  v_result jsonb;
begin
  if auth.uid() is null or not public.azal_is_admin() then raise exception 'not_allowed' using errcode = '42501'; end if;
  perform public.azal_admin_check_key(p_key);
  if p_delta is null or p_delta = 0 or p_delta < -100000 or p_delta > 100000 then raise exception 'invalid_delta'; end if;
  if p_category is null or p_category not in ('goodwill', 'correction', 'missed_points', 'other') then raise exception 'invalid_category'; end if;
  v_note := public.azal_admin_clean_reason(p_note);
  -- One adjustment at a time per member, so the balance check below cannot race another adjustment or a redeem.
  perform 1 from public.profiles where id = p_user for update;
  if not found then raise exception 'unknown_customer'; end if;

  select * into v_prior from public.points_ledger where event_key = 'adjust:' || p_key;
  if found then
    if v_prior.user_id <> p_user or v_prior.delta_points <> p_delta then raise exception 'request_key_reused'; end if;
    return pg_catalog.jsonb_build_object('entry_id', v_prior.id, 'user_id', p_user, 'delta', p_delta,
      'balance', public.azal_points_balance(p_user), 'duplicate', true);
  end if;

  v_before := public.azal_points_balance(p_user);
  if v_before + p_delta < 0 then raise exception 'points_insufficient'; end if;
  insert into public.points_ledger (user_id, order_id, event_key, entry_type, delta_points, reason)
  values (p_user, null, 'adjust:' || p_key, 'adjustment', p_delta, p_category)
  returning id into v_id;
  v_result := pg_catalog.jsonb_build_object('entry_id', v_id, 'user_id', p_user, 'delta', p_delta,
    'balance', v_before + p_delta, 'duplicate', false);
  insert into public.admin_audit_log(actor_user_id, action, target_type, target_id, metadata)
  values (auth.uid(), 'points_adjusted', 'customer', p_user::text,
          pg_catalog.jsonb_build_object('request_key', p_key, 'delta', p_delta, 'category', p_category, 'note', v_note,
            'balance_before', v_before, 'balance_after', v_before + p_delta));
  return v_result;
end;
$fn$;
revoke all on function public.azal_admin_points_adjust(uuid, integer, text, text, text) from public, anon;
grant execute on function public.azal_admin_points_adjust(uuid, integer, text, text, text) to authenticated;
