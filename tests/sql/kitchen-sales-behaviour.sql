-- 0047 kitchen sales by period: behaviour tests (Claude, 2026-12-07). Run on a FRESH db: the full chain, then 0047
-- again. Lines start PASS/FAIL. Synthetic data only (*@example.invalid). Pins: staff of the branch only; today / week /
-- month windows in Toronto time; net = collected minus refunds (same rule as the today summary); unpaid and other
-- branches never counted; the comparison span; top items skip removed lines; no customer data in the answer.
\set ON_ERROR_STOP 0
create or replace function public.zz_try(sql text) returns text language plpgsql as $$
begin execute sql; return 'ok'; exception when others then return coalesce(nullif(sqlerrm,''), sqlstate) || '|' || sqlstate; end $$;
create or replace function public.zz_eq(name text, got text, want text) returns text language sql as $$
select case when got = want or split_part(got,'|',1) = want or split_part(got,'|',2) = want then 'PASS  ' || name else 'FAIL  ' || name || '  (got ' || coalesce(got,'NULL') || ', want ' || want || ')' end $$;
create or replace function public.zz_val(sql text) returns text language plpgsql as $$
declare v text; begin execute sql into v; return v; exception when others then return coalesce(nullif(sqlerrm,''), sqlstate) || '|' || sqlstate; end $$;
grant execute on function public.zz_try(text), public.zz_eq(text,text,text), public.zz_val(text) to anon, authenticated;
create or replace function public.zz_as(p text) returns void language sql as $$ select set_config('request.jwt.claim.sub', coalesce(p, ''), false) $$;
grant execute on function public.zz_as(text) to anon, authenticated;

insert into public.branches(slug,name_en,name_fr,city,timezone,tax_rate_bps) values
 ('kstest','Ottawa','Ottawa','Ottawa','America/Toronto',1300), ('ksother','Other','Autre','Ottawa','America/Toronto',1300);
insert into public.branch_hours(branch_slug,weekday,opens_local,closes_local,closed)
 select b, d, '00:31','00:30', false from generate_series(0,6) d, unnest(array['kstest','ksother']) b;
insert into public.menu_items(id,slug,name_en,name_fr,name_ar,active) values
 ('00000000-0000-0000-0000-00000000e001','ks-mandi','Lamb Mandi','Mandi d''agneau','مندي لحم',true),
 ('00000000-0000-0000-0000-00000000e002','ks-fahsa','Fahsa','Fahsa','فحسة',true);
insert into public.branch_menu_items(branch_slug,menu_item_id,price_cents,available) values
 ('kstest','00000000-0000-0000-0000-00000000e001',2000,true), ('kstest','00000000-0000-0000-0000-00000000e002',1000,true),
 ('ksother','00000000-0000-0000-0000-00000000e001',2000,true);
insert into auth.users(id,email) values
 ('00000000-0000-0000-0000-0000000000e1','kscook@example.invalid'), ('00000000-0000-0000-0000-0000000000e2','ksmgr@example.invalid'),
 ('00000000-0000-0000-0000-0000000000e3','ksothercook@example.invalid'), ('00000000-0000-0000-0000-0000000000e4','ksguest@example.invalid');
insert into public.user_roles(user_id,role) values
 ('00000000-0000-0000-0000-0000000000e1','staff'), ('00000000-0000-0000-0000-0000000000e2','manager'), ('00000000-0000-0000-0000-0000000000e3','staff');
insert into public.staff_branch_access(user_id,branch_slug) values
 ('00000000-0000-0000-0000-0000000000e1','kstest'), ('00000000-0000-0000-0000-0000000000e2','kstest'), ('00000000-0000-0000-0000-0000000000e3','ksother');
update public.app_settings set value = 'test' where key = 'payments_mode';

