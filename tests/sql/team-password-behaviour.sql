-- Owner 2026-12-07: change a password from Management. Run on the full chain through 0045.
-- Checks who may log a team password reset and that only the fact (never a password) is written.
\ir admin-scope-behaviour.sql

\set ON_ERROR_STOP 0
reset role;
insert into auth.users(id,email,email_confirmed_at) values('00000000-0000-0000-0000-0000000000d1','mgr@example.invalid',now()) on conflict do nothing;
insert into public.user_roles(user_id,role) values('00000000-0000-0000-0000-0000000000d1','manager') on conflict do nothing;

\echo ===== Admin sets the password of a team member
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000000000a0',false) \gset
set role authenticated;
select zz_eq('Admin logs a staff password reset (requested)',
  coalesce(zz_try($$select public.azal_admin_team_password_audit('00000000-0000-0000-0000-0000000000aa','requested','Forgot it')$$),'ok'),'ok');
select zz_eq('Admin logs a staff password reset (completed)',
  coalesce(zz_try($$select public.azal_admin_team_password_audit('00000000-0000-0000-0000-0000000000aa','completed','Forgot it')$$),'ok'),'ok');
select zz_eq('Admin can reset a manager too',
  coalesce(zz_try($$select public.azal_admin_team_password_audit('00000000-0000-0000-0000-0000000000d1','requested','Routine change')$$),'ok'),'ok');
select zz_eq('a reason is required',
  zz_try($$select public.azal_admin_team_password_audit('00000000-0000-0000-0000-0000000000aa','requested','  ')$$),'invalid_audit');
select zz_eq('an unknown phase is refused',
  zz_try($$select public.azal_admin_team_password_audit('00000000-0000-0000-0000-0000000000aa','done','x')$$),'invalid_audit');
select zz_eq('Admin cannot reset their own password this way',
  zz_try($$select public.azal_admin_team_password_audit('00000000-0000-0000-0000-0000000000a0','requested','x')$$),'use_own_password_change');
select zz_eq('a customer is not a team member',
  zz_try($$select public.azal_admin_team_password_audit('00000000-0000-0000-0000-0000000000c1','requested','x')$$),'not_team_member');
select zz_eq('Admin logs their own password change',
  coalesce(zz_try($$select public.azal_admin_own_password_changed()$$),'ok'),'ok');
reset role;
select zz_eq('three team reset rows and one own-change row were written',
  (select count(*) filter (where action like 'team_password_reset_%')||'/'||count(*) filter (where action='own_password_changed')
     from public.admin_audit_log),'3/1');
select zz_eq('the staff reset row names the staff user and the reason',
  (select target_type||'|'||target_id||'|'||reason from public.admin_audit_log where action='team_password_reset_completed'),
  'user|00000000-0000-0000-0000-0000000000aa|Forgot it');
select zz_eq('no audit column carries anything shaped like a password',
  (select count(*)::text from public.admin_audit_log where metadata <> '{}'::jsonb),'0');

\echo ===== another Admin row is protected
insert into public.user_roles(user_id,role) values('00000000-0000-0000-0000-0000000000d1','admin') on conflict do nothing;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000000000a0',false) \gset
set role authenticated;
select zz_eq('an account with an Admin role is refused',
  zz_try($$select public.azal_admin_team_password_audit('00000000-0000-0000-0000-0000000000d1','requested','x')$$),'admin_password_protected');
reset role;
delete from public.user_roles where user_id='00000000-0000-0000-0000-0000000000d1' and role='admin';

\echo ===== nobody else
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000000000aa',false) \gset
set role authenticated;
select zz_eq('staff cannot log a reset',
  zz_try($$select public.azal_admin_team_password_audit('00000000-0000-0000-0000-0000000000ab','requested','x')$$),'not_admin');
select zz_eq('staff cannot use the own-change log',
  zz_try($$select public.azal_admin_own_password_changed()$$),'not_admin');
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000000000d1',false) \gset
select zz_eq('a manager cannot log a reset',
  zz_try($$select public.azal_admin_team_password_audit('00000000-0000-0000-0000-0000000000aa','requested','x')$$),'not_admin');
reset role;
set role anon;
select zz_eq('anon cannot call it',
  zz_try($$select public.azal_admin_team_password_audit('00000000-0000-0000-0000-0000000000aa','requested','x')$$),'42501');
reset role;
