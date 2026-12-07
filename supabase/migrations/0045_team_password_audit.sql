-- Request: «لازم يكون في خيار تغير كلمه السر من داخل الإدارة» (owner, 2026-12-07).
-- Management can set a new password for a team member (staff or manager), and the owner can change their own.
-- The password itself is changed only by the server-side Edge Function admin-team-access (service key, never in the
-- browser). These functions only check who may do it and write the audit row. No password is ever stored here.

-- Admin sets a team member's password: audited in three phases like the branch Orders reset (0015).
create or replace function public.azal_admin_team_password_audit(p_user_id uuid, p_phase text, p_reason text)
returns void
language plpgsql
security definer
set search_path = ''
as $fn$
begin
  if auth.uid() is null or not public.azal_is_admin() then raise exception 'not_admin' using errcode = '42501'; end if;
  if p_phase not in ('requested','completed','failed') or pg_catalog.btrim(coalesce(p_reason,'')) = ''
     or pg_catalog.length(p_reason) > 500 then raise exception 'invalid_audit'; end if;
  if p_user_id is null or p_user_id = auth.uid() then raise exception 'use_own_password_change'; end if;
  if exists (select 1 from public.user_roles r where r.user_id = p_user_id and r.role = 'admin') then
    raise exception 'admin_password_protected';
  end if;
  if not exists (select 1 from public.user_roles r where r.user_id = p_user_id and r.role in ('staff','manager')) then
    raise exception 'not_team_member';
  end if;
  insert into public.admin_audit_log(actor_user_id, action, target_type, target_id, reason)
  values (auth.uid(), 'team_password_reset_'||p_phase, 'user', p_user_id::text, pg_catalog.btrim(p_reason));
end;
$fn$;
revoke all on function public.azal_admin_team_password_audit(uuid,text,text) from public, anon, authenticated;
grant execute on function public.azal_admin_team_password_audit(uuid,text,text) to authenticated;

-- The signed-in Admin changed their own password (the browser does that with its own session after re-checking
-- the current password). Only the fact and the time are logged.
create or replace function public.azal_admin_own_password_changed()
returns void
language plpgsql
security definer
set search_path = ''
as $fn$
begin
  if auth.uid() is null or not public.azal_is_admin() then raise exception 'not_admin' using errcode = '42501'; end if;
  insert into public.admin_audit_log(actor_user_id, action, target_type, target_id, reason)
  values (auth.uid(), 'own_password_changed', 'user', auth.uid()::text, 'changed by the account holder');
end;
$fn$;
revoke all on function public.azal_admin_own_password_changed() from public, anon, authenticated;
grant execute on function public.azal_admin_own_password_changed() to authenticated;
