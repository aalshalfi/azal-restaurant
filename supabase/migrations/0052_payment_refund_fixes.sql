-- AZAL 0052: three money fixes from the 2026-12-11 full review (Claude, owner's word 2026-12-11).
-- Apply after 0034 (Stripe refunds) and 0048 (kitchen wrappers). Idempotent. Staging first; production only on
-- the owner's word.
--
-- 1. Points spent twice through Stripe. azal_stripe_mark_paid took the points off without the lock and the
--    balance check that pay_order_test has, so two card payments could each spend the same points and leave a
--    negative balance. Now it takes the same 'points|user' lock and checks the balance again. When the points
--    are no longer there, the order is NOT marked paid and the card payment is refunded in full.
-- 2. A kitchen reject kept the customer's money. The reject (staff_update_order with a reason) cancelled a paid
--    order but never asked for a refund, so the money stayed taken and the cancellation email waited forever.
--    It now settles the refund exactly as Management's cancel does (azal_admin_refund_effects): test money is
--    refunded at once, a Stripe payment gets a full refund request.
-- 3. A second payment, or a payment that arrives after the order was cancelled, was only written down. Every
--    such payment now becomes its own refund request (kind 'extra'), keyed by its own payment_intent, for its
--    own amount. It is kept apart from the order's full/partial refunds: it never counts as money the order was
--    paid, and its refund never marks the order refunded.

begin;

do $pre$
begin
  if to_regclass('public.refund_requests') is null
     or to_regprocedure('public.azal_admin_refund_effects(uuid, text)') is null
     or to_regprocedure('public.staff_update_order__core(uuid, text, text)') is null then
    raise exception '0052 needs 0034 and 0048 first';
  end if;
end $pre$;

-- ---------- refund_requests: a third kind, one per extra payment ----------
alter table public.refund_requests drop constraint if exists refund_requests_kind_check;
alter table public.refund_requests add constraint refund_requests_kind_check check (kind in ('full', 'partial', 'extra'));
-- full/partial stay once per order; an extra refund is once per payment_intent.
alter table public.refund_requests drop constraint if exists refund_requests_once;
drop index if exists public.refund_requests_once;
create unique index refund_requests_once on public.refund_requests (order_id, kind) where kind in ('full', 'partial');
create unique index if not exists refund_requests_extra_once on public.refund_requests (payment_intent) where kind = 'extra';

-- 0034's trigger, unchanged except: only the order's own refunds (full/partial) count against what was paid,
-- and the conflict target names the partial unique index.
create or replace function public.azal_refund_request_from_event()
returns trigger
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  v_pay record;
  v_kind text;
  v_amount integer;
  v_paid integer;
  v_back integer;
begin
  if new.event_type <> 'refund_due' then return new; end if;
  select * into v_pay from public.azal_order_payment(new.order_id);
  if v_pay.provider is distinct from 'stripe_test' or v_pay.payment_intent is null then return new; end if;
  v_kind := case when coalesce((new.details->>'partial')::boolean, false) then 'partial' else 'full' end;
  select coalesce(sum(amount_cents), 0) into v_paid from public.payment_events
   where order_id = new.order_id and event_type = 'payment_succeeded';
  select coalesce(sum(amount_cents), 0) into v_back from public.refund_requests
   where order_id = new.order_id and kind in ('full', 'partial');
  v_amount := case when v_kind = 'partial' then coalesce((new.details->>'amount_cents')::integer, 0)
                   else v_paid - v_back end;                     -- what is left after any partial refund
  v_amount := least(v_amount, v_paid - v_back);                  -- never more than was paid
  if v_amount <= 0 then return new; end if;
  insert into public.refund_requests (order_id, kind, amount_cents, provider, payment_intent, reason)
  values (new.order_id, v_kind, v_amount, 'stripe_test', v_pay.payment_intent, pg_catalog.left(new.details->>'reason', 500))
  on conflict (order_id, kind) where kind in ('full', 'partial') do nothing;
  return new;
end;
$fn$;
revoke all on function public.azal_refund_request_from_event() from public, anon, authenticated;

-- ---------- fixes 1 and 3: the webhook's database door ----------
create or replace function public.azal_stripe_mark_paid(p_order uuid, p_session text, p_event_id text, p_amount integer,
  p_currency text, p_payment_intent text default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  v_o public.orders;
  v_s public.payment_sessions;
  v_outcome text;
  v_reason text;
begin
  if not public.azal_stripe_test_allowed() then
    raise exception 'payments_not_in_stripe_test_mode';
  end if;
  if p_event_id is null or p_event_id !~ '^evt_[A-Za-z0-9_]{1,200}$' then raise exception 'invalid_event'; end if;
  select * into v_s from public.payment_sessions where session_id = p_session;
  if not found or v_s.order_id is distinct from p_order then raise exception 'unknown_session'; end if;
  select * into v_o from public.orders where id = p_order for update;
  if not found then raise exception 'order_not_found'; end if;
  if p_amount is distinct from v_o.total_cents or p_amount is distinct from v_s.amount_cents then raise exception 'amount_mismatch'; end if;
  if pg_catalog.lower(coalesce(p_currency, '')) <> pg_catalog.lower(v_o.currency) then raise exception 'currency_mismatch'; end if;

  if exists (select 1 from public.payment_events where provider = 'stripe_test' and provider_event_id = p_event_id) then
    return pg_catalog.jsonb_build_object('order_id', p_order, 'outcome', 'duplicate');
  end if;
  -- Another event for the very payment that already paid this order (same session or same payment_intent) is a
  -- repeat, not a second payment: it must never be refunded.
  if v_o.payment_status = 'paid' and exists (
       select 1 from public.order_events e
        where e.order_id = p_order and e.event_type = 'paid'
          and (e.details->>'session' = p_session or (p_payment_intent is not null and e.details->>'payment_intent' = p_payment_intent))) then
    return pg_catalog.jsonb_build_object('order_id', p_order, 'outcome', 'duplicate');
  end if;

  v_outcome := case when v_o.payment_status = 'paid' then 'already_paid'
                    when v_o.fulfilment_status = 'cancelled' or v_o.payment_status <> 'unpaid' then 'needs_refund'
                    else 'paid' end;
  v_reason := v_outcome;

  -- Fix 1: the same lock and balance check as pay_order_test, before the points are taken.
  if v_outcome = 'paid' and v_o.redeemed_points > 0 then
    perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext('points|' || v_o.user_id::text));
    if v_o.user_id is null or public.azal_points_balance(v_o.user_id) < v_o.redeemed_points then
      v_outcome := 'needs_refund'; v_reason := 'points_insufficient';
    end if;
  end if;

  insert into public.payment_events (order_id, provider, provider_event_id, event_type, amount_cents)
  values (p_order, 'stripe_test', p_event_id,
          case v_outcome when 'paid' then 'payment_succeeded' else 'payment_succeeded_needs_refund' end, p_amount);

  if v_outcome = 'paid' then
    update public.orders set payment_status = 'paid', updated_at = pg_catalog.now() where id = p_order;
    insert into public.order_events (order_id, event_type, from_status, to_status, details)
    values (p_order, 'paid', 'unpaid', 'paid', pg_catalog.jsonb_build_object('provider', 'stripe_test', 'session', p_session,
      'payment_intent', p_payment_intent, 'late', v_o.placed_at < pg_catalog.now() - interval '15 minutes'));
    if v_o.redeemed_points > 0 then
      insert into public.points_ledger (user_id, order_id, event_key, entry_type, delta_points, reason)
      values (v_o.user_id, v_o.id, 'redeem:' || v_o.id, 'redeem', -v_o.redeemed_points, 'Order ' || v_o.id || ' paid with points')
      on conflict (event_key) do nothing;
    end if;
  else
    insert into public.order_events (order_id, event_type, details)
    values (p_order, 'payment_needs_refund', pg_catalog.jsonb_build_object('provider', 'stripe_test', 'session', p_session,
      'payment_intent', p_payment_intent, 'amount_cents', p_amount, 'reason', v_reason,
      'refund_queued', p_payment_intent is not null and p_payment_intent ~ '^pi_[A-Za-z0-9_]+$'));
    -- Fix 3: this payment goes back by itself, against its own payment_intent. Without a payment_intent it
    -- cannot be refunded automatically and stays on the event above for Management.
    if p_payment_intent is not null and p_payment_intent ~ '^pi_[A-Za-z0-9_]+$' then
      insert into public.refund_requests (order_id, kind, amount_cents, provider, payment_intent, reason)
      values (p_order, 'extra', p_amount, 'stripe_test', p_payment_intent, v_reason)
      on conflict (payment_intent) where kind = 'extra' do nothing;
    end if;
  end if;
  return pg_catalog.jsonb_build_object('order_id', p_order, 'outcome', v_outcome, 'reason', v_reason);
end;
$fn$;
revoke all on function public.azal_stripe_mark_paid(uuid, text, text, integer, text, text) from public, anon, authenticated;
grant execute on function public.azal_stripe_mark_paid(uuid, text, text, integer, text, text) to service_role;

-- ---------- fix 3: recording Stripe's answer for an extra refund ----------
-- 0034's function, unchanged for full/partial. An 'extra' refund is written as 'extra_payment_refunded': it
-- never counts as a refund of the order's own payment and never changes the order's payment status.
create or replace function public.azal_refund_result(p_id uuid, p_status text, p_refund_id text default null, p_amount integer default null, p_error text default null)
returns text
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  v public.refund_requests;
  v_o public.orders;
  v_back integer;
  v_paid integer;
  v_event text;
begin
  select * into v from public.refund_requests where id = p_id for update;
  if not found then return 'not_found'; end if;
  if v.status = 'succeeded' then return 'already_succeeded'; end if;
  if v.status not in ('sending', 'pending') then return 'not_held'; end if;

  if p_status = 'pending' then
    update public.refund_requests set status = 'pending', stripe_refund_id = coalesce(p_refund_id, stripe_refund_id),
           available_at = pg_catalog.now() + interval '1 minute', last_error = null where id = p_id;
    return 'pending';
  elsif p_status <> 'succeeded' then
    update public.refund_requests set status = 'failed', last_error = pg_catalog.left(coalesce(p_error, p_status, 'unknown'), 500),
           stripe_refund_id = coalesce(p_refund_id, stripe_refund_id),
           available_at = pg_catalog.now() + pg_catalog.make_interval(mins => (2 ^ least(v.attempts, 5))::integer)
     where id = p_id;
    return 'failed';
  end if;

  if p_refund_id is null or p_refund_id !~ '^re_[A-Za-z0-9_]+$' then raise exception 'invalid_refund_id'; end if;
  if p_amount is distinct from v.amount_cents then raise exception 'amount_mismatch'; end if;
  v_event := case v.kind when 'full' then 'refund_succeeded' when 'partial' then 'partial_refund_succeeded'
                         else 'extra_payment_refunded' end;
  update public.refund_requests set status = 'succeeded', stripe_refund_id = p_refund_id, succeeded_at = pg_catalog.now(),
         last_error = null where id = p_id;
  insert into public.payment_events (order_id, provider, provider_event_id, event_type, amount_cents)
  values (v.order_id, 'stripe_test', p_refund_id, v_event, v.amount_cents)
  on conflict (provider, provider_event_id) do nothing;

  -- A full refund closes the payment (and releases the held cancellation email, 0033).
  select * into v_o from public.orders where id = v.order_id for update;
  select coalesce(sum(amount_cents), 0) into v_paid from public.payment_events where order_id = v.order_id and event_type = 'payment_succeeded';
  select coalesce(sum(amount_cents), 0) into v_back from public.payment_events
   where order_id = v.order_id and event_type in ('refund_succeeded', 'partial_refund_succeeded');
  if v.kind = 'full' and v_o.payment_status = 'paid' and v_back >= v_paid then
    update public.orders set payment_status = 'refunded', updated_at = pg_catalog.now() where id = v.order_id;
  end if;
  insert into public.order_events (order_id, event_type, from_status, to_status, details)
  values (v.order_id, v_event, v_o.fulfilment_status, v_o.fulfilment_status,
          pg_catalog.jsonb_build_object('amount', v.amount_cents, 'amount_cents', v.amount_cents, 'provider', 'stripe_test',
            'refund', p_refund_id, 'payment_intent', v.payment_intent));
  return 'succeeded';
end;
$fn$;
revoke all on function public.azal_refund_result(uuid, text, text, integer, text) from public, anon, authenticated;
grant execute on function public.azal_refund_result(uuid, text, text, integer, text) to service_role;

-- ---------- fix 2: the kitchen's reject refunds the customer ----------
-- 0028's reject (behind 0048's guard), unchanged except that a paid order's money and points are settled by
-- azal_admin_refund_effects, before the status changes, as Management's cancel does. If the payment cannot be
-- refunded automatically (a Stripe payment with no recorded payment_intent), the reject still goes through and
-- a 'payment_needs_refund' event is left for Management.
create or replace function public.staff_update_order__core(p_order uuid, p_action text, p_reason text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  v_o public.orders;
  v_reason text;
  v_effects jsonb := '{}'::jsonb;
begin
  if p_action is distinct from 'reject' then raise exception 'bad_transition'; end if;
  select * into v_o from public.orders where id = p_order for update;
  if not found then raise exception 'order_not_found'; end if;
  if not public.azal_staff_can_access(v_o.branch_slug) then raise exception 'not_staff'; end if;
  if v_o.fulfilment_status in ('handed_over', 'cancelled') then raise exception 'order_closed'; end if;
  if v_o.fulfilment_status <> 'placed' then raise exception 'already_accepted'; end if;
  if v_o.payment_status <> 'paid' then raise exception 'unpaid_order'; end if;
  v_reason := pg_catalog.btrim(p_reason, U&'\0009\000A\000B\000C\000D\0020\0085\00A0\1680\2000\2001\2002\2003\2004\2005\2006\2007\2008\2009\200A\2028\2029\202F\205F\3000\FEFF');
  if v_reason is null or v_reason = '' then raise exception 'reason_required'; end if;
  if pg_catalog.char_length(v_reason) > 500 then raise exception 'reason_too_long'; end if;

  begin
    v_effects := public.azal_admin_refund_effects(p_order, v_reason);
  exception when raise_exception then
    if sqlerrm <> 'refund_requires_provider' then raise; end if;
    v_effects := pg_catalog.jsonb_build_object('refund_manual', true);
    insert into public.order_events (order_id, actor_user_id, event_type, details)
    values (p_order, auth.uid(), 'payment_needs_refund',
            pg_catalog.jsonb_build_object('reason', 'kitchen_reject', 'amount_cents', v_o.total_cents));
  end;

  update public.orders set fulfilment_status = 'cancelled', rejection_reason = v_reason,
    updated_at = pg_catalog.now() where id = p_order;
  insert into public.order_events (order_id, actor_user_id, event_type, from_status, to_status, details)
  values (p_order, auth.uid(), 'reject', v_o.fulfilment_status, 'cancelled',
    pg_catalog.jsonb_build_object('reason', v_reason) || v_effects);
  if v_o.redeemed_points > 0 then   -- already returned by the refund effects; kept for the manual case
    insert into public.points_ledger (user_id, order_id, event_key, entry_type, delta_points, reason)
    values (v_o.user_id, v_o.id, 'redeem_refund:' || v_o.id, 'redeem_refund', v_o.redeemed_points, 'Order ' || v_o.id || ' rejected: points returned')
    on conflict do nothing;
  end if;
  return pg_catalog.jsonb_build_object('order_id', p_order, 'fulfilment_status', 'cancelled',
    'payment_status', (select o.payment_status from public.orders o where o.id = p_order)) || v_effects;
end;
$fn$;
revoke all on function public.staff_update_order__core(uuid, text, text) from public, anon, authenticated;

commit;
