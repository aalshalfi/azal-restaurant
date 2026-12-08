-- AZAL 0048: the Kitchen's order actions are for kitchen accounts, not Management (Claude, 2026-12-07;
-- Request #44, Decision 17 «no doorway from Management into the Kitchen», remainder).
-- 0044 already keeps Admin out of the kitchen's bookings. Here the four order actions the kitchen screen uses
-- refuse an Admin identity that is not also staff or manager of the branch. Management keeps its own tools
-- (azal_admin_order_cancel / _refund). Deliberately NOT changed: the shared helpers azal_staff_can_access and
-- azal_service_can_access, so printing (0046), reservations RLS and the read-side settlers stay as they are.
-- staff_update_order has two public forms: (order, action) for accept/ready/hand-over and (order, action, reason)
-- for reject. Both are guarded. Each public function becomes a thin guard in front of its unchanged body, renamed to <name>__core, which only
-- the guard can call. A later "create or replace" of a public name would replace the guard: the SQL suite
-- tests/sql/kitchen-admin-deny-behaviour.sql pins that on the full chain.

create or replace function public.azal_kitchen_admin_only(p_branch text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $fn$
  select auth.uid() is not null
     and public.azal_is_admin()
     and not exists (
       select 1 from public.user_roles r
         join public.staff_branch_access a on a.user_id = r.user_id
        where r.user_id = auth.uid() and r.role in ('staff','manager') and a.branch_slug = p_branch);
$fn$;
revoke all on function public.azal_kitchen_admin_only(text) from public, anon, authenticated;

alter function public.staff_update_order(uuid, text, text) rename to staff_update_order__core;
alter function public.staff_update_order(uuid, text) rename to staff_update_order__core;
alter function public.azal_branch_pause_orders(text, integer, text) rename to azal_branch_pause_orders__core;
alter function public.azal_kitchen_set_ready_by(uuid, integer) rename to azal_kitchen_set_ready_by__core;
alter function public.azal_kitchen_propose_removal(uuid, uuid[], integer) rename to azal_kitchen_propose_removal__core;
revoke all on function public.staff_update_order__core(uuid, text, text) from public, anon, authenticated;
revoke all on function public.staff_update_order__core(uuid, text) from public, anon, authenticated;
revoke all on function public.azal_branch_pause_orders__core(text, integer, text) from public, anon, authenticated;
revoke all on function public.azal_kitchen_set_ready_by__core(uuid, integer) from public, anon, authenticated;
revoke all on function public.azal_kitchen_propose_removal__core(uuid, uuid[], integer) from public, anon, authenticated;

create function public.staff_update_order(p_order uuid, p_action text, p_reason text)
returns jsonb language plpgsql security definer set search_path = '' as $fn$
begin
  if public.azal_kitchen_admin_only((select o.branch_slug from public.orders o where o.id = p_order)) then
    raise exception 'not_kitchen' using errcode = '42501';
  end if;
  return public.staff_update_order__core(p_order, p_action, p_reason);
end;
$fn$;
create function public.staff_update_order(p_order uuid, p_action text)
returns jsonb language plpgsql security definer set search_path = '' as $fn$
begin
  if public.azal_kitchen_admin_only((select o.branch_slug from public.orders o where o.id = p_order)) then
    raise exception 'not_kitchen' using errcode = '42501';
  end if;
  return public.staff_update_order__core(p_order, p_action);
end;
$fn$;
create function public.azal_branch_pause_orders(p_branch_slug text, p_minutes integer, p_reason text default null)
returns jsonb language plpgsql security definer set search_path = '' as $fn$
begin
  if public.azal_kitchen_admin_only(p_branch_slug) then raise exception 'not_kitchen' using errcode = '42501'; end if;
  return public.azal_branch_pause_orders__core(p_branch_slug, p_minutes, p_reason);
end;
$fn$;
create function public.azal_kitchen_set_ready_by(p_order uuid, p_minutes integer)
returns jsonb language plpgsql security definer set search_path = '' as $fn$
begin
  if public.azal_kitchen_admin_only((select o.branch_slug from public.orders o where o.id = p_order)) then
    raise exception 'not_kitchen' using errcode = '42501';
  end if;
  return public.azal_kitchen_set_ready_by__core(p_order, p_minutes);
end;
$fn$;
create function public.azal_kitchen_propose_removal(p_order uuid, p_item_ids uuid[], p_prep_minutes integer default 20)
returns jsonb language plpgsql security definer set search_path = '' as $fn$
begin
  if public.azal_kitchen_admin_only((select o.branch_slug from public.orders o where o.id = p_order)) then
    raise exception 'not_kitchen' using errcode = '42501';
  end if;
  return public.azal_kitchen_propose_removal__core(p_order, p_item_ids, p_prep_minutes);
end;
$fn$;
revoke all on function public.staff_update_order(uuid, text, text) from public, anon;
revoke all on function public.staff_update_order(uuid, text) from public, anon;
revoke all on function public.azal_branch_pause_orders(text, integer, text) from public, anon;
revoke all on function public.azal_kitchen_set_ready_by(uuid, integer) from public, anon;
revoke all on function public.azal_kitchen_propose_removal(uuid, uuid[], integer) from public, anon;
grant execute on function public.staff_update_order(uuid, text, text) to authenticated;
grant execute on function public.staff_update_order(uuid, text) to authenticated;
grant execute on function public.azal_branch_pause_orders(text, integer, text) to authenticated;
grant execute on function public.azal_kitchen_set_ready_by(uuid, integer) to authenticated;
grant execute on function public.azal_kitchen_propose_removal(uuid, uuid[], integer) to authenticated;
