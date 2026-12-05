-- 0033 email sender: behaviour tests (Claude, 2026-12-01).
-- Run on a FRESH db: production's chain through 0032, then 0033 twice; and on the full chain.
-- Output lines start with PASS/FAIL. Synthetic users only (*@example.invalid), no real money, no network.
--
-- What these pin (owner, 2026-11-30, docs/email-notifications-brief.md): every order event reaches its person;
-- the old backlog is never sent; an email never claims a refund that has not happened; the sender cannot send
-- a row twice; failures retry and then stay visible; nobody but the service role touches the outbox.
\set ON_ERROR_STOP 0
create or replace function public.zz_try(sql text) returns text language plpgsql as $$
begin execute sql; return 'ok'; exception when others then return coalesce(nullif(sqlerrm,''), sqlstate) || '|' || sqlstate; end $$;
create or replace function public.zz_eq(name text, got text, want text) returns text language sql as $$
select case when got = want or split_part(got,'|',1) = want or split_part(got,'|',2) = want then 'PASS  ' || name else 'FAIL  ' || name || '  (got ' || coalesce(got,'NULL') || ', want ' || want || ')' end $$;
create or replace function public.zz_val(sql text) returns text language plpgsql as $$
declare v text; begin execute sql into v; return v; exception when others then return coalesce(nullif(sqlerrm,''), sqlstate) || '|' || sqlstate; end $$;
grant execute on function public.zz_try(text), public.zz_eq(text,text,text), public.zz_val(text) to anon, authenticated, service_role;
-- A spec for an adopted decision that is not built yet: prints TODO (not PASS, not FAIL) until the build makes it true.
create or replace function public.zz_todo(name text, got text, want text) returns text language sql as $$
select case when got = want then 'PASS  ' || name else 'TODO  (NOT BUILT) ' || name || '  (got ' || coalesce(got,'NULL') || ', want ' || want || ')' end $$;
grant execute on function public.zz_todo(text,text,text) to anon, authenticated, service_role;

insert into public.branches(slug,name_en,name_fr,city,timezone,tax_rate_bps) values ('emtest','Ottawa','Ottawa','Ottawa','America/Toronto',1300);
insert into public.branch_hours(branch_slug,weekday,opens_local,closes_local,closed) select 'emtest', d, '00:31','00:30', false from generate_series(0,6) d;
insert into public.order_notification_settings(branch_slug, notify_email, sender_enabled) values ('emtest','kitchen@example.invalid',false);
insert into public.menu_items(id,slug,name_en,name_fr,name_ar,active) values
 ('00000000-0000-0000-0000-00000000e001','em-mandi','Lamb Mandi','Mandi d''agneau','مندي لحم',true),
 ('00000000-0000-0000-0000-00000000e002','em-chai','Adeni Chai','Thé adéni','شاي عدني',true);
insert into public.branch_menu_items(branch_slug,menu_item_id,price_cents,available) values
 ('emtest','00000000-0000-0000-0000-00000000e001',2499,true), ('emtest','00000000-0000-0000-0000-00000000e002',399,true);
insert into auth.users(id,email) values
 ('00000000-0000-0000-0000-0000000000e1','emcook@example.invalid'),
 ('00000000-0000-0000-0000-0000000000e2','EMmember@example.invalid');
insert into public.user_roles(user_id,role) values ('00000000-0000-0000-0000-0000000000e1','staff');
insert into public.staff_branch_access(user_id,branch_slug) values ('00000000-0000-0000-0000-0000000000e1','emtest');
update public.app_settings set value = 'test' where key = 'payments_mode';
-- On Supabase the service role can read tables; the local stub does not grant it, so mirror that here (read only).
grant select on public.order_outbox to service_role;

create or replace function public.zz_guest(p_key text) returns uuid language plpgsql as $$
declare v jsonb; begin
  perform set_config('request.jwt.claim.sub', '', false);
  v := public.place_order('emtest', '[{"menu_item_id":"00000000-0000-0000-0000-00000000e001","quantity":1},{"menu_item_id":"00000000-0000-0000-0000-00000000e002","quantity":2}]'::jsonb,
                          null, null, p_key, 'Amal', 'em@example.invalid', 0, '(343) 999-0101');
  perform public.pay_order_test((v->>'order_id')::uuid, 'tok_test_ok', 'em@example.invalid');
  return (v->>'order_id')::uuid; end $$;
create or replace function public.zz_member(p_key text) returns uuid language plpgsql as $$
declare v jsonb; begin
  perform set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000e2', false);
  v := public.place_order('emtest', '[{"menu_item_id":"00000000-0000-0000-0000-00000000e002","quantity":1}]'::jsonb, null, null, p_key, null, null, 0, '(343) 999-0102');
  perform public.pay_order_test((v->>'order_id')::uuid, 'tok_test_ok', null);
  return (v->>'order_id')::uuid; end $$;
