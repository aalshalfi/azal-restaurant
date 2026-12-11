-- 0052 payment fixes: behaviour tests (Claude, 2026-12-11). Run on the FULL chain (through 0052), 0052 twice.
-- Output lines start with PASS/FAIL. Synthetic users only (*@example.invalid), synthetic Stripe ids, no network.
--
-- What these pin:
--   1. two Stripe payments cannot spend the same points: the second is not marked paid and is refunded;
--   2. a kitchen reject of a paid order refunds it (test money at once, Stripe through a full refund request);
--   3. a second payment, or one that arrives after a cancellation, gets its own refund request against its own
--      payment_intent, which never counts against the order's own refunds and never marks the order refunded;
--      a repeat event for the payment that paid the order is a duplicate and is never refunded.
\set ON_ERROR_STOP 0
create or replace function public.zz_try(sql text) returns text language plpgsql as $$
begin execute sql; return 'ok'; exception when others then return coalesce(nullif(sqlerrm,''), sqlstate) || '|' || sqlstate; end $$;
create or replace function public.zz_eq(name text, got text, want text) returns text language sql as $$
select case when got = want or split_part(got,'|',1) = want or split_part(got,'|',2) = want then 'PASS  ' || name else 'FAIL  ' || name || '  (got ' || coalesce(got,'NULL') || ', want ' || want || ')' end $$;
grant execute on function public.zz_try(text), public.zz_eq(text,text,text) to anon, authenticated, service_role;

insert into public.branches(slug,name_en,name_fr,city,timezone,tax_rate_bps) values ('pftest','Ottawa','Ottawa','Ottawa','America/Toronto',1300);
insert into public.branch_hours(branch_slug,weekday,opens_local,closes_local,closed) select 'pftest', d, '00:31','00:30', false from generate_series(0,6) d;
insert into public.menu_items(id,slug,name_en,name_fr,name_ar,active) values
 ('00000000-0000-0000-0000-00000000f501','pf-mandi','Lamb Mandi','Mandi d''agneau','مندي لحم',true);
insert into public.branch_menu_items(branch_slug,menu_item_id,price_cents,available) values ('pftest','00000000-0000-0000-0000-00000000f501',2499,true);
insert into auth.users(id,email) values ('00000000-0000-0000-0000-0000000005c1','pfcook@example.invalid'),
                                        ('00000000-0000-0000-0000-0000000005d1','pfmember@example.invalid'),
                                        ('00000000-0000-0000-0000-0000000005d2','pfmember2@example.invalid');
insert into public.user_roles(user_id,role) values ('00000000-0000-0000-0000-0000000005c1','staff');
insert into public.staff_branch_access(user_id,branch_slug) values ('00000000-0000-0000-0000-0000000005c1','pftest');
insert into public.points_ledger(user_id,event_key,entry_type,delta_points,reason) values
 ('00000000-0000-0000-0000-0000000005d1','seed:pfmember','earn',10000,'fixture'),
 ('00000000-0000-0000-0000-0000000005d2','seed:pfmember2','earn',10000,'fixture');
grant select on public.refund_requests, public.order_outbox, public.orders to service_role;  -- as on Supabase (read only)

create or replace function public.zz_order(p_key text, p_user text, p_redeem integer) returns uuid language plpgsql security definer as $$
declare v jsonb; begin
  perform set_config('request.jwt.claim.sub', coalesce(p_user, ''), false);
  v := public.place_order('pftest', '[{"menu_item_id":"00000000-0000-0000-0000-00000000f501","quantity":1}]'::jsonb, null, null, p_key,
                          case when p_user is null then 'Amal' end, case when p_user is null then 'pf@example.invalid' end, p_redeem, '(343) 999-0105');
  perform set_config('request.jwt.claim.sub', '', false);
  return (v->>'order_id')::uuid; end $$;
-- A verified Stripe webhook for order o, through session s, payment_intent pi (null = Stripe sent none).
create or replace function public.zz_pay(o uuid, s text, ev text, pi text) returns text language plpgsql security definer as $$
declare t integer; begin
  select total_cents into t from public.orders where id = o;
  perform public.azal_stripe_session_record(o, 'cs_test_' || s, t);
  return public.azal_stripe_mark_paid(o, 'cs_test_' || s, 'evt_' || ev, t, 'cad', pi)->>'outcome'; end $$;
create or replace function public.zz_cook(sql text) returns text language plpgsql as $$
begin perform set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000005c1', false); return public.zz_try(sql); end $$;
create or replace function public.zz_admin(sql text) returns text language plpgsql as $$
begin perform set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000a0', false); return public.zz_try(sql); end $$;
create or replace function public.zz_rq(p_where text, p_col text) returns text language plpgsql as $$
declare v text; begin execute format('select string_agg((%s)::text, %L order by created_at) from public.refund_requests where %s', p_col, ',', p_where) into v; return v; end $$;
create or replace function public.zz_balance(u text) returns text language sql as $$ select public.azal_points_balance(u::uuid)::text $$;

