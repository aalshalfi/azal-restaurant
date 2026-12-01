-- 0034 Stripe refunds: behaviour tests (Claude, 2026-12-01). Run on the FULL chain (0023 Stripe test is needed), 0034 twice.
-- Output lines start with PASS/FAIL. Synthetic users only (*@example.invalid); Stripe is never called here:
-- the Edge Function's answers are played by calling azal_refund_result as the service role.
--
-- What these pin: Management can cancel and refund a Stripe-paid order (before: refund_requires_provider);
-- every refund becomes ONE request; nothing is written as refunded until Stripe says succeeded; a refund
-- never exceeds what was paid; a full refund releases the held cancellation email (0033).
\set ON_ERROR_STOP 0
create or replace function public.zz_try(sql text) returns text language plpgsql as $$
begin execute sql; return 'ok'; exception when others then return coalesce(nullif(sqlerrm,''), sqlstate) || '|' || sqlstate; end $$;
create or replace function public.zz_eq(name text, got text, want text) returns text language sql as $$
select case when got = want or split_part(got,'|',1) = want or split_part(got,'|',2) = want then 'PASS  ' || name else 'FAIL  ' || name || '  (got ' || coalesce(got,'NULL') || ', want ' || want || ')' end $$;
grant execute on function public.zz_try(text), public.zz_eq(text,text,text) to anon, authenticated, service_role;

insert into public.branches(slug,name_en,name_fr,city,timezone,tax_rate_bps) values ('rftest','Ottawa','Ottawa','Ottawa','America/Toronto',1300);
insert into public.branch_hours(branch_slug,weekday,opens_local,closes_local,closed) select 'rftest', d, '00:31','00:30', false from generate_series(0,6) d;
insert into public.menu_items(id,slug,name_en,name_fr,name_ar,active) values
 ('00000000-0000-0000-0000-00000000b001','rf-mandi','Lamb Mandi','Mandi d''agneau','مندي لحم',true),
 ('00000000-0000-0000-0000-00000000b002','rf-chai','Adeni Chai','Thé adéni','شاي عدني',true);
insert into public.branch_menu_items(branch_slug,menu_item_id,price_cents,available) values
 ('rftest','00000000-0000-0000-0000-00000000b001',2499,true), ('rftest','00000000-0000-0000-0000-00000000b002',399,true);
insert into auth.users(id,email) values ('00000000-0000-0000-0000-0000000000b1','rfcook@example.invalid');
insert into public.user_roles(user_id,role) values ('00000000-0000-0000-0000-0000000000b1','staff');
insert into public.staff_branch_access(user_id,branch_slug) values ('00000000-0000-0000-0000-0000000000b1','rftest');
update public.app_settings set value = 'stripe_test' where key = 'payments_mode';
grant select on public.refund_requests, public.order_outbox, public.orders to service_role;  -- as on Supabase (read only)

-- A guest order paid through Stripe test (session recorded, then the verified webhook).
create or replace function public.zz_stripe(p_key text, p_pi text) returns uuid language plpgsql security definer as $$
declare v jsonb; o uuid; t integer; begin
  perform set_config('request.jwt.claim.sub', '', false);
  v := public.place_order('rftest', '[{"menu_item_id":"00000000-0000-0000-0000-00000000b001","quantity":1},{"menu_item_id":"00000000-0000-0000-0000-00000000b002","quantity":1}]'::jsonb,
                          null, null, p_key, 'Amal', 'rf@example.invalid', 0, '(343) 999-0101');
  o := (v->>'order_id')::uuid; t := (v->>'total_cents')::int;
  perform public.azal_stripe_session_record(o, 'cs_test_' || p_pi, t);
  perform public.azal_stripe_mark_paid(o, 'cs_test_' || p_pi, 'evt_' || p_pi, t, 'cad', 'pi_' || p_pi);
  return o; end $$;
