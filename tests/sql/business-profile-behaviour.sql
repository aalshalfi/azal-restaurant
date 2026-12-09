-- 0051 business profile as configuration (CONFIG-1a): behaviour tests (Claude, 2026-12-09).
-- Run on a FRESH db with the full chain plus 0051. Without 0051 this suite FAILS (pinned in run-suites.sh).
-- Output lines start with PASS/FAIL. Synthetic identities only (*@example.invalid).
\set ON_ERROR_STOP 0
create or replace function public.zz_try(sql text) returns text language plpgsql as $$
begin execute sql; return 'ok'; exception when others then return coalesce(nullif(sqlerrm,''), sqlstate) || '|' || sqlstate; end $$;
create or replace function public.zz_eq(name text, got text, want text) returns text language sql as $$
select case when got = want or split_part(got,'|',1) = want or split_part(got,'|',2) = want then 'PASS  ' || name else 'FAIL  ' || name || '  (got ' || coalesce(got,'NULL') || ', want ' || want || ')' end $$;
grant execute on function public.zz_try(text), public.zz_eq(text,text,text) to anon, authenticated;

insert into public.branches(slug,name_en,name_fr,city,timezone,tax_rate_bps) values
  ('ottawa','AZAL Ottawa','AZAL Ottawa','Ottawa','America/Toronto',1300),
  ('bpoff','Closed branch','Closed branch','Ottawa','America/Toronto',1300)
on conflict (slug) do nothing;
update public.branches set active = false where slug = 'bpoff';
insert into public.branch_hours(branch_slug,weekday,opens_local,closes_local,closed)
  select 'ottawa', d, case when d = 1 then null else time '11:00' end, case when d = 1 then null else time '21:00' end, d = 1 from generate_series(0,6) d
on conflict (branch_slug, weekday) do nothing;
insert into auth.users(id,email) values
  ('00000000-0000-0000-0000-0000000000a0','info@azalrestaurant.com'),
  ('00000000-0000-0000-0000-0000000000b1','manager@example.invalid'),
  ('00000000-0000-0000-0000-0000000000b2','staff@example.invalid'),
  ('00000000-0000-0000-0000-0000000000b3','guest@example.invalid')
on conflict (id) do nothing;
insert into public.user_roles(user_id,role) values
  ('00000000-0000-0000-0000-0000000000a0','admin'),
  ('00000000-0000-0000-0000-0000000000b1','manager'),
  ('00000000-0000-0000-0000-0000000000b2','staff')
on conflict do nothing;

create or replace function public.zz_as(uid text) returns void language sql as $$ select set_config('request.jwt.claim.sub', uid, false) $$;

\echo ===== the migration starts empty
select zz_eq('0051 inserts no profile rows', (select count(*)::text from public.business_profile), '0');
select zz_eq('guest read with no row is null (page keeps its current text)', coalesce(public.guest_business_profile('ottawa')::text, 'null'), 'null');

\echo ===== the table is closed; only the functions open it
set role anon;
select zz_eq('anon cannot select the table', zz_try('select count(*) from public.business_profile'), '42501');
select zz_eq('anon cannot insert into the table', zz_try($q$insert into public.business_profile(branch_slug) values ('ottawa')$q$), '42501');
select zz_eq('anon cannot call the Management write', zz_try($q$select public.azal_admin_business_profile_set('ottawa','{"legal_name":"X"}','r')$q$), '42501');
reset role;
select zz_as('00000000-0000-0000-0000-0000000000b3');
set role authenticated;
select zz_eq('a signed-in guest cannot select the table', zz_try('select count(*) from public.business_profile'), '42501');
select zz_eq('a signed-in guest cannot write', zz_try($q$select public.azal_admin_business_profile_set('ottawa','{"legal_name":"X"}','r')$q$), 'not_admin');
reset role;
select zz_as('00000000-0000-0000-0000-0000000000b1');
set role authenticated;
select zz_eq('a manager cannot write', zz_try($q$select public.azal_admin_business_profile_set('ottawa','{"legal_name":"X"}','r')$q$), 'not_admin');
select zz_eq('a manager cannot read the admin view', zz_try($q$select public.azal_admin_business_profile('ottawa')$q$), 'not_admin');
reset role;
select zz_as('00000000-0000-0000-0000-0000000000b2');
set role authenticated;
select zz_eq('staff cannot write', zz_try($q$select public.azal_admin_business_profile_set('ottawa','{"legal_name":"X"}','r')$q$), 'not_admin');
reset role;

\echo ===== Management writes, with validation and an audit row
select zz_as('00000000-0000-0000-0000-0000000000a0');
set role authenticated;
select zz_eq('admin view before any write: six fields not configured',
  (public.azal_admin_business_profile('ottawa')->'not_configured')::text,
  '["legal_name", "phone_e164", "postal_code", "street_address", "tax_label", "tax_registration"]');
