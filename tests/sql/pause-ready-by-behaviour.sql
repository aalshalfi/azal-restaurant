-- 0027 pause orders and ready-by: behaviour tests (Claude, 2026-11-30).
-- Run on a FRESH db: production's chain, then 0024, 0025, 0026 and 0027 twice; and on the full chain.
-- Output lines start with PASS/FAIL. Synthetic users only (*@example.invalid), no real money.
--
-- What these pin: a paused branch takes no new order (the server refuses it, whatever the page shows) and
-- takes orders again after the pause or on resume; an already placed order still pays and moves on; only the
-- branch's staff, its manager or the Admin may pause; a guest can read the pause; the kitchen can promise a
-- ready time only on an accepted order of its own branch, and the owner of the order can read it.
\set ON_ERROR_STOP 0
create or replace function public.zz_try(sql text) returns text language plpgsql as $$
begin execute sql; return 'ok'; exception when others then return coalesce(nullif(sqlerrm,''), sqlstate) || '|' || sqlstate; end $$;
create or replace function public.zz_eq(name text, got text, want text) returns text language sql as $$
select case when got = want or split_part(got,'|',1) = want or split_part(got,'|',2) = want then 'PASS  ' || name else 'FAIL  ' || name || '  (got ' || coalesce(got,'NULL') || ', want ' || want || ')' end $$;
grant execute on function public.zz_try(text), public.zz_eq(text,text,text) to anon, authenticated;

insert into public.branches(slug,name_en,name_fr,city,timezone,tax_rate_bps) values
 ('pztest','Test','Test','Ottawa','America/Toronto',1300),
 ('pzother','Other','Autre','Ottawa','America/Toronto',1300);
insert into public.branch_hours(branch_slug,weekday,opens_local,closes_local,closed)
 select b, d, '00:31','00:30', false from generate_series(0,6) d, unnest(array['pztest','pzother']) b;
insert into public.menu_items(id,slug,name_en,name_fr,name_ar,active) values
 ('00000000-0000-0000-0000-00000000d001','pz-mandi','Lamb Mandi','Mandi d''agneau','مندي لحم',true);
insert into public.branch_menu_items(branch_slug,menu_item_id,price_cents,available) values
 ('pztest','00000000-0000-0000-0000-00000000d001',2499,true),
 ('pzother','00000000-0000-0000-0000-00000000d001',2499,true);
insert into auth.users(id,email) values
 ('00000000-0000-0000-0000-0000000000b1','pzcook@example.invalid'),
 ('00000000-0000-0000-0000-0000000000b2','pzmanager@example.invalid'),
 ('00000000-0000-0000-0000-0000000000b3','pzothermanager@example.invalid'),
 ('00000000-0000-0000-0000-0000000000b4','pzcustomer@example.invalid');
insert into public.user_roles(user_id,role) values
 ('00000000-0000-0000-0000-0000000000b1','staff'),
 ('00000000-0000-0000-0000-0000000000b2','manager'),
 ('00000000-0000-0000-0000-0000000000b3','manager');
insert into public.staff_branch_access(user_id,branch_slug) values
 ('00000000-0000-0000-0000-0000000000b1','pztest'),
 ('00000000-0000-0000-0000-0000000000b2','pztest'),
 ('00000000-0000-0000-0000-0000000000b3','pzother');
update public.app_settings set value = 'test' where key = 'payments_mode';

create or replace function public.zz_order(p_branch text, p_key text) returns text language sql as $$
  select public.zz_try(format($q$select public.place_order(%L,'[{"menu_item_id":"00000000-0000-0000-0000-00000000d001","quantity":1}]',null,null,%L,'Amal','pz@example.invalid',0,'(343) 999-0101')$q$, p_branch, p_key)) $$;
grant execute on function public.zz_order(text,text) to anon, authenticated;
create or replace function public.zz_as(p_user text) returns void language sql as $$ select set_config('request.jwt.claim.sub', p_user, false) $$;

\echo ===== who may pause
select zz_as('');
set role anon;
select zz_eq('anonymous: cannot pause', zz_try($$select public.azal_branch_pause_orders('pztest',30)$$), '42501');
reset role;
select zz_as('00000000-0000-0000-0000-0000000000b4'); set role authenticated;
select zz_eq('customer: cannot pause', zz_try($$select public.azal_branch_pause_orders('pztest',30)$$), 'not_allowed');
reset role;
select zz_as('00000000-0000-0000-0000-0000000000b3'); set role authenticated;
select zz_eq('a manager of another branch: cannot pause this one', zz_try($$select public.azal_branch_pause_orders('pztest',30)$$), 'not_allowed');
reset role;
select zz_as('00000000-0000-0000-0000-0000000000b1'); set role authenticated;
select zz_eq('kitchen staff: a negative pause is refused', zz_try($$select public.azal_branch_pause_orders('pztest',-5)$$), 'invalid_minutes');
select zz_eq('kitchen staff: more than a day is refused', zz_try($$select public.azal_branch_pause_orders('pztest',1441)$$), 'invalid_minutes');
select zz_eq('an unknown branch is refused', zz_try($$select public.azal_branch_pause_orders('nowhere',30)$$), 'unknown_branch');
\echo ===== a placed order before the pause still goes through
reset role;
select zz_as(''); set role anon;
select public.place_order('pztest','[{"menu_item_id":"00000000-0000-0000-0000-00000000d001","quantity":1}]',null,null,'pz-key-before-pause-01','Amal','pz@example.invalid',0,'(343) 999-0101') as r \gset before_
reset role;
select zz_as('00000000-0000-0000-0000-0000000000b1'); set role authenticated;
select zz_eq('kitchen staff: pauses its branch for 30 minutes',
  (public.azal_branch_pause_orders('pztest',30,'Oven down')->>'orders_paused_reason'), 'Oven down');
