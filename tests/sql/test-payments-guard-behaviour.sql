-- 0022 test-payment guard: behaviour tests (Claude, 2026-11-29). FRESH db after the full chain
-- (tests/sql/fresh-db.sh <db> full). Output lines start with PASS/FAIL. Synthetic users only.
--
-- What this pins: a fake 'tok_test_ok' token can mark an order paid ONLY while payments_mode='test' AND the
-- production latch is unset AND the database is not tagged azal.environment=production AND no real provider
-- has written a payment event. The latch is one-way and sets itself. On the chain WITHOUT 0022 this file
-- fails (CI runs it there and expects the failure), so it is a pinning test for the fix.
\set ON_ERROR_STOP 0
create or replace function public.zz_try(sql text) returns text language plpgsql as $$
begin execute sql; return 'ok'; exception when others then return coalesce(nullif(sqlerrm,''), sqlstate) || '|' || sqlstate; end $$;
create or replace function public.zz_eq(name text, got text, want text) returns text language sql as $$
select case when got = want or split_part(got,'|',1) = want or split_part(got,'|',2) = want then 'PASS  ' || name else 'FAIL  ' || name || '  (got ' || coalesce(got,'NULL') || ', want ' || want || ')' end $$;
grant execute on function public.zz_try(text), public.zz_eq(text,text,text) to anon, authenticated;

-- Fixtures: a branch open around the clock, one dish, member m1, staff s1.
insert into public.branches(slug,name_en,name_fr,city,timezone,tax_rate_bps) values ('paytest','Test','Test','Ottawa','America/Toronto',1300);
insert into public.branch_hours(branch_slug,weekday,opens_local,closes_local,closed) select 'paytest', d, '00:31','00:30', false from generate_series(0,6) d;
insert into public.menu_items(id,slug,name_en,name_fr,name_ar,active) values ('00000000-0000-0000-0000-00000000c001','pay-mandi','Lamb Mandi','Mandi','مندي',true);
insert into public.branch_menu_items(branch_slug,menu_item_id,price_cents,available) values ('paytest','00000000-0000-0000-0000-00000000c001',2499,true);
insert into auth.users(id,email) values ('00000000-0000-0000-0000-0000000000e1','paym1@example.invalid'),('00000000-0000-0000-0000-0000000000e2','pays1@example.invalid');
insert into public.user_roles(user_id,role) values ('00000000-0000-0000-0000-0000000000e2','staff');
insert into public.staff_branch_access(user_id,branch_slug) values ('00000000-0000-0000-0000-0000000000e2','paytest');

-- zz_order(key): place a one-dish member order as m1 and return its id (as the owner, impersonating m1).
create or replace function public.zz_order(p_key text) returns uuid language plpgsql as $$
declare v uuid;
begin
  perform set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000000000e1',true);
  v := (public.place_order('paytest','[{"menu_item_id":"00000000-0000-0000-0000-00000000c001","quantity":1}]',null,null,p_key))->>'order_id';
  return v;
end $$;
create or replace function public.zz_status(p uuid) returns text language sql as $$ select payment_status from public.orders where id = p $$;

\echo ===== ships closed
select zz_eq('payments_mode still ships off', (select value from public.app_settings where key='payments_mode'), 'off');
select zz_eq('the production latch ships unset', (select locked::text from public.azal_payments_lock), 'false');
select zz_eq('mode off: test payments are not allowed', public.azal_test_payments_allowed()::text, 'false');
select public.zz_order('guard-key-00000000001') as o1 \gset
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000000000e1',false) \gset
set role authenticated;
select zz_eq('mode off: a member cannot pay with a test token', zz_try(format($$select public.pay_order_test(%L,'tok_test_ok')$$, :'o1')), 'payments_not_in_test_mode');
reset role;
select zz_eq('mode off: the order stays unpaid', public.zz_status(:'o1'), 'unpaid');

\echo ===== staging: mode test, no tag, no real provider
update public.app_settings set value = 'test' where key = 'payments_mode';
select zz_eq('staging: test payments are allowed', public.azal_test_payments_allowed()::text, 'true');
set role authenticated;
select zz_eq('staging: a member pays with tok_test_ok', (public.pay_order_test(:'o1','tok_test_ok'))->>'outcome', 'paid');
reset role;
select zz_eq('staging: the order is paid', public.zz_status(:'o1'), 'paid');
select zz_eq('the latch is still unset after a test payment', (select locked::text from public.azal_payments_lock), 'false');

\echo ===== guest path, staging
select set_config('request.jwt.claim.sub','',false) \gset
set role anon;
select (public.place_order('paytest','[{"menu_item_id":"00000000-0000-0000-0000-00000000c001","quantity":1}]',null,null,'guard-key-guest-00001','Amal','amal@example.invalid',0,'3439990001'))->>'order_id' as og \gset
select zz_eq('staging: a guest pays with tok_test_ok', (public.pay_order_test(:'og','tok_test_ok','amal@example.invalid'))->>'outcome', 'paid');
reset role;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000000000e1',false) \gset

