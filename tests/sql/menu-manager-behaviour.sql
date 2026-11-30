-- 0024 menu manager: behaviour tests. Run on a FRESH db after stub + 0001 baseline + the full chain (fresh-db.sh full).
-- Output lines start with PASS/FAIL. Synthetic users only (*@example.invalid), no real money anywhere.
--
-- What these pin: who may read and change a branch menu (admin anywhere, a manager only on an assigned branch,
-- staff/customers/anonymous never); the three availability states; "Sold out today" refuses an order now and
-- comes back on its own at the next Toronto midnight; price and text edits are validated and audited; retire
-- hides a dish from sale without touching history.
\set ON_ERROR_STOP 0
create or replace function public.zz_try(sql text) returns text language plpgsql as $$
begin execute sql; return 'ok'; exception when others then return coalesce(nullif(sqlerrm,''), sqlstate) || '|' || sqlstate; end $$;
create or replace function public.zz_eq(name text, got text, want text) returns text language sql as $$
select case when got = want or split_part(got,'|',1) = want or split_part(got,'|',2) = want then 'PASS  ' || name else 'FAIL  ' || name || '  (got ' || coalesce(got,'NULL') || ', want ' || want || ')' end $$;
grant execute on function public.zz_try(text), public.zz_eq(text,text,text) to anon, authenticated;

-- Fixtures: two branches open around the clock, two dishes, a manager on mmtest only, a staff member, a customer.
insert into public.branches(slug,name_en,name_fr,city,timezone,tax_rate_bps) values
 ('mmtest','Test','Test','Ottawa','America/Toronto',1300),
 ('mmother','Other','Autre','Ottawa','America/Toronto',1300);
insert into public.branch_hours(branch_slug,weekday,opens_local,closes_local,closed)
 select b, d, '00:31','00:30', false from generate_series(0,6) d, unnest(array['mmtest','mmother']) b;
insert into public.menu_items(id,slug,name_en,name_fr,name_ar,active) values
 ('00000000-0000-0000-0000-00000000c001','mm-mandi','Lamb Mandi','Mandi d''agneau','مندي لحم',true),
 ('00000000-0000-0000-0000-00000000c002','mm-fahsa','Fahsa','Fahsa','فحسة',true),
 ('00000000-0000-0000-0000-00000000c003','mm-draft','Draft dish','Plat brouillon','',false);
insert into public.branch_menu_items(branch_slug,menu_item_id,price_cents,available) values
 ('mmtest','00000000-0000-0000-0000-00000000c001',2499,true),
 ('mmtest','00000000-0000-0000-0000-00000000c002',1899,true),
 ('mmother','00000000-0000-0000-0000-00000000c001',2599,true);
insert into auth.users(id,email) values
 ('00000000-0000-0000-0000-0000000000f1','mmmanager@example.invalid'),
 ('00000000-0000-0000-0000-0000000000f2','mmstaff@example.invalid'),
 ('00000000-0000-0000-0000-0000000000f3','mmcustomer@example.invalid');
insert into public.user_roles(user_id,role) values
 ('00000000-0000-0000-0000-0000000000f1','manager'),
 ('00000000-0000-0000-0000-0000000000f2','staff');
insert into public.staff_branch_access(user_id,branch_slug) values
 ('00000000-0000-0000-0000-0000000000f1','mmtest'),
 ('00000000-0000-0000-0000-0000000000f2','mmtest');
update public.app_settings set value = 'test' where key = 'payments_mode';
grant execute on function public.zz_try(text) to authenticated;

\echo ===== who may read a branch menu
select set_config('request.jwt.claim.sub','',false) \g /dev/null
set role anon;
select zz_eq('anonymous: no management read', zz_try($$select public.azal_admin_menu('mmtest')$$), '42501');
reset role;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000000000f3',false);
set role authenticated;
select zz_eq('customer: no management read', zz_try($$select public.azal_admin_menu('mmtest')$$), '42501');
reset role;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000000000f2',false);
set role authenticated;
select zz_eq('staff: no management read', zz_try($$select public.azal_admin_menu('mmtest')$$), '42501');
select zz_eq('staff: cannot mark a dish sold out', zz_try($$select public.azal_admin_menu_set_availability('mmtest','00000000-0000-0000-0000-00000000c001','off')$$), '42501');
reset role;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000000000f1',false);
set role authenticated;
select zz_eq('manager: reads the assigned branch, every dish including retired ones',
  (select jsonb_array_length(public.azal_admin_menu('mmtest')->'items'))::text, '3');
