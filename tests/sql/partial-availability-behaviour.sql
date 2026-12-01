-- 0029 partial availability: behaviour tests (Claude, 2026-11-30).
-- Run on a FRESH db: production's chain through 0028, then 0029 twice; and on the full chain.
-- Output lines start with PASS/FAIL. Synthetic users only (*@example.invalid), test money only.
--
-- What these pin (owner's rule, concept 2026-11-30): the kitchen marks the items it cannot make; the customer
-- (member, or guest by the email link or their own email) continues without them, which takes them out, refunds
-- the difference with tax and lets the kitchen go ahead, or cancels the whole order with a full refund; with no
-- answer in 10 minutes the order is cancelled and refunded. Nobody else can see or answer; the kitchen cannot
-- move the order forward while the customer decides; points settle on what the customer received.
\set ON_ERROR_STOP 0
create or replace function public.zz_try(sql text) returns text language plpgsql as $$
begin execute sql; return 'ok'; exception when others then return coalesce(nullif(sqlerrm,''), sqlstate) || '|' || sqlstate; end $$;
create or replace function public.zz_eq(name text, got text, want text) returns text language sql as $$
select case when got = want or split_part(got,'|',1) = want or split_part(got,'|',2) = want then 'PASS  ' || name else 'FAIL  ' || name || '  (got ' || coalesce(got,'NULL') || ', want ' || want || ')' end $$;
grant execute on function public.zz_try(text), public.zz_eq(text,text,text) to anon, authenticated;
create or replace function public.zz_as(p_user text) returns void language sql as $$ select set_config('request.jwt.claim.sub', p_user, false) $$;

insert into public.branches(slug,name_en,name_fr,city,timezone,tax_rate_bps) values ('patest','Test','Test','Ottawa','America/Toronto',1300);
insert into public.branch_hours(branch_slug,weekday,opens_local,closes_local,closed) select 'patest', d, '00:31','00:30', false from generate_series(0,6) d;
insert into public.menu_items(id,slug,name_en,name_fr,name_ar,active) values
 ('00000000-0000-0000-0000-00000000f001','pa-mandi','Lamb Mandi','Mandi d''agneau','مندي لحم',true),
 ('00000000-0000-0000-0000-00000000f002','pa-chai','Adeni Chai','Thé adéni','شاي عدني',true),
 ('00000000-0000-0000-0000-00000000f003','pa-hummus','Hummus','Houmous','حمص',true);
insert into public.branch_menu_items(branch_slug,menu_item_id,price_cents,available) values
 ('patest','00000000-0000-0000-0000-00000000f001',2499,true),('patest','00000000-0000-0000-0000-00000000f002',451,true),('patest','00000000-0000-0000-0000-00000000f003',902,true);
insert into auth.users(id,email) values ('00000000-0000-0000-0000-0000000000d1','pacook@example.invalid'),('00000000-0000-0000-0000-0000000000d2','pastranger@example.invalid');
insert into public.user_roles(user_id,role) values ('00000000-0000-0000-0000-0000000000d1','staff');
insert into public.staff_branch_access(user_id,branch_slug) values ('00000000-0000-0000-0000-0000000000d1','patest');
update public.app_settings set value = 'test' where key = 'payments_mode';

-- A paid guest order: 2x Mandi, 1x Chai, 1x Hummus = 4998 + 451 + 902 = 6351, tax 826, total 7177.
create or replace function public.zz_paid(p_key text) returns uuid language plpgsql as $$
declare v jsonb; begin
  v := public.place_order('patest','[{"menu_item_id":"00000000-0000-0000-0000-00000000f001","quantity":2},{"menu_item_id":"00000000-0000-0000-0000-00000000f002","quantity":1},{"menu_item_id":"00000000-0000-0000-0000-00000000f003","quantity":1}]',
        null, null, p_key, 'Amal','pa@example.invalid',0,'(343) 999-0101');
  perform public.pay_order_test((v->>'order_id')::uuid,'tok_test_ok','pa@example.invalid');
  return (v->>'order_id')::uuid; end $$;
grant execute on function public.zz_paid(text) to anon, authenticated;
create or replace function public.zz_item(p_order uuid, p_slug text) returns uuid language sql security definer as $$
  select oi.id from public.order_items oi join public.menu_items m on m.id = oi.menu_item_id where oi.order_id = p_order and m.slug = p_slug $$;
create or replace function public.zz_token(p_order uuid) returns text language sql security definer as $$
  select split_part(payload->>'order_path', '&t=', 2) from public.order_outbox where order_id = p_order and event_type = 'REMOVAL_PROPOSED' $$;
grant execute on function public.zz_item(uuid,text), public.zz_token(uuid) to anon, authenticated;

select zz_as(''); set role anon;
select set_config('zz.a', public.zz_paid('pa-key-order-a-0001')::text, false) \g /dev/null
select set_config('zz.b', public.zz_paid('pa-key-order-b-0001')::text, false) \g /dev/null
select set_config('zz.c', public.zz_paid('pa-key-order-c-0001')::text, false) \g /dev/null
select set_config('zz.d', public.zz_paid('pa-key-order-d-0001')::text, false) \g /dev/null
reset role;
select zz_eq('fixture: the order totals 71.77', (select total_cents::text from public.orders where id = current_setting('zz.a')::uuid), '7177');

\echo ===== who may propose
select zz_as(''); set role anon;
select zz_eq('anonymous: cannot propose', zz_try(format($q$select public.azal_kitchen_propose_removal(%L, array[%L]::uuid[])$q$, current_setting('zz.a'), public.zz_item(current_setting('zz.a')::uuid,'pa-chai'))), '42501');
reset role;
select zz_as('00000000-0000-0000-0000-0000000000d2'); set role authenticated;
select zz_eq('a stranger: cannot propose', zz_try(format($q$select public.azal_kitchen_propose_removal(%L, array[%L]::uuid[])$q$, current_setting('zz.a'), public.zz_item(current_setting('zz.a')::uuid,'pa-chai'))), 'not_allowed');
reset role;

\echo ===== what may be proposed
select zz_as('00000000-0000-0000-0000-0000000000d1'); set role authenticated;
select zz_eq('nothing marked is refused', zz_try(format($q$select public.azal_kitchen_propose_removal(%L, '{}'::uuid[])$q$, current_setting('zz.a'))), 'invalid_items');
select zz_eq('an item of another order is refused', zz_try(format($q$select public.azal_kitchen_propose_removal(%L, array[%L]::uuid[])$q$, current_setting('zz.a'), public.zz_item(current_setting('zz.b')::uuid,'pa-chai'))), 'invalid_items');
select zz_eq('every item missing is a rejection, not a proposal', zz_try(format($q$select public.azal_kitchen_propose_removal(%L, array(select id from public.order_items where order_id = %L))$q$, current_setting('zz.a'), current_setting('zz.a'))), 'nothing_left');
select zz_eq('the kitchen marks the Chai as missing', zz_try(format($q$select public.azal_kitchen_propose_removal(%L, array[%L]::uuid[], 15)$q$, current_setting('zz.a'), public.zz_item(current_setting('zz.a')::uuid,'pa-chai'))), 'ok');
reset role;
select zz_eq('refund = Chai with tax: 7177 - (5900 + 767) = 510', (select removal_refund_cents::text from public.orders where id = current_setting('zz.a')::uuid), '510');
select zz_eq('the customer has about 10 minutes', (select (removal_deadline between now() + interval '9 minutes' and now() + interval '11 minutes')::text from public.orders where id = current_setting('zz.a')::uuid), 'true');
select zz_eq('only the Chai is marked missing, so the kitchen card can name it', (select string_agg(item_name_en_snapshot, ',') from public.order_items where order_id = current_setting('zz.a')::uuid and missing_at is not null), 'Adeni Chai');
select zz_eq('nothing is taken out yet', (select count(*)::text from public.order_items where order_id = current_setting('zz.a')::uuid and removed_at is not null), '0');
select zz_eq('the email is queued (blocked until a sender exists, queued once 0033 adds one) with a link holding a secret',
  (select (status = case when to_regprocedure('public.azal_email_claim(integer)') is null then 'blocked' else 'queued' end and to_email = 'pa@example.invalid' and length(public.zz_token(order_id)) = 64)::text from public.order_outbox where order_id = current_setting('zz.a')::uuid and event_type = 'REMOVAL_PROPOSED'), 'true');
select zz_eq('the secret itself is not stored on the order', (select (removal_token_hash <> public.zz_token(id))::text from public.orders where id = current_setting('zz.a')::uuid), 'true');
select zz_as('00000000-0000-0000-0000-0000000000d1'); set role authenticated;
select zz_eq('a second proposal is refused', zz_try(format($q$select public.azal_kitchen_propose_removal(%L, array[%L]::uuid[])$q$, current_setting('zz.a'), public.zz_item(current_setting('zz.a')::uuid,'pa-hummus'))), 'already_proposed');
select zz_eq('the kitchen cannot accept while the customer decides', zz_try(format($q$select public.staff_update_order(%L,'accept')$q$, current_setting('zz.a'))), 'awaiting_customer');
reset role;

\echo ===== who may see and answer
select zz_as(''); set role anon;
select zz_eq('a wrong secret sees nothing', zz_try(format($q$select public.azal_order_removal(%L, %L)$q$, current_setting('zz.a'), repeat('a',64))), 'order_not_found');
select zz_eq('no secret sees nothing', zz_try(format($q$select public.azal_order_removal(%L)$q$, current_setting('zz.a'))), 'order_not_found');
select zz_eq('a wrong secret cannot answer', zz_try(format($q$select public.azal_order_removal_answer(%L, true, %L)$q$, current_setting('zz.a'), 'other@example.invalid')), 'order_not_found');
select zz_eq('the guest, by their own email, sees the missing Chai',
  (select (r->'items'->0->>'name_en') || '/' || (r->>'state') || '/' || (r->>'new_total_cents') from (select public.azal_order_removal(current_setting('zz.a')::uuid, 'PA@example.invalid ') r) x), 'Adeni Chai/pending/6667');
select zz_eq('the email link secret works too', zz_try(format($q$select public.azal_order_removal(%L, %L)$q$, current_setting('zz.a'), public.zz_token(current_setting('zz.a')::uuid))), 'ok');

\echo ===== continue without it
select zz_eq('the guest continues (email link)', zz_try(format($q$select public.azal_order_removal_answer(%L, true, %L)$q$, current_setting('zz.a'), public.zz_token(current_setting('zz.a')::uuid))), 'ok');
select zz_eq('a second answer is refused', zz_try(format($q$select public.azal_order_removal_answer(%L, false, %L)$q$, current_setting('zz.a'), public.zz_token(current_setting('zz.a')::uuid))), 'already_answered');
reset role;
select zz_eq('the order is accepted and totals what the customer receives (5900 + 767 = 6667)',
  (select fulfilment_status || '/' || removal_state || '/' || subtotal_cents || '/' || tax_cents || '/' || total_cents from public.orders where id = current_setting('zz.a')::uuid), 'accepted/accepted/5900/767/6667');
select zz_eq('only the Chai is taken out', (select string_agg(item_name_en_snapshot, ',') from public.order_items where order_id = current_setting('zz.a')::uuid and removed_at is not null), 'Adeni Chai');
select zz_eq('the kitchen''s 15 minutes start now', (select (ready_by between now() + interval '14 minutes' and now() + interval '16 minutes')::text from public.orders where id = current_setting('zz.a')::uuid), 'true');
select zz_eq('the 5.10 is refunded (test money)', (select string_agg(event_type || ':' || amount_cents, ',') from public.payment_events where order_id = current_setting('zz.a')::uuid and event_type like '%refund%'), 'partial_refund_succeeded:510');
select zz_eq('payment stays paid (the order goes ahead)', (select payment_status from public.orders where id = current_setting('zz.a')::uuid), 'paid');
select zz_as('00000000-0000-0000-0000-0000000000d1'); set role authenticated;
select zz_eq('the kitchen moves it on: ready', zz_try(format($q$select public.staff_update_order(%L,'ready')$q$, current_setting('zz.a'))), 'ok');
select zz_eq('… and hands it over', zz_try(format($q$select public.staff_update_order(%L,'hand_over')$q$, current_setting('zz.a'))), 'ok');
reset role;
select zz_eq('points settle on what the customer received (5900 → 590)', (select points::text from public.points_claims where order_id = current_setting('zz.a')::uuid), '590');

\echo ===== cancel the whole order
select zz_as('00000000-0000-0000-0000-0000000000d1'); set role authenticated;
select public.azal_kitchen_propose_removal(current_setting('zz.b')::uuid, array[public.zz_item(current_setting('zz.b')::uuid,'pa-hummus')]) \g /dev/null
reset role;
select zz_as(''); set role anon;
select zz_eq('the guest cancels the whole order', zz_try(format($q$select public.azal_order_removal_answer(%L, false, %L)$q$, current_setting('zz.b'), 'pa@example.invalid')), 'ok');
reset role;
select zz_eq('cancelled, refused, refunded in full', (select fulfilment_status || '/' || removal_state || '/' || payment_status from public.orders where id = current_setting('zz.b')::uuid), 'cancelled/refused/refunded');
select zz_eq('the full 71.77 is refunded', (select string_agg(event_type || ':' || amount_cents, ',') from public.payment_events where order_id = current_setting('zz.b')::uuid and event_type like '%refund%'), 'refund_succeeded:7177');
select zz_eq('nothing is taken out of a cancelled order', (select count(*)::text from public.order_items where order_id = current_setting('zz.b')::uuid and removed_at is not null), '0');

\echo ===== no answer in 10 minutes
select zz_as('00000000-0000-0000-0000-0000000000d1'); set role authenticated;
select public.azal_kitchen_propose_removal(current_setting('zz.c')::uuid, array[public.zz_item(current_setting('zz.c')::uuid,'pa-chai')]) \g /dev/null
select public.azal_kitchen_propose_removal(current_setting('zz.d')::uuid, array[public.zz_item(current_setting('zz.d')::uuid,'pa-chai')]) \g /dev/null
reset role;
update public.orders set removal_deadline = now() - interval '1 second' where id in (current_setting('zz.c')::uuid, current_setting('zz.d')::uuid);
select zz_as(''); set role anon;
select zz_eq('a late answer finds the order expired', zz_try(format($q$select public.azal_order_removal_answer(%L, true, %L)$q$, current_setting('zz.c'), 'pa@example.invalid')), 'already_answered');
select zz_eq('… cancelled and refunded in full', (select r->>'state' || '/' || (r->>'fulfilment_status') from (select public.azal_order_removal(current_setting('zz.c')::uuid, 'pa@example.invalid') r) x), 'expired/cancelled');
reset role;
select zz_eq('the expired order is refunded', (select payment_status from public.orders where id = current_setting('zz.c')::uuid), 'refunded');
select zz_as('00000000-0000-0000-0000-0000000000d1'); set role authenticated;
select zz_eq('the kitchen screen settles the other expired one', (select public.azal_kitchen_settle_removals('patest')::text), '1');
reset role;
select zz_eq('… cancelled with the no-answer reason', (select fulfilment_status || '/' || removal_state || ': ' || cancel_reason from public.orders where id = current_setting('zz.d')::uuid), 'cancelled/expired: No answer within 10 minutes: part of the order was unavailable.');
