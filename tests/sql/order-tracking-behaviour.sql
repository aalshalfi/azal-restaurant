-- 0031 order tracking: behaviour tests (Claude, 2026-11-30).
-- Run on a FRESH db: production's chain through 0030, then 0031 twice; and on the full chain.
-- Output lines start with PASS/FAIL. Synthetic users only (*@example.invalid), no real money.
--
-- What these pin (owner, 2026-11-30 16:07 Toronto): a customer, member or guest, can follow the order and see its
-- details without an account; the link opens that order only; nobody else can read it; the view settles a passed
-- ready time (0030) so the customer sees Ready when the kitchen does; the removal choice (0029) works through the
-- tracking link too.
\set ON_ERROR_STOP 0
create or replace function public.zz_try(sql text) returns text language plpgsql as $$
begin execute sql; return 'ok'; exception when others then return coalesce(nullif(sqlerrm,''), sqlstate) || '|' || sqlstate; end $$;
create or replace function public.zz_eq(name text, got text, want text) returns text language sql as $$
select case when got = want or split_part(got,'|',1) = want or split_part(got,'|',2) = want then 'PASS  ' || name else 'FAIL  ' || name || '  (got ' || coalesce(got,'NULL') || ', want ' || want || ')' end $$;
create or replace function public.zz_val(sql text) returns text language plpgsql as $$
declare v text; begin execute sql into v; return v; exception when others then return coalesce(nullif(sqlerrm,''), sqlstate) || '|' || sqlstate; end $$;
grant execute on function public.zz_try(text), public.zz_eq(text,text,text), public.zz_val(text) to anon, authenticated;

insert into public.branches(slug,name_en,name_fr,city,timezone,tax_rate_bps) values ('tktest','Ottawa','Ottawa','Ottawa','America/Toronto',1300);
insert into public.branch_hours(branch_slug,weekday,opens_local,closes_local,closed) select 'tktest', d, '00:31','00:30', false from generate_series(0,6) d;
insert into public.menu_items(id,slug,name_en,name_fr,name_ar,active) values
 ('00000000-0000-0000-0000-00000000f001','tk-mandi','Lamb Mandi','Mandi d''agneau','مندي لحم',true),
 ('00000000-0000-0000-0000-00000000f002','tk-chai','Adeni Chai','Thé adéni','شاي عدني',true);
insert into public.branch_menu_items(branch_slug,menu_item_id,price_cents,available) values
 ('tktest','00000000-0000-0000-0000-00000000f001',2499,true), ('tktest','00000000-0000-0000-0000-00000000f002',399,true);
insert into auth.users(id,email) values
 ('00000000-0000-0000-0000-0000000000d1','tkcook@example.invalid'),
 ('00000000-0000-0000-0000-0000000000d2','tkmember@example.invalid'),
 ('00000000-0000-0000-0000-0000000000d3','tkstranger@example.invalid');
insert into public.user_roles(user_id,role) values ('00000000-0000-0000-0000-0000000000d1','staff');
insert into public.staff_branch_access(user_id,branch_slug) values ('00000000-0000-0000-0000-0000000000d1','tktest');
update public.app_settings set value = 'test' where key = 'payments_mode';
create or replace function public.zz_as(p_user text) returns void language sql as $$ select set_config('request.jwt.claim.sub', p_user, false) $$;
create or replace function public.zz_cook(sql text) returns text language plpgsql as $$
begin perform set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000d1', false); return public.zz_try(sql); end $$;
create or replace function public.zz_guest(p_key text, p_items text) returns uuid language plpgsql as $$
declare v jsonb; begin
  perform set_config('request.jwt.claim.sub', '', false);
  v := public.place_order('tktest', p_items::jsonb, null, null, p_key, 'Amal', 'tk@example.invalid', 0, '(343) 999-0101');
  perform public.pay_order_test((v->>'order_id')::uuid, 'tok_test_ok', 'tk@example.invalid');
  return (v->>'order_id')::uuid; end $$;
create or replace function public.zz_member(p_key text) returns uuid language plpgsql as $$
declare v jsonb; begin
  perform set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000d2', false);
  v := public.place_order('tktest', '[{"menu_item_id":"00000000-0000-0000-0000-00000000f002","quantity":1}]'::jsonb, null, null, p_key, null, null, 0, '(343) 999-0102');
  perform public.pay_order_test((v->>'order_id')::uuid, 'tok_test_ok', null);
  return (v->>'order_id')::uuid; end $$;

