-- 0022 applied to a database that is ALREADY live: it must latch at apply time. Run on a FRESH db with the
-- full chain EXCEPT 0022 (tests/sql/fresh-db.sh <db> 0002 ... 0021); this file applies 0022 itself.
\set ON_ERROR_STOP 0
create or replace function public.zz_eq(name text, got text, want text) returns text language sql as $$
select case when got = want then 'PASS  ' || name else 'FAIL  ' || name || '  (got ' || coalesce(got,'NULL') || ', want ' || want || ')' end $$;
insert into public.branches(slug,name_en,name_fr,city,timezone,tax_rate_bps) values ('paytest','Test','Test','Ottawa','America/Toronto',1300);
insert into public.branch_hours(branch_slug,weekday,opens_local,closes_local,closed) select 'paytest', d, '00:31','00:30', false from generate_series(0,6) d;
insert into public.menu_items(id,slug,name_en,name_fr,name_ar,active) values ('00000000-0000-0000-0000-00000000c001','pay-mandi','Lamb Mandi','Mandi','مندي',true);
insert into public.branch_menu_items(branch_slug,menu_item_id,price_cents,available) values ('paytest','00000000-0000-0000-0000-00000000c001',2499,true);
insert into auth.users(id,email) values ('00000000-0000-0000-0000-0000000000e1','paym1@example.invalid');
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000000000e1',false) \gset
select (public.place_order('paytest','[{"menu_item_id":"00000000-0000-0000-0000-00000000c001","quantity":1}]',null,null,'apply-key-0000000001'))->>'order_id' as o1 \gset
-- The live database already took a real payment, and someone left payments_mode at 'test'.
update public.app_settings set value = 'test' where key = 'payments_mode';
insert into public.payment_events(order_id,provider,provider_event_id,event_type,amount_cents) values (:'o1','stripe','evt_before_0022','payment_succeeded',2824);
\ir ../../supabase/migrations/0022_test_payments_guard.sql
select zz_eq('0022 on a live database latches at apply', (select locked::text || '|' || reason from public.azal_payments_lock), 'true|real_provider_event:at_0022');
select zz_eq('and test payments are refused from the first second', public.azal_test_payments_allowed()::text, 'false');