\echo ===== database tagged production (session-level here; ALTER DATABASE in real life)
select public.zz_order('guard-key-00000000002') as o2 \gset
set azal.environment = 'production';
select zz_eq('tagged production: test payments are not allowed even with mode test', public.azal_test_payments_allowed()::text, 'false');
set role authenticated;
select zz_eq('tagged production: tok_test_ok is refused', zz_try(format($$select public.pay_order_test(%L,'tok_test_ok')$$, :'o2')), 'payments_not_in_test_mode');
reset role;
select zz_eq('tagged production: even the table owner cannot write an azal-test payment event', zz_try(format($$insert into public.payment_events(order_id,provider,provider_event_id,event_type,amount_cents) values (%L,'azal-test','test_direct_1','payment_succeeded',2824)$$, :'o2')), 'payments_not_in_test_mode');
select zz_eq('tagged production: the order stays unpaid', public.zz_status(:'o2'), 'unpaid');
reset azal.environment;

\echo ===== clients cannot see or touch the guard
set role authenticated;
select zz_eq('a member cannot read the latch', zz_try($$select locked from public.azal_payments_lock$$), '42501');
select zz_eq('a member cannot write the latch', zz_try($$update public.azal_payments_lock set locked = false$$), '42501');
select zz_eq('a member cannot call the check', zz_try($$select public.azal_test_payments_allowed()$$), '42501');
select zz_eq('a member cannot set the latch', zz_try($$select public.azal_latch_production('x')$$), '42501');
reset role;
set role anon;
select zz_eq('anon cannot read the latch', zz_try($$select locked from public.azal_payments_lock$$), '42501');
select zz_eq('anon cannot call the check', zz_try($$select public.azal_test_payments_allowed()$$), '42501');
reset role;
select zz_eq('the latch row cannot be deleted', zz_try($$delete from public.azal_payments_lock$$), 'payments_lock_is_permanent');
select zz_eq('the latch table cannot be truncated', zz_try($$truncate public.azal_payments_lock$$), 'payments_lock_is_permanent');
select zz_eq('a second latch row is impossible', zz_try($$insert into public.azal_payments_lock(id) values (false)$$), '23514');

\echo ===== a real provider arrives while payments_mode was left at test
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000000000e1',false) \gset
select public.zz_order('guard-key-00000000003') as o3 \gset
insert into public.payment_events(order_id,provider,provider_event_id,event_type,amount_cents) values (:'o3','stripe','evt_real_0001','payment_failed',0);
select zz_eq('the first real provider event latches the database', (select locked::text || '|' || reason from public.azal_payments_lock), 'true|real_provider_event:stripe');
select zz_eq('payments_mode is still test (the forgotten row)', (select value from public.app_settings where key='payments_mode'), 'test');
set role authenticated;
select zz_eq('latched: tok_test_ok is refused although mode is test', zz_try(format($$select public.pay_order_test(%L,'tok_test_ok')$$, :'o3')), 'payments_not_in_test_mode');
reset role;
select zz_eq('latched: the order stays unpaid', public.zz_status(:'o3'), 'unpaid');
select zz_eq('latched: no azal-test row can be written directly', zz_try(format($$insert into public.payment_events(order_id,provider,provider_event_id,event_type,amount_cents) values (%L,'azal-test','test_direct_2','payment_succeeded',2824)$$, :'o3')), 'payments_not_in_test_mode');
select zz_eq('latched: the real provider can still write its events', zz_try(format($$insert into public.payment_events(order_id,provider,provider_event_id,event_type,amount_cents) values (%L,'stripe','evt_real_0002','payment_succeeded',2824)$$, :'o3')), 'ok');
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000000000e2',false) \gset
set role authenticated;
select zz_eq('latched: cancelling a test-paid order cannot write a fake test refund', zz_try(format($$select public.staff_update_order(%L,'cancel')$$, :'o1')), 'payments_not_in_test_mode');
reset role;
select zz_eq('latched: that order is still paid, nothing refunded', public.zz_status(:'o1'), 'paid');

\echo ===== the latch is one-way, even for the table owner
select zz_eq('the latch cannot be cleared', zz_try($$update public.azal_payments_lock set locked = false, locked_at = null, reason = null$$), 'payments_lock_is_permanent');
select zz_eq('its reason cannot be rewritten', zz_try($$update public.azal_payments_lock set reason = 'oops'$$), 'payments_lock_is_permanent');
select zz_eq('the latched row cannot be deleted', zz_try($$delete from public.azal_payments_lock$$), 'payments_lock_is_permanent');
select zz_eq('switching mode off and back to test does not reopen test payments',
  zz_try($$update public.app_settings set value='off' where key='payments_mode'; update public.app_settings set value='test' where key='payments_mode'$$) || '/' || public.azal_test_payments_allowed()::text, 'ok/false');

\echo ===== re-applying 0022 keeps the latch
\ir ../../supabase/migrations/0022_test_payments_guard.sql
select zz_eq('0022 applied twice: still latched, same reason', (select locked::text || '|' || reason from public.azal_payments_lock), 'true|real_provider_event:stripe');
select zz_eq('0022 applied twice: still refused', public.azal_test_payments_allowed()::text, 'false');