create or replace function public.zz_admin(sql text) returns text language plpgsql as $$
begin perform set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000a0', false); return public.zz_try(sql); end $$;
create or replace function public.zz_cook(sql text) returns text language plpgsql as $$
begin perform set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000b1', false); return public.zz_try(sql); end $$;
create or replace function public.zz_rq(p_order text, p_col text, p_kind text default 'full') returns text language plpgsql as $$
declare v text; begin execute format('select (%s)::text from public.refund_requests where order_id = %L and kind = %L', p_col, p_order, p_kind) into v; return v; end $$;

select set_config('zz.a', public.zz_stripe('k-rf-admin-cancel-0001', 'admin1')::text, false) \g /dev/null
select set_config('zz.b', public.zz_stripe('k-rf-partial-00000001', 'part1')::text, false) \g /dev/null
select set_config('zz.c', public.zz_stripe('k-rf-handed-over-0001', 'hand1')::text, false) \g /dev/null
select zz_eq('the Stripe order is paid', (select payment_status from public.orders where id = current_setting('zz.a')::uuid), 'paid');

\echo ===== Management cancels a Stripe-paid order
set role authenticated;
select zz_eq('the cancel goes through (it used to stop at refund_requires_provider)',
  zz_admin(format($q$select public.azal_admin_order_cancel(%L,'Kitchen closed early','rf-key-cancel-00000001')$q$, current_setting('zz.a'))), 'ok');
reset role;
select zz_eq('one full refund request, for the whole amount', zz_rq(current_setting('zz.a'), 'amount_cents = (select total_cents from public.orders where id = order_id)'), 'true');
select zz_eq('… against the order''s own payment', zz_rq(current_setting('zz.a'), 'payment_intent'), 'pi_admin1');
select zz_eq('the order is NOT marked refunded before Stripe answers', (select payment_status from public.orders where id = current_setting('zz.a')::uuid), 'paid');
select zz_eq('the cancellation email waits (0033)', (select status from public.order_outbox where order_id = current_setting('zz.a')::uuid and event_type = 'ORDER_CANCELLED'), 'held');
set role authenticated;
select zz_eq('a second refund press while it is pending is refused',
  zz_admin(format($q$select public.azal_admin_order_refund(%L,'again','rf-key-refund-00000002')$q$, current_setting('zz.a'))), 'refund_in_progress');
reset role;
select zz_eq('still exactly one request', (select count(*)::text from public.refund_requests where order_id = current_setting('zz.a')::uuid), '1');

\echo ===== only the service role reaches the requests
set role anon;
select zz_eq('anon cannot read requests', zz_try('select count(*) from public.refund_requests'), '42501');
select zz_eq('anon cannot claim', zz_try('select * from public.azal_refund_claim(5)'), '42501');
reset role; set role authenticated;
select zz_eq('a signed-in user cannot record a refund', zz_try(format($q$select public.azal_refund_result(%L,'succeeded','re_x',1)$q$, gen_random_uuid())), '42501');
reset role;

\echo ===== the function sends it; Stripe answers
set role service_role;
create temp table zz_c as select * from public.azal_refund_claim(10);
select zz_eq('the request is claimed', (select count(*)::text from zz_c where order_id = current_setting('zz.a')::uuid), '1');
select zz_eq('a parallel run gets nothing (leased)', (select count(*)::text from public.azal_refund_claim(10)), '0');
select zz_eq('Stripe says pending: kept, checked again', public.azal_refund_result((select id from zz_c where order_id = current_setting('zz.a')::uuid), 'pending', 're_test_a1'), 'pending');
reset role;
select zz_eq('… still not refunded', (select payment_status from public.orders where id = current_setting('zz.a')::uuid), 'paid');
update public.refund_requests set available_at = now() - interval '1 second' where order_id = current_setting('zz.a')::uuid;
set role service_role;
select zz_eq('the pending refund comes back to be checked', (select count(*)::text from public.azal_refund_claim(10) c where c.order_id = current_setting('zz.a')::uuid), '1');
select zz_eq('a wrong amount from the provider is refused', zz_try(format($q$select public.azal_refund_result(%L,'succeeded','re_test_a1',1)$q$, (select id from zz_c where order_id = current_setting('zz.a')::uuid))), 'amount_mismatch');
select zz_eq('Stripe says succeeded', public.azal_refund_result((select id from zz_c where order_id = current_setting('zz.a')::uuid), 'succeeded', 're_test_a1',
  (select total_cents from public.orders where id = current_setting('zz.a')::uuid)), 'succeeded');