select set_config('zz.g', public.zz_guest('tk-key-guest-order-0001', '[{"menu_item_id":"00000000-0000-0000-0000-00000000f001","quantity":1},{"menu_item_id":"00000000-0000-0000-0000-00000000f002","quantity":1}]')::text, false) \g /dev/null
select set_config('zz.m', public.zz_member('tk-key-member-order-001')::text, false) \g /dev/null
select zz_as('');

\echo ===== a guest, right after paying (the tab knows the order email)
set role anon;
select zz_eq('no secret: the order is not found', zz_try(format($q$select public.azal_order_track(%L)$q$, current_setting('zz.g'))), 'order_not_found');
select zz_eq('a wrong email: not found', zz_try(format($q$select public.azal_order_track(%L,'other@example.invalid')$q$, current_setting('zz.g'))), 'order_not_found');
select zz_eq('a made-up 64-character secret: not found', zz_try(format($q$select public.azal_order_track(%L,%L)$q$, current_setting('zz.g'), repeat('a',64))), 'order_not_found');
select zz_eq('the order''s email opens it: status new', zz_val(format($q$select public.azal_order_track(%L,'TK@example.invalid ')->>'status'$q$, current_setting('zz.g'))), 'placed');
select zz_eq('… it is paid', zz_val(format($q$select public.azal_order_track(%L,'tk@example.invalid')->>'payment_status'$q$, current_setting('zz.g'))), 'paid');
select zz_eq('… with both items', zz_val(format($q$select jsonb_array_length(public.azal_order_track(%L,'tk@example.invalid')->'items')::text$q$, current_setting('zz.g'))), '2');
select zz_eq('… the pickup code', zz_val(format($q$select (public.azal_order_track(%L,'tk@example.invalid')->>'order_code' is not null)::text$q$, current_setting('zz.g'))), 'true');
select zz_eq('… the branch name', zz_val(format($q$select public.azal_order_track(%L,'tk@example.invalid')->>'branch_en'$q$, current_setting('zz.g'))), 'Ottawa');
select zz_eq('… and a total', zz_val(format($q$select (public.azal_order_track(%L,'tk@example.invalid')->>'total_cents')::int > 2800$q$, current_setting('zz.g'))), 'true');
select zz_eq('the guest gets a link to keep', zz_val(format($q$select (public.azal_order_track_link(%L,'tk@example.invalid')->>'path' like 'order.html?o=%%&t=%%')::text$q$, current_setting('zz.g'))), 'true');
select set_config('zz.t', split_part(public.azal_order_track_link(current_setting('zz.g')::uuid,'tk@example.invalid')->>'path', '&t=', 2), false) \g /dev/null
select zz_eq('asking again gives the same link', zz_val(format($q$select split_part(public.azal_order_track_link(%L,'tk@example.invalid')->>'path','&t=',2)$q$, current_setting('zz.g'))), current_setting('zz.t'));
select zz_eq('the link alone opens the order (no account, no email)', zz_val(format($q$select public.azal_order_track(%L,%L)->>'status'$q$, current_setting('zz.g'), current_setting('zz.t'))), 'placed');
select zz_eq('the link opens that order only', zz_try(format($q$select public.azal_order_track(%L,%L)$q$, current_setting('zz.m'), current_setting('zz.t'))), 'order_not_found');
select zz_eq('a link cannot be had without the email', zz_try(format($q$select public.azal_order_track_link(%L)$q$, current_setting('zz.g'))), 'order_not_found');
select zz_eq('a guest cannot read the orders table for the secret', zz_try($q$select count(*) from public.orders where track_token is not null$q$), '42501');
select zz_eq('nobody signed in, a member''s order: not found (the NULL hole in 0029''s check)', zz_try(format($q$select public.azal_order_track(%L)$q$, current_setting('zz.m'))), 'order_not_found');
select zz_eq('… and the removal view refuses it too', zz_try(format($q$select public.azal_order_removal(%L)$q$, current_setting('zz.m'))), 'order_not_found');
select zz_eq('the check itself is not callable', zz_try($q$select public.azal_order_may_view(null::public.orders, 'x')$q$), '42501');
reset role;

