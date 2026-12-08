-- Owner 2026-12-07: change a password from Management. Run on the full chain through 0045.
-- Checks who may log a team password reset and that only the fact (never a password) is written.
-- Fixtures copied from admin-scope-behaviour.sql (that suite also asserts Admin can work the kitchen, which 0048 ends).
\set ON_ERROR_STOP 0
create or replace function public.zz_try(sql text) returns text language plpgsql as $$
begin execute sql; return 'ok'; exception when others then return coalesce(nullif(sqlerrm,''), sqlstate) || '|' || sqlstate; end $$;
create or replace function public.zz_eq(name text, got text, want text) returns text language sql as $$
select case when got = want or split_part(got,'|',1) = want or split_part(got,'|',2) = want then 'PASS  ' || name else 'FAIL  ' || name || '  (got ' || coalesce(got,'NULL') || ', want ' || want || ')' end $$;
grant execute on function public.zz_try(text), public.zz_eq(text,text,text) to anon, authenticated;

insert into public.branches(slug,name_en,name_fr,city,timezone,tax_rate_bps) values ('ottawa','Ottawa','Ottawa','Ottawa','America/Toronto',1300),('second','Second','Second','Ottawa','America/Toronto',1300) on conflict (slug) do update set active = true;
-- Near-24h overnight window (00:31 to 00:30 next day)s keep ASAP fixtures valid regardless of CI clock time.
insert into public.branch_hours(branch_slug,weekday,opens_local,closes_local,closed) select b, d, '00:31','00:30', false from generate_series(0,6) d, unnest(array['ottawa','second']) b
  on conflict (branch_slug, weekday) do update set opens_local = '00:00', closes_local = '23:59', closed = false;
insert into public.menu_items(id,slug,name_en,name_fr,active) values ('00000000-0000-0000-0000-00000000a001','mandi','Lamb Mandi','Mandi',true);
insert into public.branch_menu_items(branch_slug,menu_item_id,price_cents,available) values ('ottawa','00000000-0000-0000-0000-00000000a001',2499,true),('second','00000000-0000-0000-0000-00000000a001',2499,true) on conflict do nothing;
insert into auth.users(id,email) values
 ('00000000-0000-0000-0000-0000000000a0','info@azalrestaurant.com'),('00000000-0000-0000-0000-0000000000aa','staffa@example.invalid'),('00000000-0000-0000-0000-0000000000ab','staffb@example.invalid'),
 ('00000000-0000-0000-0000-0000000000c1','c1@example.invalid'),('00000000-0000-0000-0000-0000000000c2','c2@example.invalid')
on conflict (id) do update set email=excluded.email;
insert into public.user_roles(user_id,role) values ('00000000-0000-0000-0000-0000000000a0','admin'),('00000000-0000-0000-0000-0000000000aa','staff'),('00000000-0000-0000-0000-0000000000ab','staff')
on conflict do nothing;
insert into public.staff_branch_access(user_id,branch_slug) values ('00000000-0000-0000-0000-0000000000aa','ottawa'),('00000000-0000-0000-0000-0000000000ab','second');
update public.app_settings set value = 'test' where key = 'payments_mode';
-- one paid order per customer: c1 at ottawa, c2 at second; plus a points row each
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000000000c1',false) \gset
set role authenticated;
select (public.place_order('ottawa','[{"menu_item_id":"00000000-0000-0000-0000-00000000a001","quantity":1}]',null,null,'c1-key-000000000001'))::text as o1 \gset
select public.pay_order_test((:'o1'::jsonb->>'order_id')::uuid,'tok_test_ok') is not null as paid1 \gset
reset role;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000000000c2',false) \gset
set role authenticated;
select (public.place_order('second','[{"menu_item_id":"00000000-0000-0000-0000-00000000a001","quantity":1}]',null,null,'c2-key-000000000001'))::text as o2 \gset
select public.pay_order_test((:'o2'::jsonb->>'order_id')::uuid,'tok_test_ok') is not null as paid2 \gset
reset role;
reset role;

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