create or replace function public.zz_new(p_branch text, p_key text, p_items jsonb, p_pay boolean default true) returns uuid language plpgsql as $$
declare v jsonb;
begin
  perform set_config('request.jwt.claim.sub', '', false);
  v := public.place_order(p_branch,p_items,null,null,p_key,'Amal','ks@example.invalid',0,'(343) 999-0101');
  if p_pay then perform public.pay_order_test((v->>'order_id')::uuid,'tok_test_ok','ks@example.invalid'); end if;
  return (v->>'order_id')::uuid;
end $$;
create or replace function public.zz_collect(p uuid, p_cook text default '00000000-0000-0000-0000-0000000000e1') returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', p_cook, false);
  perform public.staff_update_order(p,'accept'); perform public.staff_update_order(p,'ready'); perform public.staff_update_order(p,'hand_over');
  perform set_config('request.jwt.claim.sub', '', false);
end $$;
create or replace function public.zz_sales(p text) returns jsonb language plpgsql as $$
begin perform set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000000000e1',false); return public.azal_staff_sales('kstest', p); end $$;

-- A: 2 Mandi, collected. B: 1 Mandi + 3 Fahsa, collected then refunded $5. C: rejected. U: unpaid. W: placed, waiting.
-- O: other branch, collected. P: collected but moved to the same time last week / last month (comparison span).
select set_config('zz.a', public.zz_new('kstest','ks-key-sales-order-a','[{"menu_item_id":"00000000-0000-0000-0000-00000000e001","quantity":2}]')::text, false) \g /dev/null
select set_config('zz.b', public.zz_new('kstest','ks-key-sales-order-b','[{"menu_item_id":"00000000-0000-0000-0000-00000000e001","quantity":1},{"menu_item_id":"00000000-0000-0000-0000-00000000e002","quantity":3}]')::text, false) \g /dev/null
select set_config('zz.c', public.zz_new('kstest','ks-key-sales-order-c','[{"menu_item_id":"00000000-0000-0000-0000-00000000e002","quantity":9}]')::text, false) \g /dev/null
select set_config('zz.u', public.zz_new('kstest','ks-key-sales-order-u','[{"menu_item_id":"00000000-0000-0000-0000-00000000e001","quantity":5}]', false)::text, false) \g /dev/null
select set_config('zz.w', public.zz_new('kstest','ks-key-sales-order-w','[{"menu_item_id":"00000000-0000-0000-0000-00000000e001","quantity":1}]')::text, false) \g /dev/null
select set_config('zz.o', public.zz_new('ksother','ks-key-sales-order-o','[{"menu_item_id":"00000000-0000-0000-0000-00000000e001","quantity":4}]')::text, false) \g /dev/null
select set_config('zz.p', public.zz_new('kstest','ks-key-sales-order-p','[{"menu_item_id":"00000000-0000-0000-0000-00000000e002","quantity":2}]')::text, false) \g /dev/null
select public.zz_collect(current_setting('zz.a')::uuid);
select public.zz_collect(current_setting('zz.b')::uuid);
select public.zz_collect(current_setting('zz.p')::uuid);
select public.zz_collect(current_setting('zz.o')::uuid, '00000000-0000-0000-0000-0000000000e3');
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000000000e1',false) \g /dev/null
select public.staff_update_order(current_setting('zz.c')::uuid,'reject','Too busy');
select set_config('request.jwt.claim.sub','',false) \g /dev/null
-- Fixture-only moves (superuser, triggers off): a $5 refund on B, and P paid one week ago (same moment).
set session_replication_role = replica;
insert into public.payment_events(order_id,provider,provider_event_id,event_type,amount_cents) values (current_setting('zz.b')::uuid,'azal-test','ks-refund-b','refund_succeeded',500);
update public.orders set paid_at = paid_at - interval '7 days' where id = current_setting('zz.p')::uuid;
set session_replication_role = origin;
select set_config('zz.ta', (select total_cents::text from public.orders where id=current_setting('zz.a')::uuid), false) \g /dev/null
select set_config('zz.tb', (select total_cents::text from public.orders where id=current_setting('zz.b')::uuid), false) \g /dev/null
select set_config('zz.tp', (select total_cents::text from public.orders where id=current_setting('zz.p')::uuid), false) \g /dev/null

