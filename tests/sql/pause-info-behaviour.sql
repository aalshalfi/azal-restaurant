-- 0043 kitchen pause info: behaviour tests (Claude, 2026-12-06; Request #41, Owner Decisions 2 + 18).
-- Run on a FRESH db: the full chain, then 0043 twice. Output lines start with PASS/FAIL. Synthetic users only.
--
-- What these pin: the kitchen header can learn who started the pause in force (as a ROLE, never a name or email)
-- and when; no pause, a lapsed pause and a resume all read as not paused; only the branch's own staff/manager/Admin
-- may ask; a customer and anonymous cannot; a pause started by the manager reads as 'management'.
\set ON_ERROR_STOP 0
create or replace function public.zz_try(sql text) returns text language plpgsql as $$
begin execute sql; return 'ok'; exception when others then return coalesce(nullif(sqlerrm,''), sqlstate) || '|' || sqlstate; end $$;
create or replace function public.zz_eq(name text, got text, want text) returns text language sql as $$
select case when got = want or split_part(got,'|',1) = want or split_part(got,'|',2) = want then 'PASS  ' || name else 'FAIL  ' || name || '  (got ' || coalesce(got,'NULL') || ', want ' || want || ')' end $$;
grant execute on function public.zz_try(text), public.zz_eq(text,text,text) to anon, authenticated;
create or replace function public.zz_as(p_user text) returns void language sql as $$ select set_config('request.jwt.claim.sub', p_user, false) $$;

insert into public.branches(slug,name_en,name_fr,city,timezone,tax_rate_bps) values
 ('pitest','Test','Test','Ottawa','America/Toronto',1300),
 ('piother','Other','Autre','Ottawa','America/Toronto',1300);
insert into auth.users(id,email) values
 ('00000000-0000-0000-0000-0000000000f1','picook@example.invalid'),
 ('00000000-0000-0000-0000-0000000000f2','pimanager@example.invalid'),
 ('00000000-0000-0000-0000-0000000000f3','piothercook@example.invalid'),
 ('00000000-0000-0000-0000-0000000000f4','picustomer@example.invalid');
insert into public.user_roles(user_id,role) values
 ('00000000-0000-0000-0000-0000000000f1','staff'),
 ('00000000-0000-0000-0000-0000000000f2','manager'),
 ('00000000-0000-0000-0000-0000000000f3','staff');
insert into public.staff_branch_access(user_id,branch_slug) values
 ('00000000-0000-0000-0000-0000000000f1','pitest'),
 ('00000000-0000-0000-0000-0000000000f2','pitest'),
 ('00000000-0000-0000-0000-0000000000f3','piother');

\echo ===== who may ask
select zz_as(''); set role anon;
select zz_eq('anonymous: cannot read pause info', zz_try($$select public.azal_branch_pause_info('pitest')$$), '42501');
reset role;
select zz_as('00000000-0000-0000-0000-0000000000f4'); set role authenticated;
select zz_eq('customer: cannot read pause info', zz_try($$select public.azal_branch_pause_info('pitest')$$), 'not_allowed');
reset role;
select zz_as('00000000-0000-0000-0000-0000000000f3'); set role authenticated;
select zz_eq('kitchen of another branch: cannot read this one', zz_try($$select public.azal_branch_pause_info('pitest')$$), 'not_allowed');
select zz_eq('an unknown branch is refused', zz_try($$select public.azal_branch_pause_info('nowhere')$$), 'unknown_branch');
reset role;

\echo ===== the kitchen pauses: role + time, no identity
select zz_as('00000000-0000-0000-0000-0000000000f1'); set role authenticated;
select zz_eq('not paused at first', public.azal_branch_pause_info('pitest')->>'paused', 'false');
select public.azal_branch_pause_orders('pitest', 30, 'Too busy') is not null as paused_ok \gset
select zz_eq('paused now', public.azal_branch_pause_info('pitest')->>'paused', 'true');
select zz_eq('paused by the kitchen', public.azal_branch_pause_info('pitest')->>'paused_by', 'kitchen');
select zz_eq('the reason comes back', public.azal_branch_pause_info('pitest')->>'reason', 'Too busy');
select zz_eq('the start time is the pause event time',
  (abs(extract(epoch from ((public.azal_branch_pause_info('pitest')->>'paused_at')::timestamptz - now()))) < 5)::text, 'true');
select zz_eq('no email or user id is returned',
  (public.azal_branch_pause_info('pitest')::text !~ '(example\.invalid|0000000000f1)')::text, 'true');
select public.azal_branch_pause_orders('pitest', 0) is not null as resumed_ok \gset
select zz_eq('resume reads as not paused', public.azal_branch_pause_info('pitest')->>'paused', 'false');
reset role;

\echo ===== the manager pauses: reads as management
select zz_as('00000000-0000-0000-0000-0000000000f2'); set role authenticated;
select public.azal_branch_pause_orders('pitest', 15) is not null as mgr_ok \gset
select zz_eq('paused by management', public.azal_branch_pause_info('pitest')->>'paused_by', 'management');
reset role;
select zz_as('00000000-0000-0000-0000-0000000000f1'); set role authenticated;
select zz_eq('the kitchen sees the manager''s pause too', public.azal_branch_pause_info('pitest')->>'paused_by', 'management');
reset role;

\echo ===== a lapsed pause reads as not paused
update public.branches set orders_paused_until = now() - interval '1 minute' where slug = 'pitest';
select zz_as('00000000-0000-0000-0000-0000000000f1'); set role authenticated;
select zz_eq('a lapsed pause is not paused', public.azal_branch_pause_info('pitest')->>'paused', 'false');
reset role;
