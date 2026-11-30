-- 0022_test_payments_guard.sql — the test-payment stub can never mark a real order paid (Claude, 2026-11-29).
--
-- Before this file, ONE row decided whether pay_order_test() could mark an order paid with a fake token:
-- app_settings.payments_mode = 'test'. If that row were left at 'test' after go-live (a forgotten step, a
-- restored backup, a copied project), any guest could "pay" a real order with 'tok_test_ok' and the kitchen
-- would cook it. This file makes test payments need FOUR things to be true at once, three of which are
-- independent of that row:
--
--   1. payments_mode = 'test'                                    (as before)
--   2. the one-way production latch is NOT set                   (public.azal_payments_lock)
--   3. the database is not tagged production                     (GUC azal.environment <> 'production')
--   4. no real payment provider has ever written a payment event (payment_events.provider <> 'azal-test')
--
-- The latch is one-way: it can be set, never cleared, except by deliberately dropping its trigger (DDL by the
-- database owner). It sets ITSELF, with no one having to remember, the moment
--   * a real provider writes its first payment event, or
--   * payments_mode is set to anything other than 'off' or 'test' (for example 'live'), or
--   * this migration runs on a database that already shows either of those, or carries azal.environment=production.
--
-- Belt and braces: a trigger on payment_events refuses every 'azal-test' row while test payments are not allowed,
-- so the guard holds even for a code path that forgets to call the check (today: the test refund inside
-- staff_update_order). pay_order_test() itself checks first, so the guest sees the existing
-- 'payments_not_in_test_mode' message ("Payments are off right now. Nothing was charged.") with no client change.
--
-- Staging keeps working exactly as today: payments_mode='test', no real provider, no tag -> test payments allowed.
-- Go-live: `alter database postgres set azal.environment = 'production';` (docs/apply-0022.md). Even without
-- that step, the first real payment event latches the database.
--
-- Idempotent: safe to apply twice. Requires 0004 + 0006 (pay_order_test with points).

begin;

-- ---------- preflight ----------
do $azal_0022_preflight$
begin
  if to_regclass('public.app_settings') is null or to_regclass('public.payment_events') is null
     or to_regprocedure('public.pay_order_test(uuid,text,text)') is null then
    raise exception '0022 requires 0004 + 0006 (app_settings, payment_events, pay_order_test)';
  end if;
  if not exists (select 1 from pg_catalog.pg_attribute
                 where attrelid = 'public.orders'::regclass and attname = 'redeemed_points' and not attisdropped) then
    raise exception '0022 must be applied after 0006: orders.redeemed_points is missing';
  end if;
end;
$azal_0022_preflight$;

-- ---------- the one-way latch ----------
create table if not exists public.azal_payments_lock (
  id boolean primary key default true check (id),
  locked boolean not null default false,
  locked_at timestamptz,
  reason text,
  constraint azal_payments_lock_shape check ((locked and locked_at is not null and reason is not null)
                                             or (not locked and locked_at is null and reason is null))
);
alter table public.azal_payments_lock enable row level security;
revoke all on table public.azal_payments_lock from public, anon, authenticated;
insert into public.azal_payments_lock (id) values (true) on conflict (id) do nothing;

create or replace function public.azal_payments_lock_one_way()
returns trigger
language plpgsql
set search_path = ''
as $azal_lock_one_way$
begin
  if tg_op in ('DELETE', 'TRUNCATE') then
    raise exception 'payments_lock_is_permanent' using hint = 'The production latch cannot be removed.';
  end if;
  if old.locked then
    -- Once latched, nothing about the row may change: not the flag, not when or why it was set.
    if new is distinct from old then
      raise exception 'payments_lock_is_permanent' using hint = 'The production latch cannot be cleared.';
    end if;
  end if;
  return new;
end;
$azal_lock_one_way$;

