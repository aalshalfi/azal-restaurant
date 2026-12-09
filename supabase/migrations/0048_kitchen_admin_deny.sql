-- AZAL 0048: the Kitchen's order actions refuse a Management-only (Admin) account (Claude, 2026-12-07; Request #44,
-- Decision 17 «no doorway from Management into the Kitchen», remainder).
-- v2 (2026-12-08, after Muse #77: the first version failed on production, whose definitions of these functions differ
-- from the staging ones). This version does not assume any function body or signature. For each of the four action
-- names it finds every public overload that exists in THIS database, renames it to <name>__core unchanged, and puts
-- a guard with the same name, arguments, defaults and result in front of it. Safe to run again: an overload that is
-- already guarded is left alone, and a <name>__core left by an interrupted run is reused. One transaction.
-- 0044 already keeps Admin out of the kitchen's bookings. Management keeps its own tools (azal_admin_order_cancel /
-- _refund). Deliberately NOT changed: azal_staff_can_access and azal_service_can_access, so printing (0046),
-- reservations RLS and the read-side settlers stay as they are.
-- Guard rule: refuse with not_kitchen when the caller is Admin and is not also staff or manager of the branch.
-- The branch comes from the first argument: an order id (uuid) is looked up in orders, a branch slug (text) is used.

begin;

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

do $guard$
declare
  v_name text;
  f record;
  v_args text;      -- arguments with names and defaults, for the guard's signature
  v_ident text;     -- identity arguments (types only), for rename / grants
  v_result text;
  v_n int;
  v_first text;     -- type of the first argument
  v_branch text;
  v_call text;
  v_done int := 0;
begin
  foreach v_name in array array['staff_update_order','azal_branch_pause_orders','azal_kitchen_set_ready_by','azal_kitchen_propose_removal'] loop
    -- 1. every public overload of this name that is not yet guarded becomes <name>__core (same arguments).
    for f in
      select p.oid from pg_catalog.pg_proc p join pg_catalog.pg_namespace n on n.oid = p.pronamespace
       where n.nspname = 'public' and p.proname = v_name and p.prosrc not like '%azal_kitchen_admin_only%'
    loop
      v_ident := pg_catalog.pg_get_function_identity_arguments(f.oid);
      if exists (select 1 from pg_catalog.pg_proc p join pg_catalog.pg_namespace n on n.oid = p.pronamespace
                  where n.nspname = 'public' and p.proname = v_name || '__core'
                    and pg_catalog.pg_get_function_identity_arguments(p.oid) = v_ident) then
        -- an interrupted earlier run left a core for this signature: keep the newer body as the core.
        execute format('drop function public.%I(%s)', v_name || '__core', v_ident);
      end if;
      execute format('alter function public.%I(%s) rename to %I', v_name, v_ident, v_name || '__core');
      execute format('revoke all on function public.%I(%s) from public, anon, authenticated', v_name || '__core', v_ident);
    end loop;
    -- 2. a guard in front of every core of this name that has none.
    for f in
      select p.oid, p.pronargs from pg_catalog.pg_proc p join pg_catalog.pg_namespace n on n.oid = p.pronamespace
       where n.nspname = 'public' and p.proname = v_name || '__core'
    loop
      v_ident := pg_catalog.pg_get_function_identity_arguments(f.oid);
      continue when exists (select 1 from pg_catalog.pg_proc p join pg_catalog.pg_namespace n on n.oid = p.pronamespace
                             where n.nspname = 'public' and p.proname = v_name
                               and pg_catalog.pg_get_function_identity_arguments(p.oid) = v_ident);
      v_args := pg_catalog.pg_get_function_arguments(f.oid);
      v_result := pg_catalog.pg_get_function_result(f.oid);
      v_n := f.pronargs;
      select pg_catalog.format_type(t, null) into v_first
        from (select (pg_catalog.string_to_array(p.proargtypes::text, ' '))[1]::oid as t from pg_catalog.pg_proc p where p.oid = f.oid) x;
      v_branch := case when v_first = 'uuid' then '(select o.branch_slug from public.orders o where o.id = $1)'
                       when v_first = 'text' then '$1'
                       else null end;
      if v_branch is null then raise exception '0048: unexpected first argument % for %(%)', v_first, v_name, v_ident; end if;
      select pg_catalog.string_agg('$' || i, ', ' order by i) into v_call from pg_catalog.generate_series(1, v_n) i;
      execute format($f$create function public.%I(%s) returns %s language plpgsql security definer set search_path = '' as $b$
begin
  if public.azal_kitchen_admin_only(%s) then raise exception 'not_kitchen' using errcode = '42501'; end if;
  return public.%I(%s);
end;
$b$$f$, v_name, v_args, v_result, v_branch, v_name || '__core', v_call);
      execute format('revoke all on function public.%I(%s) from public, anon', v_name, v_ident);
      execute format('grant execute on function public.%I(%s) to authenticated', v_name, v_ident);
      v_done := v_done + 1;
      raise notice '0048: guarded public.%(%) returns %', v_name, v_ident, v_result;
    end loop;
  end loop;
  raise notice '0048: % guard(s) created in this run', v_done;
end
$guard$;

commit;