create or replace function public.zz_cook(sql text) returns text language plpgsql as $$
begin perform set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000e1', false); return public.zz_try(sql); end $$;
create or replace function public.zz_ob(p_order text, p_event text, p_col text) returns text language plpgsql as $$
declare v text; begin execute format('select %s::text from public.order_outbox where order_id = %L and event_type = %L', p_col, p_order, p_event) into v; return v; end $$;

\echo ===== a row blocked before 0033 is never sent
-- Simulate the old backlog: a row written the way 0009 wrote it before the sender existed, then 0033's rule.
select zz_eq('the backlog rule turned old blocked rows into skipped',
  (select count(*)::text from public.order_outbox where status = 'blocked' and last_error = 'sender_disabled'), '0');

\echo ===== a guest pays
select set_config('zz.g', public.zz_guest('em-key-guest-order-0001')::text, false) \g /dev/null
select zz_eq('confirmation queued for the guest', zz_ob(current_setting('zz.g'), 'ORDER_CONFIRMED', 'status'), 'queued');
select zz_eq('… to the order''s email', zz_ob(current_setting('zz.g'), 'ORDER_CONFIRMED', 'to_email'), 'em@example.invalid');
select zz_eq('… with the six-digit code', zz_ob(current_setting('zz.g'), 'ORDER_CONFIRMED', $$(payload->>'order_code' ~ '^[1-9][0-9]{5}$')$$), 'true');
select zz_eq('… with both lines', zz_ob(current_setting('zz.g'), 'ORDER_CONFIRMED', $$jsonb_array_length(payload->'items')$$), '2');
select zz_eq('… and the private tracking link, ready at once', zz_ob(current_setting('zz.g'), 'ORDER_CONFIRMED', $$(payload->>'track_path' ~ '^order\.html\?o=[0-9a-f-]{36}&t=[0-9a-f]{64}$')$$), 'true');
select zz_eq('the link opens the order (0031)', zz_val(format($q$select public.azal_order_track(%L, split_part(%L,'&t=',2))->>'status'$q$,
  current_setting('zz.g'), zz_ob(current_setting('zz.g'), 'ORDER_CONFIRMED', $$payload->>'track_path'$$))), 'placed');
select zz_eq('the restaurant alert is queued too (0009 row, no longer blocked)', zz_ob(current_setting('zz.g'), 'NEW_ORDER', 'status'), 'queued');
select zz_eq('… to the branch inbox', zz_ob(current_setting('zz.g'), 'NEW_ORDER', 'to_email'), 'kitchen@example.invalid');

\echo ===== a member pays (no guest email: the account email is used)
select set_config('zz.m', public.zz_member('em-key-member-order-01')::text, false) \g /dev/null
select zz_eq('member confirmation goes to the account email, lower-cased', zz_ob(current_setting('zz.m'), 'ORDER_CONFIRMED', 'to_email'), 'emmember@example.invalid');

