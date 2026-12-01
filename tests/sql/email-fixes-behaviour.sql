-- 0035 email fixes: behaviour tests (Claude, 2026-12-01).
-- Run on a FRESH db: production's chain through 0033, then 0035 twice; and on the full chain.
-- Output lines start with PASS/FAIL. Synthetic users only (*@example.invalid), no real money, no network.
--
-- What these pin (Muse's #13 staging trial): the restaurant's new-order alert carries the six-digit code, so it
-- can be rendered and sent; the "accepted" email never says "soon": it waits for the kitchen's promised time,
-- follows a later change to it, and a scheduled order shows its own slot.
\set ON_ERROR_STOP 0
create or replace function public.zz_try(sql text) returns text language plpgsql as $$
begin execute sql; return 'ok'; exception when others then return coalesce(nullif(sqlerrm,''), sqlstate) || '|' || sqlstate; end $$;
create or replace function public.zz_eq(name text, got text, want text) returns text language sql as $$
select case when got = want or split_part(got,'|',1) = want or split_part(got,'|',2) = want then 'PASS  ' || name else 'FAIL  ' || name || '  (got ' || coalesce(got,'NULL') || ', want ' || want || ')' end $$;
create or replace function public.zz_val(sql text) returns text language plpgsql as $$
declare v text; begin execute sql into v; return v; exception when others then return coalesce(nullif(sqlerrm,''), sqlstate) || '|' || sqlstate; end $$;
grant execute on function public.zz_try(text), public.zz_eq(text,text,text), public.zz_val(text) to anon, authenticated, service_role;

insert into public.branches(slug,name_en,name_fr,city,timezone,tax_rate_bps) values ('fxtest','Ottawa','Ottawa','Ottawa','America/Toronto',1300);
insert into public.branch_hours(branch_slug,weekday,opens_local,closes_local,closed) select 'fxtest', d, '00:31','00:30', false from generate_series(0,6) d;
insert into public.order_notification_settings(branch_slug, notify_email, sender_enabled) values ('fxtest','kitchen@example.invalid',false);
insert into public.menu_items(id,slug,name_en,name_fr,name_ar,active) values
 ('00000000-0000-0000-0000-00000000e001','fx-mandi','Lamb Mandi','Mandi d''agneau','مندي لحم',true),
 ('00000000-0000-0000-0000-00000000e002','fx-chai','Adeni Chai','Thé adéni','شاي عدني',true);
insert into public.branch_menu_items(branch_slug,menu_item_id,price_cents,available) values
 ('fxtest','00000000-0000-0000-0000-00000000e001',2499,true), ('fxtest','00000000-0000-0000-0000-00000000e002',399,true);
insert into auth.users(id,email) values
 ('00000000-0000-0000-0000-0000000000e1','emcook@example.invalid'),
 ('00000000-0000-0000-0000-0000000000e2','EMmember@example.invalid');
insert into public.user_roles(user_id,role) values ('00000000-0000-0000-0000-0000000000e1','staff');
insert into public.staff_branch_access(user_id,branch_slug) values ('00000000-0000-0000-0000-0000000000e1','fxtest');
update public.app_settings set value = 'test' where key = 'payments_mode';
-- On Supabase the service role can read tables; the local stub does not grant it, so mirror that here (read only).
grant select on public.order_outbox to service_role;

create or replace function public.zz_guest(p_key text) returns uuid language plpgsql as $$
declare v jsonb; begin
  perform set_config('request.jwt.claim.sub', '', false);
  v := public.place_order('fxtest', '[{"menu_item_id":"00000000-0000-0000-0000-00000000e001","quantity":1},{"menu_item_id":"00000000-0000-0000-0000-00000000e002","quantity":2}]'::jsonb,
                          null, null, p_key, 'Amal', 'em@example.invalid', 0, '(343) 999-0101');
  perform public.pay_order_test((v->>'order_id')::uuid, 'tok_test_ok', 'em@example.invalid');
  return (v->>'order_id')::uuid; end $$;
create or replace function public.zz_sched(p_key text, p_at timestamptz) returns uuid language plpgsql as $$
declare v jsonb; begin
  perform set_config('request.jwt.claim.sub', '', false);
  v := public.place_order('fxtest', '[{"menu_item_id":"00000000-0000-0000-0000-00000000e001","quantity":1}]'::jsonb,
                          p_at, null, p_key, 'Amal', 'em@example.invalid', 0, '(343) 999-0101');
  perform public.pay_order_test((v->>'order_id')::uuid, 'tok_test_ok', 'em@example.invalid');
  return (v->>'order_id')::uuid; end $$;
create or replace function public.zz_cook(sql text) returns text language plpgsql as $$
begin perform set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000e1', false); return public.zz_try(sql); end $$;
create or replace function public.zz_ob(p_order text, p_event text, p_col text) returns text language plpgsql as $$
declare v text; begin execute format('select %s::text from public.order_outbox where order_id = %L and event_type = %L', p_col, p_order, p_event) into v; return v; end $$;

\echo ===== the restaurant alert can be rendered
select set_config('zz.g', public.zz_guest('fx-key-guest-order-0001')::text, false) \g /dev/null
select zz_eq('the alert is queued', zz_ob(current_setting('zz.g'), 'NEW_ORDER', 'status'), 'queued');
select zz_eq('the alert carries the six-digit code', zz_ob(current_setting('zz.g'), 'NEW_ORDER', $$(payload->>'order_code' ~ '^[1-9][0-9]{5}$')$$), 'true');
select zz_eq('… the same code as the guest''s email', zz_ob(current_setting('zz.g'), 'NEW_ORDER', $$payload->>'order_code'$$),
  zz_ob(current_setting('zz.g'), 'ORDER_CONFIRMED', $$payload->>'order_code'$$));
select zz_eq('… the customer''s name and phone', zz_ob(current_setting('zz.g'), 'NEW_ORDER', $$(payload->>'customer_name') || ' ' || (payload->>'customer_phone')$$), 'Amal +13439990101');
select zz_eq('… both lines', zz_ob(current_setting('zz.g'), 'NEW_ORDER', $$jsonb_array_length(payload->'items')$$), '2');
select zz_eq('… and whether it is ASAP', zz_ob(current_setting('zz.g'), 'NEW_ORDER', $$(payload ? 'asap')$$), 'true');

\echo ===== the accepted email waits for the promised time
select zz_eq('the cook accepts', zz_cook(format($q$select public.staff_update_order(%L,'accept')$q$, current_setting('zz.g'))), 'ok');
select zz_eq('accepted email queued', zz_ob(current_setting('zz.g'), 'ORDER_ACCEPTED', 'status'), 'queued');
select zz_eq('the accepted email is held about 45 seconds for the kitchen''s time', zz_ob(current_setting('zz.g'), 'ORDER_ACCEPTED',
  $$(available_at between now() + interval '40 seconds' and now() + interval '50 seconds')$$), 'true');
select zz_eq('… meanwhile it already has a time to show (the checkout estimate)', zz_ob(current_setting('zz.g'), 'ORDER_ACCEPTED', $$(payload->>'ready_by' is not null)$$), 'true');
select zz_eq('… and is not marked scheduled', zz_ob(current_setting('zz.g'), 'ORDER_ACCEPTED', $$payload->>'scheduled'$$), 'false');
select zz_eq('the cook promises 25 minutes', zz_cook(format($q$select public.azal_kitchen_set_ready_by(%L, 25)$q$, current_setting('zz.g'))), 'ok');
select zz_eq('the accepted email now says the kitchen''s time', zz_ob(current_setting('zz.g'), 'ORDER_ACCEPTED',
  $$((payload->>'ready_by')::timestamptz = (select o.ready_by from public.orders o where o.id = order_id))$$), 'true');
select zz_eq('the cook moves it to 40 minutes', zz_cook(format($q$select public.azal_kitchen_set_ready_by(%L, 40)$q$, current_setting('zz.g'))), 'ok');
select zz_eq('… and the email follows', zz_ob(current_setting('zz.g'), 'ORDER_ACCEPTED',
  $$((payload->>'ready_by')::timestamptz between now() + interval '39 minutes' and now() + interval '41 minutes')$$), 'true');
select zz_eq('a sent email is never rewritten',
  zz_try($q$update public.order_outbox set status = 'sent' where order_id = current_setting('zz.g')::uuid and event_type = 'ORDER_ACCEPTED'$q$)
  || zz_cook(format($q$select public.azal_kitchen_set_ready_by(%L, 10)$q$, current_setting('zz.g')))
  || zz_ob(current_setting('zz.g'), 'ORDER_ACCEPTED', $$((payload->>'ready_by')::timestamptz > now() + interval '30 minutes')$$), 'okoktrue');

\echo ===== a scheduled order shows its own slot
select set_config('zz.s', public.zz_sched('fx-key-sched-order-0001',
  ((((now() at time zone 'America/Toronto')::date + 1) + time '12:00') at time zone 'America/Toronto'))::text, false) \g /dev/null
select zz_eq('the cook accepts the scheduled order', zz_cook(format($q$select public.staff_update_order(%L,'accept')$q$, current_setting('zz.s'))), 'ok');
select zz_eq('the scheduled email carries the slot, not now + prep time', zz_ob(current_setting('zz.s'), 'ORDER_ACCEPTED',
  $$((payload->>'ready_by')::timestamptz = (select o.scheduled_for from public.orders o where o.id = order_id))$$), 'true');
select zz_eq('… and says it is scheduled', zz_ob(current_setting('zz.s'), 'ORDER_ACCEPTED', $$payload->>'scheduled'$$), 'true');