select zz_eq('… recorded once: a repeat changes nothing', public.azal_refund_result((select id from zz_c where order_id = current_setting('zz.a')::uuid), 'succeeded', 're_test_a1', 1), 'already_succeeded');
reset role;
select zz_eq('now the order is refunded', (select payment_status from public.orders where id = current_setting('zz.a')::uuid), 'refunded');
select zz_eq('one refund payment event with Stripe''s id', (select count(*)::text from public.payment_events where order_id = current_setting('zz.a')::uuid and event_type = 'refund_succeeded' and provider_event_id = 're_test_a1'), '1');
select zz_eq('the cancellation email is released with the amount', (select status || ':' || (payload->>'refund_cents') from public.order_outbox where order_id = current_setting('zz.a')::uuid and event_type = 'ORDER_CANCELLED'),
  'queued:' || (select total_cents from public.orders where id = current_setting('zz.a')::uuid));

\echo ===== the customer continues without a missing item: a partial refund, then a later full refund of the rest
set role authenticated;
select zz_eq('the kitchen marks the Chai missing', zz_cook(format($q$select public.azal_kitchen_propose_removal(%L, array[(select id from public.order_items where order_id = %L and item_name_en_snapshot = 'Adeni Chai')])$q$, current_setting('zz.b'), current_setting('zz.b'))), 'ok');
reset role;
select zz_eq('the guest continues', zz_try(format($q$select public.azal_order_removal_answer(%L, true, 'rf@example.invalid')$q$, current_setting('zz.b'))), 'ok');
select zz_eq('a partial request for the Chai with its tax (399 + 52)', zz_rq(current_setting('zz.b'), 'amount_cents', 'partial'), '451');
select zz_eq('no full request', coalesce(zz_rq(current_setting('zz.b'), 'amount_cents', 'full'), 'none'), 'none');
update public.orders set fulfilment_status = 'handed_over', handed_over_at = now() where id = current_setting('zz.b')::uuid;
set role authenticated;
select zz_eq('a goodwill refund later', zz_admin(format($q$select public.azal_admin_order_refund(%L,'Goodwill','rf-key-refund-00000003')$q$, current_setting('zz.b'))), 'ok');
reset role;
select zz_eq('the full request is only what is left, never more than was paid',
  zz_rq(current_setting('zz.b'), 'amount_cents', 'full'),
  ((select sum(amount_cents) from public.payment_events where order_id = current_setting('zz.b')::uuid and event_type = 'payment_succeeded') - 451)::text);

\echo ===== a request that keeps failing stays visible
update public.refund_requests set status = 'queued', available_at = now() - interval '1 second' where order_id = current_setting('zz.b')::uuid and kind = 'partial';
set role service_role;
create temp table zz_d as select * from public.azal_refund_claim(10) where kind = 'partial';
select zz_eq('a Stripe error is recorded as failed', public.azal_refund_result((select id from zz_d), 'failed', null, null, 'stripe_400_charge_already_refunded'), 'failed');
reset role;
select zz_eq('… with its error and a later retry time', zz_rq(current_setting('zz.b'), $$status || ':' || last_error || ':' || (available_at > now())$$, 'partial'), 'failed:stripe_400_charge_already_refunded:true');

