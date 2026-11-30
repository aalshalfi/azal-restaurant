-- AZAL 0027: the kitchen can pause new orders, and promises a ready time when it accepts one (Claude, 2026-11-30).
-- Apply after 0024 (needs 0015 for managers and the audit log). Idempotent. Production needs the owner's word.
--
-- Owner, 2026-11-30: the orders system comes first, and the kitchen must never be handed orders it cannot make.
-- Two things the sections reference (pages 3, 5 and 11) draws and the database could not yet hold:
--
--   1. Pause orders. branches.orders_paused_until: while it is in the future the branch takes no new order.
--      The storefront reads it and greys the menu before the guest adds anything; a trigger on public.orders
--      refuses an order regardless (orders_paused), so a stale page cannot slip one through. "Until closing"
--      is just a pause until the end of today. Already placed orders are untouched and still go through.
--   2. Ready by. orders.ready_by: the time the kitchen promised when it accepted the order. The kitchen screen
--      colours each order against it, and the guest's tracking page shows it.
--
-- Who may pause: the branch's staff (the kitchen), its manager, or the Admin. Every pause and resume is
-- written to admin_audit_log. No row is deleted; no existing column changes.

begin;

alter table public.branches
  add column if not exists orders_paused_until timestamptz,
  add column if not exists orders_paused_reason text;
comment on column public.branches.orders_paused_until is
  'While in the future the branch takes no new orders (trigger orders_refuse_paused_branch). Null = taking orders.';

alter table public.orders
  add column if not exists ready_by timestamptz;
comment on column public.orders.ready_by is
  'The ready time the kitchen promised when it accepted the order. Shown to the guest; null until accepted.';

-- The guard: no new order while the branch is paused.
create or replace function public.azal_refuse_paused_branch()
returns trigger
language plpgsql
security definer
set search_path = ''
as $fn$
begin
  if exists (select 1 from public.branches b
              where b.slug = new.branch_slug and b.orders_paused_until is not null
                and b.orders_paused_until > pg_catalog.now()) then
    raise exception 'orders_paused' using errcode = 'P0001';
  end if;
  return new;
end;
$fn$;
revoke all on function public.azal_refuse_paused_branch() from public, anon, authenticated;
drop trigger if exists orders_refuse_paused_branch on public.orders;
create trigger orders_refuse_paused_branch
  before insert on public.orders
  for each row execute function public.azal_refuse_paused_branch();

-- Who works a branch's live service: its staff, its manager, or the Admin.
create or replace function public.azal_service_can_access(p_branch_slug text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $fn$
  select auth.uid() is not null
     and (public.azal_staff_can_access(p_branch_slug) or public.azal_manager_can_access(p_branch_slug));
$fn$;
revoke all on function public.azal_service_can_access(text) from public, anon;
grant execute on function public.azal_service_can_access(text) to authenticated;

-- Pause for p_minutes (1..1440), or resume with 0. Returns the branch's new state.
create or replace function public.azal_branch_pause_orders(p_branch_slug text, p_minutes integer, p_reason text default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  v_until timestamptz;
  v_before timestamptz;
  v_reason text;
begin
  if p_branch_slug is null or not exists (select 1 from public.branches where slug = p_branch_slug) then
    raise exception 'unknown_branch';
  end if;
  if not public.azal_service_can_access(p_branch_slug) then raise exception 'not_allowed'; end if;
  if p_minutes is null or p_minutes < 0 or p_minutes > 1440 then raise exception 'invalid_minutes'; end if;
  v_reason := nullif(pg_catalog.btrim(coalesce(p_reason, '')), '');
  if v_reason is not null and pg_catalog.char_length(v_reason) > 200 then raise exception 'reason_too_long'; end if;

  select orders_paused_until into v_before from public.branches where slug = p_branch_slug for update;
  v_until := case when p_minutes = 0 then null else pg_catalog.now() + pg_catalog.make_interval(mins => p_minutes) end;
  update public.branches set orders_paused_until = v_until, orders_paused_reason = case when v_until is null then null else v_reason end
   where slug = p_branch_slug;

  insert into public.admin_audit_log(actor_user_id, action, target_type, target_id, branch_slug, reason, metadata)
  values (auth.uid(), case when v_until is null then 'orders_resumed' else 'orders_paused' end, 'branch', p_branch_slug,
          p_branch_slug, v_reason, pg_catalog.jsonb_build_object('minutes', p_minutes, 'until', v_until, 'before', v_before));

  return pg_catalog.jsonb_build_object('branch_slug', p_branch_slug, 'orders_paused_until', v_until,
                                       'orders_paused_reason', case when v_until is null then null else v_reason end);
end;
$fn$;
revoke all on function public.azal_branch_pause_orders(text, integer, text) from public, anon;
grant execute on function public.azal_branch_pause_orders(text, integer, text) to authenticated;

-- Promise a ready time: p_minutes (1..240) from now, for an accepted or preparing order of the caller's branch.
-- It can be moved later or earlier while the order is still being prepared; every change is an order event.
create or replace function public.azal_kitchen_set_ready_by(p_order uuid, p_minutes integer)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  v_o public.orders;
  v_until timestamptz;
begin
  select * into v_o from public.orders where id = p_order for update;
  if not found then raise exception 'order_not_found'; end if;
  if not public.azal_service_can_access(v_o.branch_slug) then raise exception 'not_allowed'; end if;
  if v_o.fulfilment_status not in ('accepted', 'preparing') then raise exception 'not_in_preparation'; end if;
  if p_minutes is null or p_minutes < 1 or p_minutes > 240 then raise exception 'invalid_minutes'; end if;

  v_until := pg_catalog.now() + pg_catalog.make_interval(mins => p_minutes);
  update public.orders set ready_by = v_until, updated_at = pg_catalog.now() where id = p_order;
  insert into public.order_events (order_id, actor_user_id, event_type, from_status, to_status, details)
  values (p_order, auth.uid(), 'ready_by_set', v_o.fulfilment_status, v_o.fulfilment_status,
          pg_catalog.jsonb_build_object('minutes', p_minutes, 'ready_by', v_until, 'before', v_o.ready_by));
  return pg_catalog.jsonb_build_object('order_id', p_order, 'ready_by', v_until);
end;
$fn$;
revoke all on function public.azal_kitchen_set_ready_by(uuid, integer) from public, anon;
grant execute on function public.azal_kitchen_set_ready_by(uuid, integer) to authenticated;

commit;