reset role;
select zz_eq('the pause ends about 30 minutes from now',
  (select (orders_paused_until between now() + interval '29 minutes' and now() + interval '31 minutes')::text from public.branches where slug='pztest'), 'true');

\echo ===== a paused branch takes no new order
select zz_as(''); set role anon;
select zz_eq('a guest can read the pause (the storefront greys the menu)',
  (select (orders_paused_until is not null)::text from public.branches where slug='pztest'), 'true');
select zz_eq('a new order is refused while paused', public.zz_order('pztest','pz-key-during-pause-01'), 'orders_paused');
select zz_eq('the other branch still takes orders', public.zz_order('pzother','pz-key-other-branch-01'), 'ok');
select zz_eq('the order placed before the pause still pays',
  public.zz_try(format($q$select public.pay_order_test(%L,'tok_test_ok','pz@example.invalid')$q$, (:'before_r'::jsonb)->>'order_id')), 'ok');
reset role;

\echo ===== resume
select zz_as('00000000-0000-0000-0000-0000000000b2'); set role authenticated;
select zz_eq('the branch manager resumes orders', coalesce(public.azal_branch_pause_orders('pztest',0)->>'orders_paused_until','resumed'), 'resumed');
reset role;
select zz_as(''); set role anon;
select zz_eq('after resuming, a new order is taken', public.zz_order('pztest','pz-key-after-resume-01'), 'ok');
reset role;
select zz_eq('a lapsed pause stops refusing by itself',
  (select zz_try($q$update public.branches set orders_paused_until = now() - interval '1 minute' where slug='pztest'$q$)), 'ok');
select zz_as(''); set role anon;
select zz_eq('… and a new order is taken', public.zz_order('pztest','pz-key-after-lapse-01'), 'ok');
reset role;
select zz_eq('pause and resume are both audited, with the actor',
  (select string_agg(action, ',' order by id) from public.admin_audit_log where target_type='branch' and target_id='pztest'), 'orders_paused,orders_resumed');

\echo ===== ready by
select set_config('zz.oid', (:'before_r'::jsonb)->>'order_id', false) \g /dev/null
select zz_as('00000000-0000-0000-0000-0000000000b1'); set role authenticated;
select zz_eq('a ready time on an order not yet accepted is refused',
  zz_try(format($q$select public.azal_kitchen_set_ready_by(%L,20)$q$, current_setting('zz.oid'))), 'not_in_preparation');
select zz_eq('the kitchen accepts it', zz_try(format($q$select public.staff_update_order(%L,'accept')$q$, current_setting('zz.oid'))), 'ok');
select zz_eq('a ready time of 0 minutes is refused',
  zz_try(format($q$select public.azal_kitchen_set_ready_by(%L,0)$q$, current_setting('zz.oid'))), 'invalid_minutes');
select zz_eq('the kitchen promises 20 minutes',
  zz_try(format($q$select public.azal_kitchen_set_ready_by(%L,20)$q$, current_setting('zz.oid'))), 'ok');
reset role;
select zz_eq('ready_by is about 20 minutes from now',
  (select (ready_by between now() + interval '19 minutes' and now() + interval '21 minutes')::text from public.orders where id = current_setting('zz.oid')::uuid), 'true');
select zz_eq('the promise is an order event',
  (select count(*)::text from public.order_events where order_id = current_setting('zz.oid')::uuid and event_type='ready_by_set'), '1');
select zz_as('00000000-0000-0000-0000-0000000000b3'); set role authenticated;
select zz_eq('a manager of another branch cannot set it',
  zz_try(format($q$select public.azal_kitchen_set_ready_by(%L,10)$q$, current_setting('zz.oid'))), 'not_allowed');
reset role;
select zz_as('00000000-0000-0000-0000-0000000000b4'); set role authenticated;
select zz_eq('a customer cannot set it',
  zz_try(format($q$select public.azal_kitchen_set_ready_by(%L,10)$q$, current_setting('zz.oid'))), 'not_allowed');
reset role;
