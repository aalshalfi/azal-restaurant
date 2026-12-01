-- 0028 ASAP flag and reject-before-accept: behaviour tests (Claude, 2026-11-30).
-- Run on a FRESH db: production's chain through 0027, then 0028 twice; and on the full chain.
-- Output lines start with PASS/FAIL. Synthetic users only (*@example.invalid), no real money.
--
-- What these pin: an ASAP order is flagged asap = true and a chosen-time order asap = false, from the moment it
-- is placed; orders placed before 0028 are back-filled from their 'placed' event; the kitchen can reject a new
-- order but not one it has already accepted (already_accepted), whatever stage it is at.
\set ON_ERROR_STOP 0
create or replace function public.zz_try(sql text) returns text language plpgsql as $$
begin execute sql; return 'ok'; exception when others then return coalesce(nullif(sqlerrm,''), sqlstate) || '|' || sqlstate; end $$;
create or replace function public.zz_eq(name text, got text, want text) returns text language sql as $$
select case when got = want or split_part(got,'|',1) = want or split_part(got,'|',2) = want then 'PASS  ' || name else 'FAIL  ' || name || '  (got ' || coalesce(got,'NULL') || ', want ' || want || ')' end $$;
grant execute on function public.zz_try(text), public.zz_eq(text,text,text) to anon, authenticated;
create or replace function public.zz_as(p_user text) returns void language sql as $$ select set_config('request.jwt.claim.sub', p_user, false) $$;

insert into public.branches(slug,name_en,name_fr,city,timezone,tax_rate_bps) values ('aztest','Test','Test','Ottawa','America/Toronto',1300);
insert into public.branch_hours(branch_slug,weekday,opens_local,closes_local,closed)
 select 'aztest', d, '00:31','00:30', false from generate_series(0,6) d;
insert into public.menu_items(id,slug,name_en,name_fr,name_ar,active) values
 ('00000000-0000-0000-0000-00000000e001','az-mandi','Lamb Mandi','Mandi d''agneau','مندي لحم',true);
insert into public.branch_menu_items(branch_slug,menu_item_id,price_cents,available) values ('aztest','00000000-0000-0000-0000-00000000e001',2499,true);
insert into auth.users(id,email) values ('00000000-0000-0000-0000-0000000000c1','azcook@example.invalid');
insert into public.user_roles(user_id,role) values ('00000000-0000-0000-0000-0000000000c1','staff');
insert into public.staff_branch_access(user_id,branch_slug) values ('00000000-0000-0000-0000-0000000000c1','aztest');
update public.app_settings set value = 'test' where key = 'payments_mode';

-- Place and pay a guest order; p_at null = ASAP, else a chosen time. Returns the order id.
create or replace function public.zz_paid(p_key text, p_at timestamptz) returns uuid language plpgsql as $$
declare v jsonb; begin
  v := public.place_order('aztest','[{"menu_item_id":"00000000-0000-0000-0000-00000000e001","quantity":1}]', p_at, null, p_key, 'Amal','az@example.invalid',0,'(343) 999-0101');
  perform public.pay_order_test((v->>'order_id')::uuid,'tok_test_ok','az@example.invalid');
  return (v->>'order_id')::uuid; end $$;
grant execute on function public.zz_paid(text,timestamptz) to anon, authenticated;

\echo ===== asap flag
select zz_as(''); set role anon;
select set_config('zz.asap', public.zz_paid('az-key-asap-000001', null)::text, false) \g /dev/null
-- A chosen time 90 minutes ahead, on a quarter hour. The test branch closes for one minute at 00:30 Toronto, so a run
-- near 23:00 would land on the closing boundary ("closed", CI 2026-12-01 03:52 UTC): step past it to 01:00.
select set_config('zz.later', public.zz_paid('az-key-later-00001',
  (select case when (t at time zone 'America/Toronto')::time between '00:15' and '00:45' then t + interval '30 minutes' else t end
     from (select to_timestamp(ceil(extract(epoch from now() + interval '90 minutes') / 900) * 900) as t) x))::text, false) \g /dev/null
reset role;
select zz_eq('an ASAP order is flagged asap', (select asap::text from public.orders where id = current_setting('zz.asap')::uuid), 'true');
select zz_eq('a chosen-time order is not', (select asap::text from public.orders where id = current_setting('zz.later')::uuid), 'false');
select zz_eq('an ASAP order still stores its promised time in scheduled_for',
  (select (scheduled_for is not null)::text from public.orders where id = current_setting('zz.asap')::uuid), 'true');
select zz_eq('the back-fill reads the placed event (cleared flag restored)',
  (select zz_try($q$update public.orders set asap = null where id = current_setting('zz.asap')::uuid;
     update public.orders o set asap = (e.details->>'asap')::boolean from public.order_events e
      where e.order_id = o.id and e.event_type = 'placed' and e.details ? 'asap' and o.asap is null$q$)), 'ok');
select zz_eq('… to true', (select asap::text from public.orders where id = current_setting('zz.asap')::uuid), 'true');
select zz_eq('a later event does not flip the flag',
  (select zz_try($q$insert into public.order_events(order_id,event_type,details) values (current_setting('zz.later')::uuid,'placed','{"asap":true}')$q$)
   || (select asap::text from public.orders where id = current_setting('zz.later')::uuid)), 'okfalse');

\echo ===== reject only before accept
select zz_as('00000000-0000-0000-0000-0000000000c1'); set role authenticated;
select zz_eq('the kitchen accepts the ASAP order', zz_try(format($q$select public.staff_update_order(%L,'accept')$q$, current_setting('zz.asap'))), 'ok');
select zz_eq('an accepted order cannot be rejected',
  zz_try(format($q$select public.staff_update_order(%L,'reject','Out of lamb')$q$, current_setting('zz.asap'))), 'already_accepted');
select zz_eq('the kitchen marks it ready', zz_try(format($q$select public.staff_update_order(%L,'ready')$q$, current_setting('zz.asap'))), 'ok');
select zz_eq('a ready order cannot be rejected',
  zz_try(format($q$select public.staff_update_order(%L,'reject','Out of lamb')$q$, current_setting('zz.asap'))), 'already_accepted');
select zz_eq('a new order can still be rejected',
  zz_try(format($q$select public.staff_update_order(%L,'reject','Out of lamb')$q$, current_setting('zz.later'))), 'ok');
select zz_eq('… and a closed one says so',
  zz_try(format($q$select public.staff_update_order(%L,'reject','again')$q$, current_setting('zz.later'))), 'order_closed');
reset role;
select zz_eq('the accepted order is still ready for pickup',
  (select fulfilment_status::text from public.orders where id = current_setting('zz.asap')::uuid), 'ready');