\echo ===== who may read it
set role anon;
select zz_eq('anon cannot read sales', zz_try($$select public.azal_staff_sales('kstest','today')$$), '42501');
reset role; set role authenticated;
select zz_as('00000000-0000-0000-0000-0000000000e4');
select zz_eq('a customer cannot read sales', zz_try($$select public.azal_staff_sales('kstest','today')$$), 'not_staff');
select zz_as('00000000-0000-0000-0000-0000000000e3');
select zz_eq('staff of another branch cannot read this branch', zz_try($$select public.azal_staff_sales('kstest','today')$$), 'not_staff');
select zz_as('00000000-0000-0000-0000-0000000000e1');
select zz_eq('a bad period is refused', zz_try($$select public.azal_staff_sales('kstest','year')$$), 'invalid_period');
select zz_eq('a null period is refused', zz_try($$select public.azal_staff_sales('kstest',null)$$), 'invalid_period');
select zz_eq('the branch cook reads today', zz_try($$select public.azal_staff_sales('kstest','today')$$), 'ok');
reset role;

\echo ===== today
select zz_eq('today: paid orders counted (A, B, C, W; not U, O or last week''s P)', zz_sales('today')->>'order_count', '4');
select zz_eq('today: collected A and B', zz_sales('today')->>'collected_count', '2');
select zz_eq('today: cancelled C', zz_sales('today')->>'cancelled_count', '1');
select zz_eq('today: net = A + B - $5 refund', zz_sales('today')->>'net_collected_cents', ((current_setting('zz.ta')::int + current_setting('zz.tb')::int - 500))::text);
select zz_eq('today: average ticket over collected orders', zz_sales('today')->>'avg_ticket_cents', round((current_setting('zz.ta')::int + current_setting('zz.tb')::int - 500) / 2.0)::text);
select zz_eq('today: same weekday last week = P', zz_sales('today')->>'prev_net_collected_cents', current_setting('zz.tp'));
select zz_eq('today: buckets by hour, all four orders in this hour', (select (zz_sales('today')->>'bucket') || ':' || (zz_sales('today')->'buckets'->0->>'k') || ':' || (zz_sales('today')->'buckets'->0->>'orders')), 'hour:' || date_part('hour', now() at time zone 'America/Toronto')::int || ':4');
select zz_eq('today: top item is Fahsa (3), then Lamb Mandi (3: 2 + 1), rejected C not counted', (select string_agg((t->>'en') || '=' || (t->>'qty'), ',') from jsonb_array_elements(zz_sales('today')->'top_items') t), 'Fahsa=3,Lamb Mandi=3');
select zz_eq('the answer carries no customer data', (zz_sales('today')::text ~* '(example\.invalid|Amal|343)')::text, 'false');

\echo ===== week and month
select zz_eq('week: starts on Monday', extract(isodow from (zz_sales('week')->>'from_date')::date)::text, '1');
select zz_eq('week: buckets by day', zz_sales('week')->>'bucket', 'day');
select zz_eq('month: starts on the 1st', extract(day from (zz_sales('month')->>'from_date')::date)::text, '1');
select zz_eq('month: includes today''s collected sales', ((zz_sales('month')->>'net_collected_cents')::int >= current_setting('zz.ta')::int + current_setting('zz.tb')::int - 500)::text, 'true');
select zz_eq('week: P (exactly 7 days ago) is in last week''s span, not this week', ((zz_sales('week')->>'prev_net_collected_cents')::int = current_setting('zz.tp')::int)::text, 'true');

\echo ===== removed items are not top items
set session_replication_role = replica;
update public.order_items set removed_at = now() where order_id = current_setting('zz.b')::uuid and item_name_en_snapshot = 'Fahsa';
set session_replication_role = origin;
select zz_eq('a removed line leaves the top items', (select string_agg((t->>'en') || '=' || (t->>'qty'), ',') from jsonb_array_elements(zz_sales('today')->'top_items') t), 'Lamb Mandi=3');