\echo ===== test money: a kitchen reject refunds at once
update public.app_settings set value = 'test' where key = 'payments_mode';
select set_config('zz.t', public.zz_order('k-pf-test-reject-00001', '00000000-0000-0000-0000-0000000005d2', 10000)::text, false) \g /dev/null
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000005d2', false) \g /dev/null
select zz_eq('the member pays with test money and 10,000 points', public.pay_order_test(current_setting('zz.t')::uuid, 'tok_test_ok', null)->>'outcome', 'paid');
select zz_eq('… the points are taken', zz_balance('00000000-0000-0000-0000-0000000005d2'), '0');
set role authenticated;
select zz_eq('the kitchen rejects it', zz_cook(format($q$select public.staff_update_order(%L,'reject','Out of lamb tonight.')$q$, current_setting('zz.t'))), 'ok');
reset role;
select zz_eq('the test payment is refunded by the reject', (select payment_status || '/' || fulfilment_status from public.orders where id = current_setting('zz.t')::uuid), 'refunded/cancelled');
select zz_eq('… one refund event for the whole amount', (select count(*)::text from public.payment_events where order_id = current_setting('zz.t')::uuid and event_type = 'refund_succeeded'
  and amount_cents = (select total_cents from public.orders where id = current_setting('zz.t')::uuid)), '1');
select zz_eq('… the points come back once', zz_balance('00000000-0000-0000-0000-0000000005d2'), '10000');
select zz_eq('… and the cancellation email goes out (not held)', (select status from public.order_outbox where order_id = current_setting('zz.t')::uuid and event_type = 'ORDER_CANCELLED'), 'queued');

\echo ===== Stripe: two payments cannot spend the same points
update public.app_settings set value = 'stripe_test' where key = 'payments_mode';
select set_config('zz.p1', public.zz_order('k-pf-points-order-0001', '00000000-0000-0000-0000-0000000005d1', 10000)::text, false) \g /dev/null
select set_config('zz.p2', public.zz_order('k-pf-points-order-0002', '00000000-0000-0000-0000-0000000005d1', 10000)::text, false) \g /dev/null
select zz_eq('both orders were placed with the same 10,000 points', (select count(*)::text from public.orders where id in (current_setting('zz.p1')::uuid, current_setting('zz.p2')::uuid) and redeemed_points = 10000), '2');
set role service_role;
select zz_eq('the first card payment is accepted', public.zz_pay(current_setting('zz.p1')::uuid, 'p1', 'p1', 'pi_p1'), 'paid');
select zz_eq('the second card payment does not spend the same points again', public.zz_pay(current_setting('zz.p2')::uuid, 'p2', 'p2', 'pi_p2'), 'needs_refund');
reset role;
select zz_eq('… the points balance never goes below zero', zz_balance('00000000-0000-0000-0000-0000000005d1'), '0');
select zz_eq('… one redeem entry only', (select count(*)::text from public.points_ledger where user_id = '00000000-0000-0000-0000-0000000005d1' and entry_type = 'redeem'), '1');
select zz_eq('… the second order is not paid', (select payment_status from public.orders where id = current_setting('zz.p2')::uuid), 'unpaid');
select zz_eq('… and its card payment goes back in full, against its own payment', zz_rq(format('order_id = %L', current_setting('zz.p2')), $$kind || ':' || payment_intent || ':' || (amount_cents = (select total_cents from public.orders where id = order_id))$$), 'extra:pi_p2:true');
select zz_eq('… with the reason on the timeline', (select details->>'reason' from public.order_events where order_id = current_setting('zz.p2')::uuid and event_type = 'payment_needs_refund'), 'points_insufficient');

\echo ===== Stripe: a kitchen reject asks for the money back
set role authenticated;
select zz_eq('the kitchen rejects the paid points order', zz_cook(format($q$select public.staff_update_order(%L,'reject','Out of lamb tonight.')$q$, current_setting('zz.p1'))), 'ok');
reset role;
select zz_eq('the reject asks Stripe for the whole payment back', zz_rq(format('order_id = %L', current_setting('zz.p1')), $$kind || ':' || payment_intent || ':' || (amount_cents = (select total_cents from public.orders where id = order_id))$$), 'full:pi_p1:true');
select zz_eq('… the order stays paid until Stripe confirms', (select payment_status || '/' || fulfilment_status from public.orders where id = current_setting('zz.p1')::uuid), 'paid/cancelled');
select zz_eq('… the email waits for the refund', (select status from public.order_outbox where order_id = current_setting('zz.p1')::uuid and event_type = 'ORDER_CANCELLED'), 'held');
select zz_eq('… the points come back once', zz_balance('00000000-0000-0000-0000-0000000005d1'), '10000');
set role service_role;
create temp table zz_c as select * from public.azal_refund_claim(10);
select zz_eq('Stripe confirms the refund', public.azal_refund_result((select id from zz_c where order_id = current_setting('zz.p1')::uuid), 'succeeded', 're_pf_p1',
  (select total_cents from public.orders where id = current_setting('zz.p1')::uuid)), 'succeeded');