drop trigger if exists azal_payments_lock_one_way on public.azal_payments_lock;
create trigger azal_payments_lock_one_way before update or delete on public.azal_payments_lock
  for each row execute function public.azal_payments_lock_one_way();
drop trigger if exists azal_payments_lock_no_truncate on public.azal_payments_lock;
create trigger azal_payments_lock_no_truncate before truncate on public.azal_payments_lock
  for each statement execute function public.azal_payments_lock_one_way();

-- Set the latch (no-op when already set). Internal: never callable by a client.
create or replace function public.azal_latch_production(p_reason text)
returns void
language plpgsql
security definer
set search_path = ''
as $azal_latch$
begin
  update public.azal_payments_lock
     set locked = true, locked_at = pg_catalog.now(), reason = pg_catalog.left(coalesce(p_reason, 'unspecified'), 200)
   where id and not locked;
end;
$azal_latch$;

-- The "has a real provider ever written here" question stays an index probe however many test rows exist.
create index if not exists payment_events_real_provider_idx on public.payment_events (id) where provider <> 'azal-test';

-- ---------- the single answer every test-payment path asks ----------
create or replace function public.azal_test_payments_allowed()
returns boolean
language sql
stable
security definer
set search_path = ''
as $azal_allowed$
  select coalesce((select value from public.app_settings where key = 'payments_mode'), 'off') = 'test'
     and not coalesce((select locked from public.azal_payments_lock where id), true)   -- a missing row counts as locked
     and coalesce(pg_catalog.current_setting('azal.environment', true), '') <> 'production'
     and not exists (select 1 from public.payment_events where provider <> 'azal-test');
$azal_allowed$;

-- ---------- automatic latching ----------
create or replace function public.azal_latch_on_real_provider()
returns trigger
language plpgsql
security definer
set search_path = ''
as $azal_latch_provider$
begin
  if new.provider <> 'azal-test' then
    perform public.azal_latch_production('real_provider_event:' || new.provider);
  end if;
  return new;
end;
$azal_latch_provider$;

drop trigger if exists azal_latch_on_real_provider on public.payment_events;
create trigger azal_latch_on_real_provider after insert on public.payment_events
  for each row execute function public.azal_latch_on_real_provider();

create or replace function public.azal_latch_on_live_mode()
returns trigger
language plpgsql
security definer
set search_path = ''
as $azal_latch_mode$
begin
  if new.key = 'payments_mode' and new.value not in ('off', 'test') then
    perform public.azal_latch_production('payments_mode:' || new.value);
  end if;
  return new;
end;
$azal_latch_mode$;

drop trigger if exists azal_latch_on_live_mode on public.app_settings;
create trigger azal_latch_on_live_mode after insert or update on public.app_settings
  for each row execute function public.azal_latch_on_live_mode();

-- ---------- belt and braces: no test payment row while test payments are not allowed ----------
create or replace function public.azal_refuse_test_payment_event()
returns trigger
language plpgsql
security definer
set search_path = ''
as $azal_refuse_test$
begin
  if new.provider = 'azal-test' and not public.azal_test_payments_allowed() then
    raise exception 'payments_not_in_test_mode';
  end if;
  return new;
end;
$azal_refuse_test$;

drop trigger if exists azal_refuse_test_payment_event on public.payment_events;
create trigger azal_refuse_test_payment_event before insert on public.payment_events
  for each row execute function public.azal_refuse_test_payment_event();

-- ---------- latch now if this database already looks like production ----------
do $azal_0022_latch_now$
declare v_mode text := coalesce((select value from public.app_settings where key = 'payments_mode'), 'off');
begin
  if exists (select 1 from public.payment_events where provider <> 'azal-test') then
    perform public.azal_latch_production('real_provider_event:at_0022');
  elsif v_mode not in ('off', 'test') then
    perform public.azal_latch_production('payments_mode:' || v_mode);
  elsif coalesce(pg_catalog.current_setting('azal.environment', true), '') = 'production' then
    perform public.azal_latch_production('azal.environment:production');
  end if;