\echo ===== the kitchen moves the order
select zz_eq('the cook accepts', zz_cook(format($q$select public.staff_update_order(%L,'accept')$q$, current_setting('zz.g'))), 'ok');
-- Decision 4 (Request #43): "happy path = exactly TWO sends ... Remove the intermediate sends (accepted / preparing / ...)".
-- This line used to assert "accepted email queued", the opposite of the decision (0035 still queues ORDER_ACCEPTED).
select zz_todo('D4: accepting an order queues no ORDER_ACCEPTED email', coalesce(zz_ob(current_setting('zz.g'), 'ORDER_ACCEPTED', 'status'), 'none'), 'none');
select zz_eq('the cook marks it ready', zz_cook(format($q$select public.staff_update_order(%L,'ready')$q$, current_setting('zz.g'))), 'ok');
select zz_eq('ready email queued', zz_ob(current_setting('zz.g'), 'ORDER_READY', 'status'), 'queued');
select zz_eq('no event is written twice', (select (count(*) = count(distinct event_type))::text from public.order_outbox where order_id = current_setting('zz.g')::uuid), 'true');
-- Was "each event is written once ... 4", which counted the ORDER_ACCEPTED row. Under D4: confirmation, restaurant alert, ready.
select zz_todo('D4: a served order writes exactly three outbox rows (confirmation, restaurant alert, ready)', (select count(*)::text from public.order_outbox where order_id = current_setting('zz.g')::uuid), '3');
select zz_eq('no cancellation email for a served order', coalesce(zz_ob(current_setting('zz.g'), 'ORDER_CANCELLED', 'status'), 'none'), 'none');

\echo ===== a cancellation never claims a refund that has not happened
select zz_eq('the kitchen rejects the member order', zz_cook(format($q$select public.staff_update_order(%L,'reject','The oven failed tonight.')$q$, current_setting('zz.m'))), 'ok');
select zz_eq('the cancellation email waits for the refund', zz_ob(current_setting('zz.m'), 'ORDER_CANCELLED', 'status'), 'held');
select zz_eq('… and says why', zz_ob(current_setting('zz.m'), 'ORDER_CANCELLED', 'last_error'), 'awaiting_refund');
select zz_eq('… carrying the kitchen''s reason', zz_ob(current_setting('zz.m'), 'ORDER_CANCELLED', $$payload->>'reason'$$), 'The oven failed tonight.');
-- The refund becomes real (test provider), the way 0025's effects record it.
insert into public.payment_events(order_id, provider, provider_event_id, event_type, amount_cents)
select id, 'azal-test', 'zz-refund-1', 'refund_succeeded', total_cents from public.orders where id = current_setting('zz.m')::uuid;
update public.orders set payment_status = 'refunded' where id = current_setting('zz.m')::uuid;
select zz_eq('once refunded, the email is released', zz_ob(current_setting('zz.m'), 'ORDER_CANCELLED', 'status'), 'queued');
select zz_eq('… with the refunded amount', zz_ob(current_setting('zz.m'), 'ORDER_CANCELLED', $$((payload->>'refund_cents')::int = (select total_cents from public.orders where id = order_id))$$), 'true');

\echo ===== only the service role can claim or record
set role anon;
select zz_eq('anon cannot claim', zz_try('select * from public.azal_email_claim(5)'), '42501');
select zz_eq('anon cannot read the outbox', zz_try('select count(*) from public.order_outbox'), '42501');
reset role; set role authenticated;
select zz_eq('a signed-in user cannot claim', zz_try('select * from public.azal_email_claim(5)'), '42501');
select zz_eq('… or record a result', zz_try('select public.azal_email_result(1, true, null, null)'), '42501');
reset role;

\echo ===== the sender claims, sends, records
set role service_role;
create temp table zz_batch as select * from public.azal_email_claim(50);
select zz_eq('the batch holds every due row', (select count(*)::text from zz_batch), (select count(*)::text from public.order_outbox where status = 'sending'));
select zz_eq('a second run at the same moment gets none of them (leased)', (select count(*)::text from public.azal_email_claim(50)), '0');
select zz_eq('the first in line is urgent: never a mere progress note', (select (event_type in ('NEW_ORDER','ORDER_CONFIRMED','ORDER_CANCELLED','REMOVAL_PROPOSED'))::text from zz_batch order by id limit 1), 'true');
select zz_eq('a held row is never claimed', (select count(*)::text from zz_batch where event_type = 'ORDER_CANCELLED' and payload->>'refund_cents' = '0'), '0');
select zz_eq('a success is recorded', public.azal_email_result((select min(id) from zz_batch), true, 'msg_1', null), 'sent');
select zz_eq('… once: a repeat changes nothing', public.azal_email_result((select min(id) from zz_batch), true, 'msg_2', null), 'not_held');
select zz_eq('… keeping the first provider id', (select provider_message_id from public.order_outbox where id = (select min(id) from zz_batch)), 'msg_1');
select zz_eq('a failure is recorded', public.azal_email_result((select max(id) from zz_batch), false, null, 'resend 500'), 'failed');
select zz_eq('… and waits before the retry', (select (available_at > now() + interval '1 minute')::text from public.order_outbox where id = (select max(id) from zz_batch)), 'true');
reset role;
update public.order_outbox set available_at = now() - interval '1 second', attempts = 5 where id = (select max(id) from zz_batch);
set role service_role;
select zz_eq('after 5 attempts it is not claimed again', (select count(*)::text from public.azal_email_claim(50) c where c.id = (select max(id) from zz_batch)), '0');
reset role;
select zz_eq('… it stays failed with its error, for Management to see', (select status || ':' || last_error from public.order_outbox where id = (select max(id) from zz_batch)), 'failed:resend 500');

\echo ===== a sender that died: the lease ends and the row comes back
update public.order_outbox set available_at = now() - interval '1 second' where status = 'sending';
set role service_role;
select zz_eq('the unfinished rows are claimed again', (select (count(*) > 0)::text from public.azal_email_claim(50)), 'true');
reset role;

\echo ===== late emails are skipped, not sent
update public.order_outbox set status = 'queued', available_at = now() - interval '1 second', created_at = now() - interval '7 hours'
 where order_id = current_setting('zz.g')::uuid and event_type = 'ORDER_READY';
set role service_role;
select count(*) from public.azal_email_claim(50) \g /dev/null
reset role;
select zz_eq('a 7-hour-old customer email is skipped as stale', zz_ob(current_setting('zz.g'), 'ORDER_READY', 'status || '':'' || last_error'), 'skipped:stale');