reset role;
select zz_eq('… now the order is refunded and the email released', (select o.payment_status || '/' || b.status from public.orders o join public.order_outbox b on b.order_id = o.id and b.event_type = 'ORDER_CANCELLED'
  where o.id = current_setting('zz.p1')::uuid), 'refunded/queued');
set role service_role;
select zz_eq('the extra refund for the second payment succeeds too', public.azal_refund_result((select id from zz_c where order_id = current_setting('zz.p2')::uuid), 'succeeded', 're_pf_p2',
  (select total_cents from public.orders where id = current_setting('zz.p2')::uuid)), 'succeeded');
reset role;
select zz_eq('… it is written as an extra payment refunded, the order untouched', (select o.payment_status || '/' || (select string_agg(event_type, ',') from public.payment_events e where e.order_id = o.id and e.provider_event_id = 're_pf_p2')
  from public.orders o where o.id = current_setting('zz.p2')::uuid), 'unpaid/extra_payment_refunded');

\echo ===== Stripe: a second payment for a paid order goes back, the first one never does
select set_config('zz.g', public.zz_order('k-pf-guest-order-00001', null, 0)::text, false) \g /dev/null
set role service_role;
select zz_eq('the guest pays', public.zz_pay(current_setting('zz.g')::uuid, 'g1', 'g1', 'pi_g1'), 'paid');
select zz_eq('another event for the same Checkout is a duplicate', public.zz_pay(current_setting('zz.g')::uuid, 'g1', 'g1b', 'pi_g1'), 'duplicate');
select zz_eq('… also when Stripe leaves out the payment_intent', public.zz_pay(current_setting('zz.g')::uuid, 'g1', 'g1c', null), 'duplicate');
select zz_eq('a second Checkout paid for the same order is flagged', public.zz_pay(current_setting('zz.g')::uuid, 'g2', 'g2', 'pi_g2'), 'already_paid');
select zz_eq('… the same event again changes nothing', public.zz_pay(current_setting('zz.g')::uuid, 'g2', 'g2', 'pi_g2'), 'duplicate');
reset role;
select zz_eq('exactly one refund request: the second payment, in full', zz_rq(format('order_id = %L', current_setting('zz.g')), $$kind || ':' || payment_intent$$), 'extra:pi_g2');
select zz_eq('the order is still paid', (select payment_status from public.orders where id = current_setting('zz.g')::uuid), 'paid');
update public.orders set fulfilment_status = 'handed_over', handed_over_at = now() where id = current_setting('zz.g')::uuid;
set role authenticated;
select zz_eq('Management can still refund the order itself', zz_admin(format($q$select public.azal_admin_order_refund(%L,'Goodwill','pf-key-refund-00000001')$q$, current_setting('zz.g'))), 'ok');
reset role;
select zz_eq('… for the whole order, not reduced by the extra refund', zz_rq(format('order_id = %L and kind = %L', current_setting('zz.g'), 'full'), $$payment_intent || ':' || (amount_cents = (select total_cents from public.orders where id = order_id))$$), 'pi_g1:true');

\echo ===== Stripe: money after a cancellation goes back
select set_config('zz.x', public.zz_order('k-pf-cancel-order-0001', null, 0)::text, false) \g /dev/null
update public.orders set fulfilment_status = 'cancelled' where id = current_setting('zz.x')::uuid;
set role service_role;
select zz_eq('a payment for a cancelled order needs a refund', public.zz_pay(current_setting('zz.x')::uuid, 'x1', 'x1', 'pi_x1'), 'needs_refund');
reset role;
select zz_eq('… and gets one, in full', zz_rq(format('order_id = %L', current_setting('zz.x')), $$kind || ':' || payment_intent || ':' || (amount_cents = (select total_cents from public.orders where id = order_id))$$), 'extra:pi_x1:true');
select set_config('zz.y', public.zz_order('k-pf-cancel-order-0002', null, 0)::text, false) \g /dev/null
update public.orders set fulfilment_status = 'cancelled' where id = current_setting('zz.y')::uuid;
set role service_role;
select zz_eq('without a payment_intent it is still flagged', public.zz_pay(current_setting('zz.y')::uuid, 'y1', 'y1', null), 'needs_refund');
reset role;
select zz_eq('… for Management, with no request it could not send', coalesce(zz_rq(format('order_id = %L', current_setting('zz.y')), 'kind'), 'none') || ':' ||
  (select details->>'refund_queued' from public.order_events where order_id = current_setting('zz.y')::uuid and event_type = 'payment_needs_refund'), 'none:false');

\echo ===== doors
set role anon;
select zz_eq('anon cannot call the webhook door', zz_try($$select public.azal_stripe_mark_paid(gen_random_uuid(),'cs_test_z','evt_z',1,'cad','pi_z')$$), '42501');
reset role; set role authenticated;
select zz_eq('a signed-in user cannot call the webhook door', zz_try($$select public.azal_stripe_mark_paid(gen_random_uuid(),'cs_test_z','evt_z',1,'cad','pi_z')$$), '42501');
select zz_eq('a signed-in user cannot call the reject core directly', zz_try(format($q$select public.staff_update_order__core(%L,'reject','x')$q$, current_setting('zz.g'))), '42501');
reset role;