end;
$azal_0022_latch_now$;

-- ---------- pay_order_test: 0006 body, with the one guard swapped for the four-part check ----------
create or replace function public.pay_order_test(p_order uuid, p_token text, p_guest_email text default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $azal_pay_order_test$
declare
  v_uid uuid := auth.uid();
  v_o public.orders;
  v_outcome text;
begin
  if not public.azal_test_payments_allowed() then
    raise exception 'payments_not_in_test_mode';
  end if;
  if v_uid is not null then
    select * into v_o from public.orders where id = p_order and user_id = v_uid for update;
  else
    select * into v_o from public.orders where id = p_order and user_id is null
      and guest_email = pg_catalog.lower(pg_catalog.btrim(coalesce(p_guest_email, ''))) for update;
  end if;
  if not found then raise exception 'order_not_found'; end if;
  if v_o.payment_status = 'paid' then raise exception 'already_paid'; end if;
  if v_o.fulfilment_status = 'cancelled' or v_o.payment_status <> 'unpaid' then raise exception 'order_closed'; end if;
  if v_o.placed_at < pg_catalog.now() - interval '15 minutes' then raise exception 'payment_window_expired'; end if;
  v_outcome := case p_token when 'tok_test_ok' then 'paid' when 'tok_test_declined' then 'declined'
                            when 'tok_test_insufficient' then 'declined' end;
  if v_outcome is null then raise exception 'invalid_test_token'; end if;
  if v_outcome = 'paid' and v_o.redeemed_points > 0 then
    perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext('points|' || v_o.user_id::text));
    if public.azal_points_balance(v_o.user_id) < v_o.redeemed_points then raise exception 'points_insufficient'; end if;
  end if;

  insert into public.payment_events (order_id, provider, provider_event_id, event_type, amount_cents)
  values (p_order, 'azal-test', 'test_' || pg_catalog.gen_random_uuid(), case when v_outcome = 'paid' then 'payment_succeeded' else 'payment_failed' end,
          case when v_outcome = 'paid' then v_o.total_cents else 0 end);
  if v_outcome = 'paid' then
    update public.orders set payment_status = 'paid', updated_at = pg_catalog.now() where id = p_order;
    insert into public.order_events (order_id, actor_user_id, event_type, from_status, to_status, details)
    values (p_order, v_uid, 'paid', 'unpaid', 'paid', pg_catalog.jsonb_build_object('provider', 'azal-test'));
    if v_o.redeemed_points > 0 then
      insert into public.points_ledger (user_id, order_id, event_key, entry_type, delta_points, reason)
      values (v_o.user_id, v_o.id, 'redeem:' || v_o.id, 'redeem', -v_o.redeemed_points, 'Order ' || v_o.id || ' paid with points');
    end if;
  end if;
  return pg_catalog.jsonb_build_object('order_id', p_order, 'outcome', v_outcome,
    'reason', case p_token when 'tok_test_insufficient' then 'insufficient_funds' when 'tok_test_declined' then 'card_declined' end,
    'total_cents', v_o.total_cents);
end;
$azal_pay_order_test$;

-- ---------- grants ----------
revoke all on function public.azal_payments_lock_one_way() from public, anon, authenticated;
revoke all on function public.azal_latch_production(text) from public, anon, authenticated;
revoke all on function public.azal_test_payments_allowed() from public, anon, authenticated;
revoke all on function public.azal_latch_on_real_provider() from public, anon, authenticated;
revoke all on function public.azal_latch_on_live_mode() from public, anon, authenticated;
revoke all on function public.azal_refuse_test_payment_event() from public, anon, authenticated;
revoke all on function public.pay_order_test(uuid, text, text) from public;
grant execute on function public.pay_order_test(uuid, text, text) to anon, authenticated;

commit;
