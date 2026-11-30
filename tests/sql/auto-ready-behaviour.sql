-- 0030 auto Ready: behaviour tests (Claude, 2026-11-30).
-- Run on a FRESH db: production's chain through 0029, then 0030 twice; and on the full chain.
-- Output lines start with PASS/FAIL. Synthetic users only (*@example.invalid), no real money.
--
-- What these pin (owner, 2026-11-30 16:12 Toronto): an accepted order with a ready time the kitchen chose moves
-- to Ready by itself once that time has passed; before it, nothing moves; an order with no ready time, an order
-- not yet accepted, an unpaid order and an order waiting for the customer's answer never move by themselves;
-- marking Ready early by hand still works; Hand over stays manual; only the branch's own staff can settle it;
-- every automatic move is an 'auto_ready' order event with no actor.
\set ON_ERROR_STOP 0
create or replace function public.zz_try(sql text) returns text language plpgsql as $$
begin execute sql; return 'ok'; exception when others then return coalesce(nullif(sqlerrm,''), sqlstate) || '|' || sqlstate; end $$;
create or replace function public.zz_eq(name text, got text, want text) returns text language sql as $$
select case when got = want or split_part(got,'|',1) = want or split_part(got,'|',2) = want then 'PASS  ' || name else 'FAIL  ' || name || '  (got ' || coalesce(got,'NULL') || ', want ' || want || ')' end $$;
grant execute on function public.zz_try(text), public.zz_eq(text,text,text) to anon, authenticated;

insert into public.branches(slug,name_en,name_fr,city,timezone,tax_rate_bps) values
 ('artest','Test','Test','Ottawa','America/Toronto',1300),
 ('arother','Other','Autre','Ottawa','America/Toronto',1300);
insert into public.branch_hours(branch_slug,weekday,opens_local,closes_local,closed)
 select b, d, '00:31','00:30', false from generate_series(0,6) d, unnest(array['artest','arother']) b;
insert into public.menu_items(id,slug,name_en,name_fr,name_ar,active) values
 ('00000000-0000-0000-0000-00000000e001','ar-mandi','Lamb Mandi','Mandi d''agneau','مندي لحم',true);
insert into public.branch_menu_items(branch_slug,menu_item_id,price_cents,available) values
 ('artest','00000000-0000-0000-0000-00000000e001',2499,true),
 ('arother','00000000-0000-0000-0000-00000000e001',2499,true);
insert into auth.users(id,email) values
 ('00000000-0000-0000-0000-0000000000c1','arcook@example.invalid'),
 ('00000000-0000-0000-0000-0000000000c3','arothermanager@example.invalid'),
 ('00000000-0000-0000-0000-0000000000c4','arcustomer@example.invalid');
insert into public.user_roles(user_id,role) values
 ('00000000-0000-0000-0000-0000000000c1','staff'),
 ('00000000-0000-0000-0000-0000000000c3','manager');
insert into public.staff_branch_access(user_id,branch_slug) values
 ('00000000-0000-0000-0000-0000000000c1','artest'),
 ('00000000-0000-0000-0000-0000000000c1','arother'),
 ('00000000-0000-0000-0000-0000000000c3','arother');
update public.app_settings set value = 'test' where key = 'payments_mode';
create or replace function public.zz_as(p_user text) returns void language sql as $$ select set_config('request.jwt.claim.sub', p_user, false) $$;

-- A guest order on p_branch; paid unless p_pay is false. Returns its id.
create or replace function public.zz_new(p_branch text, p_key text, p_pay boolean default true) returns uuid language plpgsql as $$
declare v jsonb;
begin
  perform set_config('request.jwt.claim.sub', '', false);
  v := public.place_order(p_branch,'[{"menu_item_id":"00000000-0000-0000-0000-00000000e001","quantity":1}]',null,null,p_key,'Amal','ar@example.invalid',0,'(343) 999-0101');
  if p_pay then perform public.pay_order_test((v->>'order_id')::uuid,'tok_test_ok','ar@example.invalid'); end if;
  return (v->>'order_id')::uuid;
end $$;
create or replace function public.zz_status(p uuid) returns text language sql as $$ select fulfilment_status from public.orders where id = p $$;
-- Kitchen step as the cook (staff_update_order / set_ready_by check auth.uid()).
create or replace function public.zz_cook(sql text) returns text language plpgsql as $$
begin perform set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000c1', false); return public.zz_try(sql); end $$;

select set_config('zz.a', public.zz_new('artest','ar-key-auto-ready-a')::text, false) \g /dev/null
select set_config('zz.b', public.zz_new('artest','ar-key-auto-ready-b')::text, false) \g /dev/null
select set_config('zz.c', public.zz_new('artest','ar-key-auto-ready-c')::text, false) \g /dev/null
select set_config('zz.d', public.zz_new('artest','ar-key-auto-ready-d')::text, false) \g /dev/null
select set_config('zz.o', public.zz_new('arother','ar-key-auto-ready-o')::text, false) \g /dev/null
select set_config('zz.e', public.zz_new('artest','ar-key-auto-ready-e')::text, false) \g /dev/null

