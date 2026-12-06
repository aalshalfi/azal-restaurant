-- AZAL 0041: the kitchen header shows who paused and when (Claude, 2026-12-06; Request #41, Owner Decisions 2 + 18).
-- Apply after 0027 (pause) and 0015 (admin_audit_log). Idempotent; read-only; no table change. Production needs the
-- owner's word through the promotion road.
--
-- Decision 18 puts Pause in a fixed header "with its countdown and who paused". The pause itself (0027) stores only
-- until + reason on branches; the actor and time live in admin_audit_log, which no kitchen account may read. This
-- function returns, for a branch the caller may operate, the current pause with the time it started and the ROLE of
-- whoever started it ('kitchen', 'management' or 'system'): never a name or an email, so the header can say
-- "paused by Kitchen at 9:00" without exposing an identity. A lapsed or absent pause returns paused=false.
create or replace function public.azal_branch_pause_info(p_branch_slug text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $fn$
declare
  v_until timestamptz;
  v_reason text;
  v_actor uuid;
  v_at timestamptz;
  v_role text;
begin
  if p_branch_slug is null or not exists (select 1 from public.branches where slug = p_branch_slug) then
    raise exception 'unknown_branch';
  end if;
  if not public.azal_service_can_access(p_branch_slug) then raise exception 'not_allowed'; end if;

  select orders_paused_until, orders_paused_reason into v_until, v_reason from public.branches where slug = p_branch_slug;
  if v_until is null or v_until <= pg_catalog.now() then
    return pg_catalog.jsonb_build_object('paused', false);
  end if;

  -- The pause that is in force is the latest 'orders_paused' event for this branch.
  select a.actor_user_id, a.created_at into v_actor, v_at
    from public.admin_audit_log a
   where a.target_type = 'branch' and a.target_id = p_branch_slug and a.action = 'orders_paused'
   order by a.created_at desc, a.id desc
   limit 1;

  v_role := case
    when v_actor is null then 'system'
    when exists (select 1 from public.user_roles r where r.user_id = v_actor and r.role in ('admin', 'manager')) then 'management'
    else 'kitchen'
  end;

  return pg_catalog.jsonb_build_object('paused', true, 'until', v_until, 'reason', v_reason,
                                       'paused_at', v_at, 'paused_by', v_role);
end;
$fn$;
revoke all on function public.azal_branch_pause_info(text) from public, anon;
grant execute on function public.azal_branch_pause_info(text) to authenticated;