\echo ===== a member
select zz_as('00000000-0000-0000-0000-0000000000d2'); set role authenticated;
select zz_eq('the member opens their own order with no secret', zz_val(format($q$select public.azal_order_track(%L)->>'status'$q$, current_setting('zz.m'))), 'placed');
select zz_eq('the guest''s order is not theirs', zz_try(format($q$select public.azal_order_track(%L)$q$, current_setting('zz.g'))), 'order_not_found');
reset role;
select zz_as('00000000-0000-0000-0000-0000000000d3'); set role authenticated;
select zz_eq('another member cannot open it', zz_try(format($q$select public.azal_order_track(%L)$q$, current_setting('zz.m'))), 'order_not_found');
select zz_eq('… nor by naming the member''s email', zz_try(format($q$select public.azal_order_track(%L,'tkmember@example.invalid')$q$, current_setting('zz.m'))), 'order_not_found');
reset role;

\echo ===== the removal choice through the tracking link (0029)
select zz_eq('the kitchen marks the Chai missing', zz_cook(format($q$select public.azal_kitchen_propose_removal(%L, array(select id from public.order_items where order_id = %L and item_name_en_snapshot = 'Adeni Chai'))$q$, current_setting('zz.g'), current_setting('zz.g'))), 'ok');
select zz_as(''); set role anon;
select zz_eq('the tracking view says a choice is waiting', zz_val(format($q$select public.azal_order_track(%L,%L)->>'removal_state'$q$, current_setting('zz.g'), current_setting('zz.t'))), 'pending');
select zz_eq('… and marks the missing item', zz_val(format($q$select (select count(*) from jsonb_array_elements(public.azal_order_track(%L,%L)->'items') e where (e->>'missing')::boolean)::text$q$, current_setting('zz.g'), current_setting('zz.t'))), '1');
select zz_eq('the choice card opens with the tracking link', zz_val(format($q$select public.azal_order_removal(%L,%L)->>'state'$q$, current_setting('zz.g'), current_setting('zz.t'))), 'pending');
select zz_eq('the customer continues with the tracking link', zz_try(format($q$select public.azal_order_removal_answer(%L,true,%L)$q$, current_setting('zz.g'), current_setting('zz.t'))), 'ok');
select zz_eq('the view shows the Chai taken out', zz_val(format($q$select (select count(*) from jsonb_array_elements(public.azal_order_track(%L,%L)->'items') e where (e->>'removed')::boolean)::text$q$, current_setting('zz.g'), current_setting('zz.t'))), '1');
reset role;

\echo ===== cooking, then Ready by itself at the promised time (0030)
select zz_eq('the kitchen accepts the guest order', zz_val(format($q$select public.azal_order_track(%L,%L)->>'status'$q$, current_setting('zz.g'), current_setting('zz.t'))), 'accepted');
select zz_eq('… accepted_at is shown', zz_val(format($q$select (public.azal_order_track(%L,%L)->>'accepted_at' is not null)::text$q$, current_setting('zz.g'), current_setting('zz.t'))), 'true');
select zz_eq('… with the ready time', zz_val(format($q$select (public.azal_order_track(%L,%L)->>'ready_by' is not null)::text$q$, current_setting('zz.g'), current_setting('zz.t'))), 'true');
update public.orders set ready_by = now() - interval '1 minute' where id = current_setting('zz.g')::uuid;
select zz_as(''); set role anon;
select zz_eq('once the time passes the customer sees Ready, even with the kitchen screen closed', zz_val(format($q$select public.azal_order_track(%L,%L)->>'status'$q$, current_setting('zz.g'), current_setting('zz.t'))), 'ready');
select zz_eq('… with the time it became ready', zz_val(format($q$select (public.azal_order_track(%L,%L)->>'ready_at' is not null)::text$q$, current_setting('zz.g'), current_setting('zz.t'))), 'true');
reset role;
select zz_eq('the kitchen hands it over', zz_cook(format($q$select public.staff_update_order(%L,'hand_over')$q$, current_setting('zz.g'))), 'ok');
select zz_as(''); set role anon;
select zz_eq('the view says when it was picked up', zz_val(format($q$select (public.azal_order_track(%L,%L)->>'handed_over_at' is not null)::text$q$, current_setting('zz.g'), current_setting('zz.t'))), 'true');
reset role;
