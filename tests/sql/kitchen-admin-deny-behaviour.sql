-- 0048 behaviour (Claude, 2026-12-07; Request #44 remainder): the Kitchen's order actions refuse a Management-only
-- (Admin) identity; kitchen staff and branch managers keep them. Run on the full chain through 0048.
-- Fixtures copied from admin-scope-behaviour.sql (admin a0, staff aa at ottawa, staff ab at second, paid orders o1/o2).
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
insert into auth.users(id,email) values ('00000000-0000-0000-0000-0000000000d1','mgr@example.invalid') on conflict do nothing;
insert into public.user_roles(user_id,role) values ('00000000-0000-0000-0000-0000000000d1','manager') on conflict do nothing;
insert into public.staff_branch_access(user_id,branch_slug) values ('00000000-0000-0000-0000-0000000000d1','second') on conflict do nothing;
-- the owner's Admin also holds branch access (as on staging): still not a kitchen account
insert into public.staff_branch_access(user_id,branch_slug) values ('00000000-0000-0000-0000-0000000000a0','ottawa') on conflict do nothing;

\echo ===== Admin cannot act in the Kitchen
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000000000a0',false) \gset
set role authenticated;
select zz_eq('Admin cannot accept an order', public.zz_try(format('select public.staff_update_order(%L::uuid,%L)', :'o1'::jsonb->>'order_id','accept')), 'not_kitchen');
select zz_eq('Admin cannot reject an order', public.zz_try(format('select public.staff_update_order(%L::uuid,%L,%L)', :'o1'::jsonb->>'order_id','reject','x')), 'not_kitchen');
select zz_eq('Admin cannot pause the branch', public.zz_try($$select public.azal_branch_pause_orders('ottawa',15,'busy')$$), 'not_kitchen');
select zz_eq('Admin cannot set ready-by', public.zz_try(format('select public.azal_kitchen_set_ready_by(%L::uuid,20)', :'o1'::jsonb->>'order_id')), 'not_kitchen');
select zz_eq('Admin cannot propose a removal', public.zz_try(format('select public.azal_kitchen_propose_removal(%L::uuid,array[]::uuid[],20)', :'o1'::jsonb->>'order_id')), 'not_kitchen');
select zz_eq('the core functions are not callable directly', public.zz_try(format('select public.staff_update_order__core(%L::uuid,%L)', :'o1'::jsonb->>'order_id','accept')), '42501');
select zz_eq('the order is still new after the refusals', (select fulfilment_status from public.orders where id=(:'o1'::jsonb->>'order_id')::uuid), 'placed');
reset role;

\echo ===== the kitchen and the branch manager keep their actions
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000000000aa',false) \gset
set role authenticated;
select zz_eq('kitchen staff accepts at its branch', public.staff_update_order((:'o1'::jsonb->>'order_id')::uuid,'accept')->>'fulfilment_status', 'accepted');
select zz_eq('kitchen staff can pause its branch', coalesce(public.zz_try($$select public.azal_branch_pause_orders('ottawa',15,'busy')$$),'ok'), 'ok');
select zz_eq('kitchen staff still cannot work another branch', public.zz_try(format('select public.staff_update_order(%L::uuid,%L)', :'o2'::jsonb->>'order_id','accept')), 'not_staff');
reset role;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000000000d1',false) \gset
set role authenticated;
select zz_eq('the branch manager can still pause its branch', coalesce(public.zz_try($$select public.azal_branch_pause_orders('second',15,'busy')$$),'ok'), 'ok');
reset role;

\echo ===== Management keeps reading
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000000000a0',false) \gset
set role authenticated;
select zz_eq('Admin still reads orders in both branches', (select string_agg(branch_slug, ',' order by branch_slug) from public.orders), 'ottawa,second');
select zz_eq('the shared helper is unchanged (printing, reservations)', public.azal_staff_can_access('second')::text, 'true');
reset role;

\echo ===== the guard is still in front of every action (a later create-or-replace would drop it)
select zz_eq('every guarded action calls its core', (select count(*)::text from pg_proc p join pg_namespace n on n.oid=p.pronamespace
  where n.nspname='public' and p.proname in ('staff_update_order','azal_branch_pause_orders','azal_kitchen_set_ready_by','azal_kitchen_propose_removal')
    and p.prosrc like '%azal_kitchen_admin_only%' and p.prosrc like '%\_\_core(%'), '5');