select zz_eq('unknown field refused', zz_try($q$select public.azal_admin_business_profile_set('ottawa','{"is_fixture":true}','r')$q$), 'unknown_field: is_fixture');
select zz_eq('a number where text is expected refused', zz_try($q$select public.azal_admin_business_profile_set('ottawa','{"legal_name":5}','r')$q$), 'invalid_value: legal_name');
select zz_eq('empty change set refused', zz_try($q$select public.azal_admin_business_profile_set('ottawa','{}','r')$q$), 'no_changes');
select zz_eq('missing reason refused', zz_try($q$select public.azal_admin_business_profile_set('ottawa','{"legal_name":"X"}','  ')$q$), 'invalid_reason');
select zz_eq('unknown branch refused', zz_try($q$select public.azal_admin_business_profile_set('nowhere','{"legal_name":"X"}','r')$q$), 'unknown_branch');
select zz_eq('a phone that is not E.164 refused', zz_try($q$select public.azal_admin_business_profile_set('ottawa','{"phone_e164":"613-555-0100"}','r')$q$), '23514');
select zz_eq('Management sets the phone and legal name',
  zz_try($q$select public.azal_admin_business_profile_set('ottawa','{"phone_e164":"+16135550100","legal_name":"Example Legal Inc."}','test write')$q$), 'ok');
reset role;
select zz_eq('the write is logged once, with field names only',
  (select count(*)::text || ' ' || (metadata->'fields')::text from public.admin_audit_log where action = 'business_profile_set' group by metadata),
  '1 ["legal_name", "phone_e164"]');
select zz_eq('the audit row keeps no values', (select count(*)::text from public.admin_audit_log where action = 'business_profile_set' and metadata::text like '%5550100%'), '0');
select zz_eq('the row records who wrote it', (select updated_by::text from public.business_profile where branch_slug = 'ottawa'), '00000000-0000-0000-0000-0000000000a0');
select zz_as('00000000-0000-0000-0000-0000000000a0');
set role authenticated;
select zz_eq('a key with null clears the field back to not configured',
  (public.azal_admin_business_profile_set('ottawa','{"legal_name":null}','clear')->'not_configured' ? 'legal_name')::text, 'true');
select zz_eq('fields not named stay as they were', public.azal_admin_business_profile('ottawa')->'fields'->>'phone_e164', '+16135550100');
reset role;

\echo ===== guest read: guest fields only
set role anon;
select zz_eq('guest sees the phone', public.guest_business_profile('ottawa')->>'phone_e164', '+16135550100');
select zz_eq('guest sees the tax rate from the branch', public.guest_business_profile('ottawa')->>'tax_rate', '0.1300');
select zz_eq('guest sees seven days of hours, Monday closed',
  (select count(*)::text || ' ' || (public.guest_business_profile('ottawa')->'hours'->1->>'closed') from jsonb_array_elements(public.guest_business_profile('ottawa')->'hours')), '7 true');
select zz_eq('guest never receives legal_name', (public.guest_business_profile('ottawa') ? 'legal_name')::text, 'false');
select zz_eq('guest never receives tax_registration', (public.guest_business_profile('ottawa') ? 'tax_registration')::text, 'false');
select zz_eq('guest never receives is_fixture', (public.guest_business_profile('ottawa') ? 'is_fixture')::text, 'false');
select zz_eq('an inactive branch returns null', coalesce(public.guest_business_profile('bpoff')::text, 'null'), 'null');
reset role;

\echo ===== the staging fixture
\ir ../../supabase/seed/staging-business-profile-fixture.sql
select zz_eq('the fixture never overwrites a real row', (select phone_e164 || ' ' || is_fixture::text from public.business_profile where branch_slug = 'ottawa'), '+16135550100 false');
delete from public.business_profile where branch_slug = 'ottawa';
\ir ../../supabase/seed/staging-business-profile-fixture.sql
select zz_eq('on an empty branch the fixture lands, marked', (select is_fixture::text || ' ' || street_address from public.business_profile where branch_slug = 'ottawa'), 'true TEST ADDRESS — NOT FOR CUSTOMER USE');
select zz_as('00000000-0000-0000-0000-0000000000a0');
set role authenticated;
select zz_eq('a Management write turns the fixture into a real row',
  (public.azal_admin_business_profile_set('ottawa','{"street_address":"1 Example Street"}','real address')->>'is_fixture'), 'false');
reset role;

\echo ===== constraints
select zz_eq('the table check refuses a blank legal name', zz_try($q$update public.business_profile set legal_name = '   ' where branch_slug = 'ottawa'$q$), '23514');