select zz_eq('manager: may not edit shared names', (public.azal_admin_menu('mmtest')->>'can_edit_names'), 'false');
select zz_eq('manager: refused on a branch not assigned', zz_try($$select public.azal_admin_menu('mmother')$$), '42501');
select zz_eq('manager: cannot change a price on another branch',
  zz_try($$select public.azal_admin_menu_update_item('mmother','00000000-0000-0000-0000-00000000c001',100)$$), '42501');
select zz_eq('manager: cannot rename a dish shared by every branch',
  zz_try($$select public.azal_admin_menu_update_item('mmtest','00000000-0000-0000-0000-00000000c001',2499,'Renamed')$$), '42501');
select zz_eq('manager: cannot retire a dish', zz_try($$select public.azal_admin_menu_set_active('00000000-0000-0000-0000-00000000c001',false)$$), '42501');

\echo ===== availability: Off, Sold out today, Available
select zz_eq('manager: turns Fahsa off on the assigned branch',
  public.azal_admin_menu_set_availability('mmtest','00000000-0000-0000-0000-00000000c002','off')->>'available', 'false');
select zz_eq('an unknown state is refused', zz_try($$select public.azal_admin_menu_set_availability('mmtest','00000000-0000-0000-0000-00000000c002','maybe')$$), 'invalid_state');
select zz_eq('a dish not on the branch menu is refused', zz_try($$select public.azal_admin_menu_set_availability('mmtest','00000000-0000-0000-0000-00000000c003','off')$$), 'not_on_branch_menu');
select public.azal_admin_menu_set_availability('mmtest','00000000-0000-0000-0000-00000000c001','sold_out_today') as r \gset so_
reset role;
select zz_eq('sold out today keeps the switch on and sets a pause',
  (select available::text || ',' || (sold_out_until is not null)::text from public.branch_menu_items where branch_slug='mmtest' and menu_item_id='00000000-0000-0000-0000-00000000c001'), 'true,true');
select zz_eq('the pause ends at the next midnight in Toronto',
  (select to_char(sold_out_until at time zone 'America/Toronto','HH24:MI') from public.branch_menu_items where branch_slug='mmtest' and menu_item_id='00000000-0000-0000-0000-00000000c001'), '00:00');
select zz_eq('the pause is within the next 24 hours',
  (select (sold_out_until > now() and sold_out_until <= now() + interval '24 hours')::text from public.branch_menu_items where branch_slug='mmtest' and menu_item_id='00000000-0000-0000-0000-00000000c001'), 'true');
select zz_eq('the other branch is untouched',
  (select (available and sold_out_until is null)::text from public.branch_menu_items where branch_slug='mmother'), 'true');
select zz_eq('each change is audited with its actor',
  (select count(*)::text from public.admin_audit_log where action='menu_availability_set' and actor_user_id='00000000-0000-0000-0000-0000000000f1'), '2');

\echo ===== a guest cannot order a paused or switched-off dish
select set_config('request.jwt.claim.sub','',false) \g /dev/null
set role anon;
select zz_eq('a sold-out-today dish is refused at checkout', zz_try($$select public.place_order('mmtest','[{"menu_item_id":"00000000-0000-0000-0000-00000000c001","quantity":1}]',null,null,'mm-key-000000000001','Amal','mmg@example.invalid',0,'(343) 999-0101')$$), 'item_unavailable');
select zz_eq('a switched-off dish is refused at checkout', zz_try($$select public.place_order('mmtest','[{"menu_item_id":"00000000-0000-0000-0000-00000000c002","quantity":1}]',null,null,'mm-key-000000000002','Amal','mmg@example.invalid',0,'(343) 999-0101')$$), 'item_unavailable');
select zz_eq('the same dish orders fine at the other branch', zz_try($$select public.place_order('mmother','[{"menu_item_id":"00000000-0000-0000-0000-00000000c001","quantity":1}]',null,null,'mm-key-000000000003','Amal','mmg@example.invalid',0,'(343) 999-0101')$$), 'ok');
reset role;
select zz_eq('a refused order leaves no order behind', (select count(*)::text from public.orders where branch_slug='mmtest'), '0');
-- Midnight passes: the pause is in the past and the dish is orderable again with no job and no click.
update public.branch_menu_items set sold_out_until = now() - interval '1 minute' where branch_slug='mmtest' and menu_item_id='00000000-0000-0000-0000-00000000c001';
select set_config('request.jwt.claim.sub','',false) \g /dev/null
set role anon;
select zz_eq('after the pause ends the dish orders again by itself', zz_try($$select public.place_order('mmtest','[{"menu_item_id":"00000000-0000-0000-0000-00000000c001","quantity":1}]',null,null,'mm-key-000000000004','Amal','mmg@example.invalid',0,'(343) 999-0101')$$), 'ok');
reset role;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000000000f1',false);
set role authenticated;
select zz_eq('available clears the pause and turns the switch on',
  public.azal_admin_menu_set_availability('mmtest','00000000-0000-0000-0000-00000000c002','available')->>'available', 'true');
