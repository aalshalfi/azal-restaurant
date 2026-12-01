-- 0032 offers consent and "Order again": behaviour tests (Claude, 2026-11-30).
-- Run on a FRESH db: production's chain through 0031, then 0032 twice; and on the full chain.
-- Output lines start with PASS/FAIL. Synthetic users only (*@example.invalid), no real money.
--
-- What these pin (owner, 2026-11-30 18:20 Toronto): membership lets AZAL reach the customer again, but only with
-- their express consent (CASL): nobody starts opted in, only the member changes it, and every change is recorded.
-- "Order again" reads only the caller's own order, leaves out removed dishes and keeps the options of each unit.
\set ON_ERROR_STOP 0
create or replace function public.zz_try(sql text) returns text language plpgsql as $$
begin execute sql; return 'ok'; exception when others then return coalesce(nullif(sqlerrm,''), sqlstate) || '|' || sqlstate; end $$;
create or replace function public.zz_eq(name text, got text, want text) returns text language sql as $$
select case when got = want or split_part(got,'|',1) = want or split_part(got,'|',2) = want then 'PASS  ' || name else 'FAIL  ' || name || '  (got ' || coalesce(got,'NULL') || ', want ' || want || ')' end $$;
create or replace function public.zz_val(sql text) returns text language plpgsql as $$
declare v text; begin execute sql into v; return v; exception when others then return coalesce(nullif(sqlerrm,''), sqlstate) || '|' || sqlstate; end $$;
grant execute on function public.zz_try(text), public.zz_eq(text,text,text), public.zz_val(text) to anon, authenticated;
create or replace function public.zz_as(p_user text) returns void language sql as $$ select set_config('request.jwt.claim.sub', p_user, false) $$;

insert into public.branches(slug,name_en,name_fr,city,timezone,tax_rate_bps) values ('motest','Ottawa','Ottawa','Ottawa','America/Toronto',1300);
insert into public.branch_hours(branch_slug,weekday,opens_local,closes_local,closed) select 'motest', d, '00:31','00:30', false from generate_series(0,6) d;
insert into public.menu_items(id,slug,name_en,name_fr,name_ar,active) values
 ('00000000-0000-0000-0000-00000000a501','mo-mandi','Lamb Mandi','Mandi d''agneau','مندي لحم',true),
 ('00000000-0000-0000-0000-00000000a502','mo-chai','Adeni Chai','Thé adéni','شاي عدني',true);
insert into public.branch_menu_items(branch_slug,menu_item_id,price_cents,available) values
 ('motest','00000000-0000-0000-0000-00000000a501',2499,true), ('motest','00000000-0000-0000-0000-00000000a502',399,true);
insert into auth.users(id,email,raw_user_meta_data) values
 ('00000000-0000-0000-0000-0000000005e1','moamal@example.invalid','{"display_name":"Amal","phone":"(343) 999-0151"}'),
 ('00000000-0000-0000-0000-0000000005e2','monophone@example.invalid','{"display_name":"Sami"}'),
 ('00000000-0000-0000-0000-0000000005e3','mostranger@example.invalid','{"display_name":"Other","phone":"(343) 999-0153"}');
update public.app_settings set value = 'test' where key = 'payments_mode';
select zz_as('00000000-0000-0000-0000-0000000005e1') \g /dev/null
select set_config('zz.o', (public.place_order('motest', '[{"menu_item_id":"00000000-0000-0000-0000-00000000a501","quantity":2},{"menu_item_id":"00000000-0000-0000-0000-00000000a502","quantity":1}]'::jsonb, null, null, 'mo-key-member-order-0001', null, null, 0, '(343) 999-0151')->>'order_id'), false) \g /dev/null
select zz_as('') \g /dev/null

\echo ===== offers: nobody starts opted in
select zz_eq('a new member has email offers off', zz_val($q$select offers_email::text from public.profiles where id = '00000000-0000-0000-0000-0000000005e1'$q$), 'false');
select zz_eq('… and text offers off', zz_val($q$select offers_sms::text from public.profiles where id = '00000000-0000-0000-0000-0000000005e1'$q$), 'false');
select zz_eq('… and no consent on record', zz_val($q$select count(*)::text from public.marketing_consent_events$q$), '0');

\echo ===== only the member changes it, through the function
select zz_as('00000000-0000-0000-0000-0000000005e1'); set role authenticated;
select zz_eq('the member cannot set the column directly', zz_try($q$update public.profiles set offers_email = true where id = '00000000-0000-0000-0000-0000000005e1'$q$), '42501');
select zz_eq('the member cannot write the record directly', zz_try($q$insert into public.marketing_consent_events(user_id,channel,granted,source) values ('00000000-0000-0000-0000-0000000005e1','email',true,'profile')$q$), '42501');
select zz_eq('the member cannot read the record', zz_val($q$select count(*)::text from public.marketing_consent_events$q$), '0');
select zz_eq('ticking the box after the order turns both on', zz_val($q$select public.azal_set_offers(true, true, 'join_after_order')::text$q$), '{"offers_sms": true, "offers_email": true}');
select zz_eq('the same answer again changes nothing', zz_val($q$select public.azal_set_offers(true, true, 'join_after_order')::text$q$), '{"offers_sms": true, "offers_email": true}');
select zz_eq('turning text off from the profile', zz_val($q$select public.azal_set_offers(null, false, 'profile')->>'offers_sms'$q$), 'false');
select zz_eq('… leaves email on', zz_val($q$select offers_email::text from public.profiles where id = '00000000-0000-0000-0000-0000000005e1'$q$), 'true');
select zz_eq('an unknown source is refused', zz_try($q$select public.azal_set_offers(true, null, 'import')$q$), 'invalid_source');
reset role;
select zz_eq('three changes are on record (email on, text on, text off)', zz_val($q$select string_agg(channel || ':' || granted || ':' || source, ',' order by id) from public.marketing_consent_events$q$), 'email:true:join_after_order,sms:true:join_after_order,sms:false:profile');
select zz_eq('… each with the address it covered', zz_val($q$select string_agg(address, ',' order by id) from public.marketing_consent_events$q$), 'moamal@example.invalid,+13439990151,+13439990151');
select zz_eq('… and when', zz_val($q$select bool_and(created_at is not null)::text from public.marketing_consent_events$q$), 'true');