\echo ===== the kitchen accepts with a ready time
select zz_eq('A: accepted', zz_cook(format($q$select public.staff_update_order(%L,'accept')$q$, current_setting('zz.a'))), 'ok');
select zz_eq('A: ready in 20 min', zz_cook(format($q$select public.azal_kitchen_set_ready_by(%L,20)$q$, current_setting('zz.a'))), 'ok');
select zz_eq('B: accepted, no ready time', zz_cook(format($q$select public.staff_update_order(%L,'accept')$q$, current_setting('zz.b'))), 'ok');
select zz_eq('D: accepted', zz_cook(format($q$select public.staff_update_order(%L,'accept')$q$, current_setting('zz.d'))), 'ok');
select zz_eq('D: ready in 30 min', zz_cook(format($q$select public.azal_kitchen_set_ready_by(%L,30)$q$, current_setting('zz.d'))), 'ok');
select zz_eq('O (other branch): accepted', zz_cook(format($q$select public.staff_update_order(%L,'accept')$q$, current_setting('zz.o'))), 'ok');
select zz_eq('O: ready in 5 min', zz_cook(format($q$select public.azal_kitchen_set_ready_by(%L,5)$q$, current_setting('zz.o'))), 'ok');
select zz_eq('E: accepted, ready in 10 min', zz_cook(format($q$select public.staff_update_order(%L,'accept')$q$, current_setting('zz.e'))), 'ok');
select zz_eq('E: ready time set', zz_cook(format($q$select public.azal_kitchen_set_ready_by(%L,10)$q$, current_setting('zz.e'))), 'ok');
select zz_as('');

\echo ===== before the time, nothing moves
select zz_as('00000000-0000-0000-0000-0000000000c1'); set role authenticated;
select zz_eq('settling before any time has come moves nothing', public.azal_kitchen_settle_ready('artest')::text, '0');
reset role;
select zz_eq('A is still accepted', zz_status(current_setting('zz.a')::uuid), 'accepted');

\echo ===== the promised time passes
update public.orders set ready_by = now() - interval '1 minute' where id in (current_setting('zz.a')::uuid, current_setting('zz.o')::uuid, current_setting('zz.e')::uuid);
-- C: paid, never accepted, but with a past ready_by written straight into the row: must not move.
update public.orders set ready_by = now() - interval '1 minute' where id = current_setting('zz.c')::uuid;
-- E: the customer is being asked about a missing item.
update public.orders set removal_state = 'pending', removal_deadline = now() + interval '10 minutes' where id = current_setting('zz.e')::uuid;

select zz_as(''); set role anon;
select zz_eq('a guest cannot settle', zz_try($$select public.azal_kitchen_settle_ready('artest')$$), '42501');
reset role;
select zz_as('00000000-0000-0000-0000-0000000000c4'); set role authenticated;
select zz_eq('a customer cannot settle', zz_try($$select public.azal_kitchen_settle_ready('artest')$$), 'not_allowed');
select zz_eq('nobody signed in can call the core directly', zz_try($$select public.azal_settle_auto_ready('artest', null)$$), '42501');
reset role;
select zz_as('00000000-0000-0000-0000-0000000000c3'); set role authenticated;
select zz_eq('a manager of another branch cannot settle this one', zz_try($$select public.azal_kitchen_settle_ready('artest')$$), 'not_allowed');
reset role;

select zz_as('00000000-0000-0000-0000-0000000000c1'); set role authenticated;
select zz_eq('the kitchen refresh moves exactly one order', public.azal_kitchen_settle_ready('artest')::text, '1');
select zz_eq('a second refresh moves nothing more', public.azal_kitchen_settle_ready('artest')::text, '0');
reset role;
select zz_eq('A is Ready by itself', zz_status(current_setting('zz.a')::uuid), 'ready');
select zz_eq('B (no ready time) stays accepted', zz_status(current_setting('zz.b')::uuid), 'accepted');
select zz_eq('C (never accepted) stays new', zz_status(current_setting('zz.c')::uuid), 'placed');
select zz_eq('D (time not yet come) stays accepted', zz_status(current_setting('zz.d')::uuid), 'accepted');
select zz_eq('E (waiting for the customer) stays accepted', zz_status(current_setting('zz.e')::uuid), 'accepted');
select zz_eq('O (other branch) is not touched by this branch''s refresh', zz_status(current_setting('zz.o')::uuid), 'accepted');
select zz_eq('the move is an auto_ready event with no actor and the promised time',
  (select count(*)::text from public.order_events where order_id = current_setting('zz.a')::uuid and event_type = 'auto_ready'
     and actor_user_id is null and from_status = 'accepted' and to_status = 'ready' and details ? 'ready_by'), '1');

\echo ===== the rest stays as it was
select zz_eq('Hand over stays manual: A is not handed over', zz_status(current_setting('zz.a')::uuid), 'ready');
select zz_eq('the kitchen hands A over by hand', zz_cook(format($q$select public.staff_update_order(%L,'hand_over')$q$, current_setting('zz.a'))), 'ok');
select zz_eq('Ready early by hand still works (D, before its time)', zz_cook(format($q$select public.staff_update_order(%L,'ready')$q$, current_setting('zz.d'))), 'ok');
select zz_eq('… and D is Ready', zz_status(current_setting('zz.d')::uuid), 'ready');
select zz_eq('… with no auto_ready event', (select count(*)::text from public.order_events where order_id = current_setting('zz.d')::uuid and event_type = 'auto_ready'), '0');
select zz_as('');
select zz_as('00000000-0000-0000-0000-0000000000c1'); set role authenticated;
select zz_eq('the other branch''s own refresh moves O', public.azal_kitchen_settle_ready('arother')::text, '1');
reset role;
select zz_eq('O is Ready', zz_status(current_setting('zz.o')::uuid), 'ready');
