-- 0041 menu photo failures: behaviour tests (Claude, 2026-12-03, #48 / Owner Decision 30).
-- Run on a FRESH db: the full chain (which ends with 0041) then 0041 again. Without 0041 the first call FAILS
-- (no such function, pinned in run-suites.sh). Output lines start with PASS/FAIL. Synthetic rows only.
\set ON_ERROR_STOP 0
create or replace function public.zz_try(sql text) returns text language plpgsql as $$
begin execute sql; return 'ok'; exception when others then return coalesce(nullif(sqlerrm,''), sqlstate) || '|' || sqlstate; end $$;
create or replace function public.zz_eq(name text, got text, want text) returns text language sql as $$
select case when got = want or split_part(got,'|',1) = want or split_part(got,'|',2) = want then 'PASS  ' || name else 'FAIL  ' || name || '  (got ' || coalesce(got,'NULL') || ', want ' || want || ')' end $$;

insert into public.menu_items(id,slug,name_en,name_fr,name_ar,active,image_url) values ('00000000-0000-0000-0000-00000000c401','pf-fahsa','Fahsa','Fahsa','فحسة',true,'images/dishes/fahsa.jpg');

\echo ===== a guest (anon) logs a failed photo
set role anon;
select zz_eq('anon can log a failure for a real dish', public.zz_try($q$select public.log_menu_photo_failure('00000000-0000-0000-0000-00000000c401','load_error')$q$), 'ok');
select zz_eq('anon cannot read the failures table', public.zz_try($q$select count(*) from public.menu_photo_failures$q$), '42501');
select zz_eq('an unknown cause is ignored without an error', public.zz_try($q$select public.log_menu_photo_failure('00000000-0000-0000-0000-00000000c401','<script>')$q$), 'ok');
select zz_eq('an unknown dish id is ignored without an error', public.zz_try($q$select public.log_menu_photo_failure('00000000-0000-0000-0000-0000000000ff','offline')$q$), 'ok');
reset role;
select zz_eq('one row for the dish, cause load_error, counted once', (select cause || ':' || failures from public.menu_photo_failures where menu_item_id = '00000000-0000-0000-0000-00000000c401'), 'load_error:1');
select zz_eq('nothing was written for the unknown dish', (select count(*)::text from public.menu_photo_failures), '1');

\echo ===== throttled: at most one count per dish per hour
set role anon;
select public.log_menu_photo_failure('00000000-0000-0000-0000-00000000c401','offline') from generate_series(1,50) \g /dev/null
reset role;
select zz_eq('50 more calls inside the hour change nothing', (select cause || ':' || failures from public.menu_photo_failures where menu_item_id = '00000000-0000-0000-0000-00000000c401'), 'load_error:1');
update public.menu_photo_failures set last_failed_at = now() - interval '61 minutes';
set role anon;
select public.log_menu_photo_failure('00000000-0000-0000-0000-00000000c401','offline') \g /dev/null
reset role;
select zz_eq('after an hour the next failure is counted, with its cause', (select cause || ':' || failures from public.menu_photo_failures where menu_item_id = '00000000-0000-0000-0000-00000000c401'), 'offline:2');

\echo ===== the catalogue fact is untouched
select zz_eq('the dish still has its photo', (select image_url from public.menu_items where id = '00000000-0000-0000-0000-00000000c401'), 'images/dishes/fahsa.jpg');

\echo ===== the owner can read it, a signed-in customer cannot
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000a0', false) \g /dev/null
set role authenticated;
select zz_eq('the admin reads the failure row', (select count(*)::text from public.menu_photo_failures), '1');
reset role;
insert into auth.users(id,email,email_confirmed_at) values ('00000000-0000-0000-0000-0000000000c9','pf-member@example.invalid',now()) on conflict do nothing;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000c9', false) \g /dev/null
set role authenticated;
select zz_eq('a customer sees no rows', (select count(*)::text from public.menu_photo_failures), '0');
reset role;
drop function public.zz_try(text); drop function public.zz_eq(text,text,text);