reset role;
select zz_eq('available leaves no pause behind',
  (select (sold_out_until is null)::text from public.branch_menu_items where branch_slug='mmtest' and menu_item_id='00000000-0000-0000-0000-00000000c002'), 'true');

\echo ===== price and text edits
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000000000f1',false);
set role authenticated;
select zz_eq('manager: sets the price on the assigned branch',
  public.azal_admin_menu_update_item('mmtest','00000000-0000-0000-0000-00000000c001',2699)->>'price_cents', '2699');
select zz_eq('a negative price is refused', zz_try($$select public.azal_admin_menu_update_item('mmtest','00000000-0000-0000-0000-00000000c001',-1)$$), 'invalid_price');
select zz_eq('a price over $1,000 is refused', zz_try($$select public.azal_admin_menu_update_item('mmtest','00000000-0000-0000-0000-00000000c001',100001)$$), 'invalid_price');
reset role;
select zz_eq('the price change is audited before and after',
  (select (metadata->>'price_before') || '->' || (metadata->>'price_after') from public.admin_audit_log where action='menu_item_updated' order by id desc limit 1), '2499->2699');
select zz_eq('the other branch keeps its own price',
  (select price_cents::text from public.branch_menu_items where branch_slug='mmother'), '2599');
select zz_eq('an order already placed keeps its price snapshot',
  (select string_agg(unit_price_cents::text, ',') from public.order_items i join public.orders o on o.id=i.order_id where o.branch_slug='mmother'), '2599');
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000000000a0',false);
set role authenticated;
select zz_eq('admin: may edit shared names', (public.azal_admin_menu('mmtest')->>'can_edit_names'), 'true');
select zz_eq('admin: reads any branch', zz_try($$select public.azal_admin_menu('mmother')$$), 'ok');
select zz_eq('admin: renames in three languages, unchanged ones left as they are',
  public.azal_admin_menu_update_item('mmtest','00000000-0000-0000-0000-00000000c002',1899,'Fahsa stew',null,'فحسة يمنية')->>'texts_changed', 'true');
select zz_eq('an empty English name is refused', zz_try($$select public.azal_admin_menu_update_item('mmtest','00000000-0000-0000-0000-00000000c002',1899,'  ')$$), 'invalid_name');
select zz_eq('an over-long description is refused', zz_try($$select public.azal_admin_menu_update_item('mmtest','00000000-0000-0000-0000-00000000c002',1899,null,null,null,repeat('x',601))$$), 'invalid_description');
reset role;
select zz_eq('names: EN and AR changed, FR kept',
  (select name_en || '|' || name_fr || '|' || name_ar from public.menu_items where id='00000000-0000-0000-0000-00000000c002'), 'Fahsa stew|Fahsa|فحسة يمنية');

\echo ===== retire and restore
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000000000a0',false);
set role authenticated;
select zz_eq('admin: retires a dish', public.azal_admin_menu_set_active('00000000-0000-0000-0000-00000000c002',false)->>'active', 'false');
reset role;
select set_config('request.jwt.claim.sub','',false) \g /dev/null
set role anon;
select zz_eq('a retired dish is gone from the public menu', (select count(*)::text from public.menu_items where id='00000000-0000-0000-0000-00000000c002'), '0');
select zz_eq('a retired dish is refused at checkout', zz_try($$select public.place_order('mmtest','[{"menu_item_id":"00000000-0000-0000-0000-00000000c002","quantity":1}]',null,null,'mm-key-000000000005','Amal','mmg@example.invalid',0,'(343) 999-0101')$$), 'item_unavailable');
reset role;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000000000a0',false);
set role authenticated;
select zz_eq('admin: restores it', public.azal_admin_menu_set_active('00000000-0000-0000-0000-00000000c002',true)->>'active', 'true');
reset role;
select zz_eq('retire and restore are audited', (select string_agg(action, ',' order by id) from public.admin_audit_log where action like 'menu_item_re%'), 'menu_item_retired,menu_item_restored');
