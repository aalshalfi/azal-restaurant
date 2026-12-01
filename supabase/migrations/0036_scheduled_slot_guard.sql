-- AZAL 0036: a scheduled order keeps to its pickup time in the kitchen (Claude, 2026-12-01).
-- Apply after 0030 (needs 0027 ready_by, 0028 asap, 0029 removal, 0030 auto-Ready). Independent of 0033-0035.
-- Idempotent. Production needs the owner's word.
--
-- Defect (Muse, LIVE-CHAT 2026-11-30 21:07 Toronto, order 810040 on production): an order placed at 8:45 PM for
-- tomorrow 11:30 AM was accepted at 9:00 PM, got ready_by = 9:20 PM (accept moment + 20 min, scheduled_for
-- ignored), and was marked Ready and handed over the same evening. Nothing on the server stopped it, and 0030's
-- auto-Ready would have flipped it to Ready at 9:20 PM by itself. Order 292898 (#7) shows the same accept
-- behaviour against a 4:00 PM slot.
--
-- Two layers, both in the database so no screen, stale tab or later function can step around them:
--   1. Ready-by anchors to the slot. For a scheduled order (the customer chose a time; orders.asap = false) the
--      promised ready time is never earlier than scheduled_for. azal_kitchen_set_ready_by computes it that way and
--      records it honestly; a trigger clamps every other writer too (0029's "customer continued" path sets
--      ready_by = now + prep). Auto-Ready (0030) keys on ready_by, so it now fires at the slot, not tonight.
--      ASAP orders are unchanged: now + the minutes the kitchen chose.
--   2. Cooking, Ready and Hand over are refused before the slot's window opens. The window opens a set number of
--      minutes before scheduled_for (app_settings.scheduled_window_minutes, 30 by default) so food finished a
--      little early can still be marked and handed to a guest who arrives early. Before it, any move of a
--      scheduled order to 'preparing', 'ready' or 'handed_over' raises 'before_slot'. Accept and Reject stay as
--      they are: confirming a tomorrow order tonight is useful to the guest. Cancel is untouched.
--
-- Active scheduled orders already carrying an early ready_by (accepted before this migration) are moved to their
-- slot, each with a 'ready_by_slot' order event. No row is deleted; no column is added or dropped.

begin;

insert into public.app_settings (key, value) values ('scheduled_window_minutes', '30') on conflict (key) do nothing;

-- A scheduled order: the customer chose a time. 0028's asap flag decides; an order from before that flag counts
-- as scheduled when its time is more than 26 minutes after it was placed (the kitchen screen's own rule).
create or replace function public.azal_order_is_scheduled(p_asap boolean, p_scheduled_for timestamptz, p_placed_at timestamptz)
returns boolean
language sql
immutable
set search_path = ''
as $fn$
  select p_scheduled_for is not null and p_asap is distinct from true
     and (p_asap = false or (p_placed_at is not null and p_scheduled_for - p_placed_at > interval '26 minutes'));
$fn$;
revoke all on function public.azal_order_is_scheduled(boolean, timestamptz, timestamptz) from public, anon, authenticated;

-- When the kitchen may start moving a scheduled order on (null = no limit: ASAP orders).
create or replace function public.azal_order_window_opens(p_asap boolean, p_scheduled_for timestamptz, p_placed_at timestamptz)
returns timestamptz
language sql
stable
security definer
set search_path = ''
as $fn$
  select case when public.azal_order_is_scheduled(p_asap, p_scheduled_for, p_placed_at)
    then p_scheduled_for - pg_catalog.make_interval(mins => coalesce(
           (select case when value ~ '^[0-9]{1,4}$' then value::integer end from public.app_settings where key = 'scheduled_window_minutes'), 30))
  end;
$fn$;
revoke all on function public.azal_order_window_opens(boolean, timestamptz, timestamptz) from public, anon, authenticated;

-- Layer 2: no cooking, Ready or Hand over before the window. Fires for every writer of fulfilment_status.
create or replace function public.azal_orders_refuse_before_slot()
returns trigger
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  v_opens timestamptz;
begin
  if new.fulfilment_status is distinct from old.fulfilment_status
     and new.fulfilment_status in ('preparing', 'ready', 'handed_over') then
    v_opens := public.azal_order_window_opens(new.asap, new.scheduled_for, new.placed_at);
    if v_opens is not null and pg_catalog.now() < v_opens then
      raise exception 'before_slot' using detail = 'opens_at=' || v_opens::text;
    end if;
  end if;
  return new;
end;
$fn$;
revoke all on function public.azal_orders_refuse_before_slot() from public, anon, authenticated;
drop trigger if exists orders_refuse_before_slot on public.orders;
create trigger orders_refuse_before_slot before update of fulfilment_status on public.orders
  for each row execute function public.azal_orders_refuse_before_slot();

-- Layer 1 (every writer): a scheduled order's ready_by is never earlier than its slot.
create or replace function public.azal_orders_ready_by_not_before_slot()
returns trigger
language plpgsql
security definer
set search_path = ''
as $fn$
begin
  if new.ready_by is not null and new.ready_by < new.scheduled_for
     and public.azal_order_is_scheduled(new.asap, new.scheduled_for, new.placed_at) then
    new.ready_by := new.scheduled_for;
  end if;
  return new;
end;
$fn$;
revoke all on function public.azal_orders_ready_by_not_before_slot() from public, anon, authenticated;
drop trigger if exists orders_ready_by_not_before_slot on public.orders;
create trigger orders_ready_by_not_before_slot before update of ready_by on public.orders
  for each row execute function public.azal_orders_ready_by_not_before_slot();

-- Layer 1 (the kitchen's own call): same checks as 0027; the ready time of a scheduled order is its slot, or
-- now + minutes if the kitchen accepts it so late that the slot cannot be met. The event records the real time.
create or replace function public.azal_kitchen_set_ready_by(p_order uuid, p_minutes integer)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  v_o public.orders;
  v_until timestamptz;
  v_slot boolean;
begin
  select * into v_o from public.orders where id = p_order for update;
  if not found then raise exception 'order_not_found'; end if;
  if not public.azal_service_can_access(v_o.branch_slug) then raise exception 'not_allowed'; end if;
  if v_o.fulfilment_status not in ('accepted', 'preparing') then raise exception 'not_in_preparation'; end if;
  if p_minutes is null or p_minutes < 1 or p_minutes > 240 then raise exception 'invalid_minutes'; end if;

  v_until := pg_catalog.now() + pg_catalog.make_interval(mins => p_minutes);
  v_slot := public.azal_order_is_scheduled(v_o.asap, v_o.scheduled_for, v_o.placed_at) and v_o.scheduled_for > v_until;
  if v_slot then v_until := v_o.scheduled_for; end if;
  update public.orders set ready_by = v_until, updated_at = pg_catalog.now() where id = p_order;
  insert into public.order_events (order_id, actor_user_id, event_type, from_status, to_status, details)
  values (p_order, auth.uid(), 'ready_by_set', v_o.fulfilment_status, v_o.fulfilment_status,
          pg_catalog.jsonb_build_object('minutes', p_minutes, 'ready_by', v_until, 'before', v_o.ready_by, 'slot', v_slot));
  return pg_catalog.jsonb_build_object('order_id', p_order, 'ready_by', v_until, 'slot', v_slot);
end;
$fn$;
revoke all on function public.azal_kitchen_set_ready_by(uuid, integer) from public, anon;
grant execute on function public.azal_kitchen_set_ready_by(uuid, integer) to authenticated;

-- Auto-Ready (0030) with one more condition: a scheduled order's window must be open. With ready_by anchored
-- this already holds; the condition keeps one stray row from making every kitchen refresh fail on 'before_slot'.
create or replace function public.azal_settle_auto_ready(p_branch_slug text default null, p_order uuid default null)
returns integer
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  r record;
  n integer := 0;
begin
  for r in
    select id, fulfilment_status, ready_by from public.orders
     where (p_branch_slug is null or branch_slug = p_branch_slug)
       and (p_order is null or id = p_order)
       and fulfilment_status in ('accepted', 'preparing')
       and payment_status = 'paid'
       and ready_by is not null and ready_by <= pg_catalog.now()
       and removal_state is distinct from 'pending'
       and coalesce(public.azal_order_window_opens(asap, scheduled_for, placed_at) <= pg_catalog.now(), true)
     for update skip locked
  loop
    update public.orders set fulfilment_status = 'ready', updated_at = pg_catalog.now() where id = r.id;
    insert into public.order_events (order_id, actor_user_id, event_type, from_status, to_status, details)
    values (r.id, null, 'auto_ready', r.fulfilment_status, 'ready', pg_catalog.jsonb_build_object('ready_by', r.ready_by));
    n := n + 1;
  end loop;
  return n;
end;
$fn$;
revoke all on function public.azal_settle_auto_ready(text, uuid) from public, anon, authenticated;

-- Repair: active scheduled orders accepted before this migration with a ready time before their slot.
with moved as (
  select id, fulfilment_status, ready_by as before, scheduled_for from public.orders
   where fulfilment_status in ('accepted', 'preparing') and ready_by is not null and ready_by < scheduled_for
     and public.azal_order_is_scheduled(asap, scheduled_for, placed_at)
   for update
), upd as (
  update public.orders o set ready_by = m.scheduled_for, updated_at = pg_catalog.now()
    from moved m where o.id = m.id returning o.id
)
insert into public.order_events (order_id, actor_user_id, event_type, from_status, to_status, details)
select m.id, null, 'ready_by_slot', m.fulfilment_status, m.fulfilment_status,
       pg_catalog.jsonb_build_object('ready_by', m.scheduled_for, 'before', m.before, 'migration', '0036')
  from moved m join upd u on u.id = m.id;

commit;