select zz_as('00000000-0000-0000-0000-0000000005e2'); set role authenticated;
select zz_eq('text offers need a mobile number', zz_try($q$select public.azal_set_offers(null, true, 'profile')$q$), 'no_phone');
select zz_eq('… email offers do not', zz_val($q$select public.azal_set_offers(true, null, 'profile')->>'offers_email'$q$), 'true');
reset role;
select zz_eq('another member''s consent is untouched', zz_val($q$select (select offers_email::text || offers_sms::text from public.profiles where id = '00000000-0000-0000-0000-0000000005e1')$q$), 'truefalse');
select zz_as(''); set role anon;
select zz_eq('a visitor cannot set offers', zz_try($q$select public.azal_set_offers(true, true, 'profile')$q$), '42501');
reset role;

\echo ===== order again: only from your own order
select zz_as('00000000-0000-0000-0000-0000000005e1'); set role authenticated;
select zz_eq('the member gets both dishes of their order', zz_val(format($q$select jsonb_array_length(public.azal_reorder_lines(%L))::text$q$, current_setting('zz.o'))), '2');
select zz_eq('… with the quantity', zz_val(format($q$select (select e->>'quantity' from jsonb_array_elements(public.azal_reorder_lines(%L)) e where e->>'name_en' = 'Lamb Mandi')$q$, current_setting('zz.o'))), '2');
select zz_eq('… and the dish id', zz_val(format($q$select (select e->>'menu_item_id' from jsonb_array_elements(public.azal_reorder_lines(%L)) e where e->>'name_en' = 'Adeni Chai')$q$, current_setting('zz.o'))), '00000000-0000-0000-0000-00000000a502');
select zz_eq('… and no prices (today''s menu prices it)', zz_val(format($q$select (public.azal_reorder_lines(%L)::text like '%%cents%%')::text$q$, current_setting('zz.o'))), 'false');
reset role;
select zz_as('00000000-0000-0000-0000-0000000005e3'); set role authenticated;
select zz_eq('another member cannot read it', zz_try(format($q$select public.azal_reorder_lines(%L)$q$, current_setting('zz.o'))), 'order_not_found');
reset role;
select zz_as(''); set role anon;
select zz_eq('a visitor cannot call it', zz_try(format($q$select public.azal_reorder_lines(%L)$q$, current_setting('zz.o'))), '42501');
reset role;

\echo ===== order again: options kept, removed dishes left out
do $$ begin
  if exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'order_item_options' and column_name = 'option_id') then
    insert into public.menu_item_option_groups(id,menu_item_id,name_en,name_fr,required,min_select,max_select) values ('00000000-0000-0000-0000-00000000a5b1','00000000-0000-0000-0000-00000000a501','Size','Taille',true,1,1);
    insert into public.menu_item_options(id,group_id,name_en,name_fr) values ('00000000-0000-0000-0000-00000000a5c1','00000000-0000-0000-0000-00000000a5b1','Half','Moitié');
    execute $i$insert into public.order_item_options(order_item_id, option_id, option_name_en_snapshot, option_name_fr_snapshot, quantity, unit_delta_cents, line_delta_cents)
      select id, '00000000-0000-0000-0000-00000000a5c1', 'Half', 'Moitié', 1, 0, 0 from public.order_items where order_id = current_setting('zz.o')::uuid and item_name_en_snapshot = 'Lamb Mandi'$i$;
  end if;
end $$;
select zz_as('00000000-0000-0000-0000-0000000005e1'); set role authenticated;
select zz_eq('the Mandi comes back with its Half (where options exist)', zz_val(format($q$select coalesce((select e->'options'->0->>'option_id' from jsonb_array_elements(public.azal_reorder_lines(%L)) e where e->>'name_en' = 'Lamb Mandi'), 'none')$q$, current_setting('zz.o'))),
  (select case when exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'order_item_options' and column_name = 'option_id') then '00000000-0000-0000-0000-00000000a5c1' else 'none' end));
select zz_eq('the Chai has no options', zz_val(format($q$select (select jsonb_array_length(e->'options')::text from jsonb_array_elements(public.azal_reorder_lines(%L)) e where e->>'name_en' = 'Adeni Chai')$q$, current_setting('zz.o'))), '0');
reset role;
update public.order_items set removed_at = now() where order_id = current_setting('zz.o')::uuid and item_name_en_snapshot = 'Adeni Chai';
select zz_as('00000000-0000-0000-0000-0000000005e1'); set role authenticated;
select zz_eq('a dish taken out of the order (0029) is not ordered again', zz_val(format($q$select string_agg(e->>'name_en', ',') from jsonb_array_elements(public.azal_reorder_lines(%L)) e$q$, current_setting('zz.o'))), 'Lamb Mandi');
reset role;
