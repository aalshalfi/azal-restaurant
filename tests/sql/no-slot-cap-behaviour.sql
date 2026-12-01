-- 0040 no limit on orders per pickup time: behaviour tests (Claude, 2026-12-01).
-- Run on a FRESH db: the full chain (which ends with 0040) then 0040 again. Without 0040 the 7th order FAILS with
-- slot_full (pinned in run-suites.sh). Output lines start with PASS/FAIL. Synthetic users only, no real money.
-- What these pin (owner, 2026-12-01 12:05 Toronto, «بدون عدد محدد»): any number of orders may share one pickup time.
\set ON_ERROR_STOP 0
create or replace function public.zz_try(sql text) returns text language plpgsql as $$
begin execute sql; return 'ok'; exception when others then return coalesce(nullif(sqlerrm,''), sqlstate) || '|' || sqlstate; end $$;
create or replace function public.zz_eq(name text, got text, want text) returns text language sql as $$
select case when got = want or split_part(got,'|',1) = want or split_part(got,'|',2) = want then 'PASS  ' || name else 'FAIL  ' || name || '  (got ' || coalesce(got,'NULL') || ', want ' || want || ')' end $$;

insert into public.branches(slug,name_en,name_fr,city,timezone,tax_rate_bps) values ('nctest','Ottawa','Ottawa','Ottawa','America/Toronto',1300);
insert into public.branch_hours(branch_slug,weekday,opens_local,closes_local,closed) select 'nctest', d, '00:31','00:30', false from generate_series(0,6) d;
insert into public.menu_items(id,slug,name_en,name_fr,name_ar,active) values ('00000000-0000-0000-0000-00000000b801','nc-chai','Adeni Chai','Thé adéni','شاي عدني',true);
insert into public.branch_menu_items(branch_slug,menu_item_id,price_cents,available) values ('nctest','00000000-0000-0000-0000-00000000b801',475,true);
update public.app_settings set value = 'test' where key = 'payments_mode';
select set_config('request.jwt.claim.sub', '', false) \g /dev/null

create or replace function public.zz_order(n integer) returns text language plpgsql as $$
declare v jsonb; begin
  v := public.place_order('nctest', '[{"menu_item_id":"00000000-0000-0000-0000-00000000b801","quantity":1}]'::jsonb,
         ((current_date + 1) + time '12:00') at time zone 'America/Toronto', null, 'nc-key-slot-order-' || lpad(n::text, 4, '0'),
         'Amal', 'nc' || n || '@example.invalid', 0, '(343) 999-0101');
  perform public.pay_order_test((v->>'order_id')::uuid, 'tok_test_ok', 'nc' || n || '@example.invalid');
  return 'ok';
exception when others then return coalesce(nullif(sqlerrm,''), sqlstate) || '|' || sqlstate; end $$;

\echo ===== ten paid orders for the same pickup time tomorrow at noon
select zz_eq('orders 1 to 6 are taken', (select string_agg(public.zz_order(n), ',') from generate_series(1,6) n), 'ok,ok,ok,ok,ok,ok');
select zz_eq('the 7th order in that slot is taken too (no cap)', public.zz_order(7), 'ok');
select zz_eq('orders 8 to 10 are taken', (select string_agg(public.zz_order(n), ',') from generate_series(8,10) n), 'ok,ok,ok');
select zz_eq('all ten share one pickup slot and are paid',
  (select count(*)::text from public.orders where branch_slug = 'nctest' and payment_status = 'paid' and pickup_slot = ((current_date + 1) + time '12:00') at time zone 'America/Toronto'), '10');
select zz_eq('a retry with the same key still replays the same order (idempotency kept)',
  (select (public.place_order('nctest', '[{"menu_item_id":"00000000-0000-0000-0000-00000000b801","quantity":1}]'::jsonb,
     ((current_date + 1) + time '12:00') at time zone 'America/Toronto', null, 'nc-key-slot-order-0001', 'Amal', 'nc1@example.invalid', 0, '(343) 999-0101')->>'order_id')
     = (select id::text from public.orders where idempotency_key = 'nc-key-slot-order-0001'))::text, 'true');
select zz_eq('a pickup time in the past is still refused (the other time checks are untouched)',
  (public.zz_try($q$select public.place_order('nctest', '[{"menu_item_id":"00000000-0000-0000-0000-00000000b801","quantity":1}]'::jsonb, now() - interval '1 day', null, 'nc-key-slot-order-past1', 'Amal', 'ncx@example.invalid', 0, '(343) 999-0101')$q$) <> 'ok')::text, 'true');
