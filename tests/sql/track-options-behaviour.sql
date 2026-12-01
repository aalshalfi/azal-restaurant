-- 0038 the order page shows size and extras: behaviour tests (Claude, 2026-12-01).
-- Run on a FRESH db: the full chain (which ends with 0038) then 0038 again. Without 0038 the options checks FAIL (pinned in run-suites.sh).
-- Output lines start with PASS/FAIL. Synthetic users only (*@example.invalid), no real money.
--
-- What these pin (live test 2026-12-01): the customer's confirmation and tracking page listed "1× Chicken Mandi"
-- without "Half" or "Sliced almonds" while the kitchen and the receipt showed them. azal_order_track() now returns,
-- per line, the options in three languages with their quantity; a dish without options gets an empty list.
\set ON_ERROR_STOP 0
create or replace function public.zz_try(sql text) returns text language plpgsql as $$
begin execute sql; return 'ok'; exception when others then return coalesce(nullif(sqlerrm,''), sqlstate) || '|' || sqlstate; end $$;
create or replace function public.zz_eq(name text, got text, want text) returns text language sql as $$
select case when got = want or split_part(got,'|',1) = want or split_part(got,'|',2) = want then 'PASS  ' || name else 'FAIL  ' || name || '  (got ' || coalesce(got,'NULL') || ', want ' || want || ')' end $$;
create or replace function public.zz_val(sql text) returns text language plpgsql as $$
declare v text; begin execute sql into v; return v; exception when others then return coalesce(nullif(sqlerrm,''), sqlstate) || '|' || sqlstate; end $$;
grant execute on function public.zz_try(text), public.zz_eq(text,text,text), public.zz_val(text) to anon, authenticated;

insert into public.branches(slug,name_en,name_fr,city,timezone,tax_rate_bps) values ('totest','Ottawa','Ottawa','Ottawa','America/Toronto',1300);
insert into public.branch_hours(branch_slug,weekday,opens_local,closes_local,closed) select 'totest', d, '00:31','00:30', false from generate_series(0,6) d;
insert into public.menu_items(id,slug,name_en,name_fr,name_ar,active) values
 ('00000000-0000-0000-0000-00000000a701','to-mandi','Chicken Mandi','Mandi au poulet','مندي دجاج',true),
 ('00000000-0000-0000-0000-00000000a702','to-chai','Adeni Chai','Thé adéni','شاي عدني',true);
insert into public.branch_menu_items(branch_slug,menu_item_id,price_cents,available) values
 ('totest','00000000-0000-0000-0000-00000000a701',1555,true), ('totest','00000000-0000-0000-0000-00000000a702',450,true);
insert into public.menu_item_option_groups(id,menu_item_id,name_en,name_fr,name_ar,required,min_select,max_select,sort_order) values
 ('00000000-0000-0000-0000-00000000a711','00000000-0000-0000-0000-00000000a701','Size','Taille','الحجم',true,1,1,10),
 ('00000000-0000-0000-0000-00000000a712','00000000-0000-0000-0000-00000000a701','Extras','Extras','إضافات',false,0,10,20);
insert into public.menu_item_options(id,group_id,name_en,name_fr,name_ar,max_quantity,active,sort_order) values
 ('00000000-0000-0000-0000-00000000a721','00000000-0000-0000-0000-00000000a711','Half','Moitié','نصف',1,true,10),
 ('00000000-0000-0000-0000-00000000a722','00000000-0000-0000-0000-00000000a712','Sliced almonds','Amandes','لوز',1,true,10),
 ('00000000-0000-0000-0000-00000000a723','00000000-0000-0000-0000-00000000a712','Extra Sahawiq','Sahawiq','سحاوق',10,true,20);
insert into public.branch_option_prices(branch_slug,option_id,price_delta_cents) values
 ('totest','00000000-0000-0000-0000-00000000a721',840), ('totest','00000000-0000-0000-0000-00000000a722',95), ('totest','00000000-0000-0000-0000-00000000a723',95);
update public.app_settings set value = 'test' where key = 'payments_mode';

select set_config('request.jwt.claim.sub', '', false) \g /dev/null
select set_config('zz.o', (public.place_order('totest', '[
  {"menu_item_id":"00000000-0000-0000-0000-00000000a701","quantity":1,"options":[
    {"option_id":"00000000-0000-0000-0000-00000000a721"},{"option_id":"00000000-0000-0000-0000-00000000a722"},
    {"option_id":"00000000-0000-0000-0000-00000000a723","quantity":2}]},
  {"menu_item_id":"00000000-0000-0000-0000-00000000a702","quantity":1}]'::jsonb,
  null, null, 'to-key-options-order-01', 'Amal', 'to@example.invalid', 0, '(343) 999-0101')->>'order_id'), false) \g /dev/null

\echo ===== a guest opens the order page: each dish with its choices
set role anon;
select zz_eq('the page opens with both dishes', zz_val(format($q$select jsonb_array_length(public.azal_order_track(%L,'to@example.invalid')->'items')::text$q$, current_setting('zz.o'))), '2');
select zz_eq('the Mandi line carries its size and extras',
  zz_val(format($q$select string_agg(o->>'name_en' || ' x' || (o->>'quantity'), ', ' order by o->>'name_en')
    from jsonb_array_elements(public.azal_order_track(%L,'to@example.invalid')->'items') i, jsonb_array_elements(i->'options') o
    where i->>'name_en' = 'Chicken Mandi'$q$, current_setting('zz.o'))), 'Extra Sahawiq x2, Half x1, Sliced almonds x1');
select zz_eq('… in Arabic and French too',
  zz_val(format($q$select string_agg(o->>'name_ar' || '/' || (o->>'name_fr'), ', ' order by o->>'name_en')
    from jsonb_array_elements(public.azal_order_track(%L,'to@example.invalid')->'items') i, jsonb_array_elements(i->'options') o
    where i->>'name_en' = 'Chicken Mandi'$q$, current_setting('zz.o'))), 'سحاوق/Sahawiq, نصف/Moitié, لوز/Amandes');
select zz_eq('a dish without choices has an empty list',
  zz_val(format($q$select (i->'options')::text from jsonb_array_elements(public.azal_order_track(%L,'to@example.invalid')->'items') i
    where i->>'name_en' = 'Adeni Chai'$q$, current_setting('zz.o'))), '[]');
select zz_eq('the page still needs the order''s email', zz_try(format($q$select public.azal_order_track(%L,'other@example.invalid')$q$, current_setting('zz.o'))), 'order_not_found');
reset role;
