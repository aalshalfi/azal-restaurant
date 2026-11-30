-- 0023 options + Stripe test mode: behaviour tests. Run on a FRESH db after stub + 0001 baseline +
-- 0002..0021 + 0022 (test-payment guard) + 0023. Output lines start with PASS/FAIL. Synthetic users only (*@example.invalid),
-- synthetic Stripe ids (cs_test_*, evt_*), no network and no real money anywhere.
--
-- What these pin: the browser says WHICH options, never what they cost; every choice is checked
-- against the dish's own groups; the receipt and the kitchen get the options; and a Stripe payment
-- is accepted only for the session recorded for that order, at exactly the order's amount, once.
\set ON_ERROR_STOP 0
create or replace function public.zz_try(sql text) returns text language plpgsql as $$
begin execute sql; return 'ok'; exception when others then return coalesce(nullif(sqlerrm,''), sqlstate) || '|' || sqlstate; end $$;
create or replace function public.zz_eq(name text, got text, want text) returns text language sql as $$
select case when got = want or split_part(got,'|',1) = want or split_part(got,'|',2) = want then 'PASS  ' || name else 'FAIL  ' || name || '  (got ' || coalesce(got,'NULL') || ', want ' || want || ')' end $$;
grant execute on function public.zz_try(text), public.zz_eq(text,text,text) to anon, authenticated, service_role;

-- Fixtures: a branch open around the clock. Mandi $15.55 with Size (required: Quarter +0, Half +8.40),
-- Extra toppings (max 3, +0.95 each), Extra Sahawiq (one option, up to 10 per dish, +0.95).
-- A retired option, an option not offered at this branch, and a second dish with no options.
insert into public.branches(slug,name_en,name_fr,city,timezone,tax_rate_bps)
 values ('opttest','Test','Test','Ottawa','America/Toronto',1300);
insert into public.branch_hours(branch_slug,weekday,opens_local,closes_local,closed)
 select 'opttest', d, '00:31','00:30', false from generate_series(0,6) d;
insert into public.menu_items(id,slug,name_en,name_fr,name_ar,active) values
 ('00000000-0000-0000-0000-00000000c001','opt-mandi','Chicken Mandi','Mandi au poulet','مندي دجاج',true),
 ('00000000-0000-0000-0000-00000000c002','opt-chai','Adeni Chai','Thé adeni','شاي عدني',true);
insert into public.branch_menu_items(branch_slug,menu_item_id,price_cents,available) values
 ('opttest','00000000-0000-0000-0000-00000000c001',1555,true),
 ('opttest','00000000-0000-0000-0000-00000000c002',450,true);
insert into public.menu_item_option_groups(id,menu_item_id,name_en,name_fr,name_ar,required,min_select,max_select,sort_order) values
 ('00000000-0000-0000-0000-00000000d001','00000000-0000-0000-0000-00000000c001','Size','Taille','الحجم',true,1,1,10),
 ('00000000-0000-0000-0000-00000000d002','00000000-0000-0000-0000-00000000c001','Extra toppings','Garnitures','إضافات',false,0,3,20),
 ('00000000-0000-0000-0000-00000000d003','00000000-0000-0000-0000-00000000c001','Extra Sahawiq','Sahawiq','سحاوق',false,0,10,30);
insert into public.menu_item_options(id,group_id,name_en,name_fr,name_ar,max_quantity,active,sort_order) values
 ('00000000-0000-0000-0000-00000000e001','00000000-0000-0000-0000-00000000d001','Quarter','Quart','ربع',1,true,10),
 ('00000000-0000-0000-0000-00000000e002','00000000-0000-0000-0000-00000000d001','Half','Moitié','نصف',1,true,20),
 ('00000000-0000-0000-0000-00000000e003','00000000-0000-0000-0000-00000000d002','Fried Onions','Oignons frits','بصل مقلي',1,true,10),
 ('00000000-0000-0000-0000-00000000e004','00000000-0000-0000-0000-00000000d002','Sliced Almonds','Amandes','لوز',1,true,20),
 ('00000000-0000-0000-0000-00000000e005','00000000-0000-0000-0000-00000000d002','Raisins','Raisins secs','زبيب',1,true,30),
 ('00000000-0000-0000-0000-00000000e006','00000000-0000-0000-0000-00000000d002','Retired','Retiré','متوقف',1,false,40),
 ('00000000-0000-0000-0000-00000000e007','00000000-0000-0000-0000-00000000d002','Not here','Pas ici','ليس هنا',1,true,50),
 ('00000000-0000-0000-0000-00000000e008','00000000-0000-0000-0000-00000000d003','Extra Sahawiq','Sahawiq','سحاوق',10,true,10);
insert into public.branch_option_prices(branch_slug,option_id,price_delta_cents) values
 ('opttest','00000000-0000-0000-0000-00000000e001',0), ('opttest','00000000-0000-0000-0000-00000000e002',840),
 ('opttest','00000000-0000-0000-0000-00000000e003',95), ('opttest','00000000-0000-0000-0000-00000000e004',95),
 ('opttest','00000000-0000-0000-0000-00000000e005',95), ('opttest','00000000-0000-0000-0000-00000000e006',95),
 ('opttest','00000000-0000-0000-0000-00000000e008',95);
insert into auth.users(id,email) values ('00000000-0000-0000-0000-0000000000f1','optm1@example.invalid');
insert into public.points_ledger(user_id,event_key,entry_type,delta_points,reason)
 values ('00000000-0000-0000-0000-0000000000f1','seed:optm1','earn',25000,'fixture');

-- A tiny helper: place a guest order with the given items JSON and idempotency key.
create or replace function public.zz_place(p_items text, p_key text) returns jsonb language sql as $$
  select public.place_order('opttest', p_items::jsonb, null, null, p_key, 'Amal', 'optg@example.invalid', 0, '(343) 999-0101') $$;
grant execute on function public.zz_place(text,text) to anon;

\echo ===== the payment flow the page is told about
select zz_eq('payments_mode ships off and the page is told off', public.azal_payments_mode()->>'mode', 'off');
-- An unknown mode latches the database for good (0022), so it is tried inside a transaction that is undone.
begin;
update public.app_settings set value = 'banana' where key = 'payments_mode';
select zz_eq('an unknown mode is reported as off, never passed through', public.azal_payments_mode()->>'mode', 'off');
rollback;
select zz_eq('entering stripe_test later does not count as going live (the latch stays open)', (select locked::text from public.azal_payments_lock where id), 'false');
update public.app_settings set value = 'test' where key = 'payments_mode';
select zz_eq('the fake-card mode is reported as test', public.azal_payments_mode()->>'mode', 'test');

\echo ===== options are priced by the server
set role anon;
select zz_place('[{"menu_item_id":"00000000-0000-0000-0000-00000000c001","quantity":2,"options":[
  {"option_id":"00000000-0000-0000-0000-00000000e002"},{"option_id":"00000000-0000-0000-0000-00000000e003"},
  {"option_id":"00000000-0000-0000-0000-00000000e008","quantity":3}]}]', 'opt-key-000000000001') as r \gset o1_
-- One Half Mandi with onions and 3 Sahawiq: 15.55 + 8.40 + 0.95 + 3 x 0.95 = 27.75; two of them = 55.50.
select zz_eq('subtotal = 2 x (15.55 + 8.40 + 0.95 + 3 x 0.95) = $55.50', (:'o1_r'::jsonb)->>'subtotal_cents', '5550');
select zz_eq('HST is on the food with its extras, $7.22', (:'o1_r'::jsonb)->>'tax_cents', '722');
select zz_eq('total = $62.72', (:'o1_r'::jsonb)->>'total_cents', '6272');
reset role;
select zz_eq('the order line carries the configured unit price, $27.75',
  (select unit_price_cents || '/' || quantity || '/' || line_total_cents from public.order_items where order_id = ((:'o1_r'::jsonb)->>'order_id')::uuid), '2775/2/5550');
select zz_eq('the options are snapshotted for one dish',
  (select string_agg(x.option_name_en_snapshot || ' x' || x.quantity || ' ' || x.line_delta_cents, ', ' order by x.option_name_en_snapshot)
     from public.order_item_options x join public.order_items i on i.id = x.order_item_id
    where i.order_id = ((:'o1_r'::jsonb)->>'order_id')::uuid),
  'Extra Sahawiq x3 285, Fried Onions x1 95, Half x1 840');
select zz_eq('the options keep their option id and Arabic name',
  (select count(*) from public.order_item_options x join public.order_items i on i.id = x.order_item_id
    where i.order_id = ((:'o1_r'::jsonb)->>'order_id')::uuid and x.option_id is not null and x.option_name_ar_snapshot <> '')::text, '3');
select zz_eq('the receipt lists the options under the dish',
  (select string_agg(o->>'name_en', '+' order by o->>'name_en') from jsonb_array_elements(
     (public.azal_receipt(((:'o1_r'::jsonb)->>'order_id')::uuid, 'optg@example.invalid')->'lines'->0->'options')) o),
  'Extra Sahawiq+Fried Onions+Half');

set role anon;
\echo ===== the same dish with different options stays two lines; listing order never matters
select zz_place('[{"menu_item_id":"00000000-0000-0000-0000-00000000c001","quantity":1,"options":[{"option_id":"00000000-0000-0000-0000-00000000e001"}]},
  {"menu_item_id":"00000000-0000-0000-0000-00000000c001","quantity":1,"options":[{"option_id":"00000000-0000-0000-0000-00000000e002"}]},
  {"menu_item_id":"00000000-0000-0000-0000-00000000c002","quantity":1}]', 'opt-key-000000000002') as r \gset o2_
select zz_eq('Quarter + Half + chai = 15.55 + 23.95 + 4.50 = $44.00', (:'o2_r'::jsonb)->>'subtotal_cents', '4400');
reset role;
select zz_eq('two Mandi lines and one chai line', (select count(*) from public.order_items where order_id = ((:'o2_r'::jsonb)->>'order_id')::uuid)::text, '3');
set role anon;
select zz_eq('a retry with the options listed in another order replays the same order',
  ((zz_place('[{"menu_item_id":"00000000-0000-0000-0000-00000000c001","quantity":2,"options":[
  {"option_id":"00000000-0000-0000-0000-00000000e008","quantity":3},{"option_id":"00000000-0000-0000-0000-00000000e003"},
  {"option_id":"00000000-0000-0000-0000-00000000e002"}]}]', 'opt-key-000000000001')->>'order_id') = ((:'o1_r'::jsonb)->>'order_id'))::text, 'true');
select zz_eq('a retry with different options under the same key is a conflict, not a replay',
  zz_try($$select zz_place('[{"menu_item_id":"00000000-0000-0000-0000-00000000c001","quantity":2,"options":[{"option_id":"00000000-0000-0000-0000-00000000e001"}]}]', 'opt-key-000000000001')$$),
  'idempotency_conflict');
select zz_eq('the same option listed twice is merged into one quantity',
  (zz_place('[{"menu_item_id":"00000000-0000-0000-0000-00000000c001","quantity":1,"options":[{"option_id":"00000000-0000-0000-0000-00000000e001"},
   {"option_id":"00000000-0000-0000-0000-00000000e008"},{"option_id":"00000000-0000-0000-0000-00000000e008","quantity":2}]}]', 'opt-key-000000000003')->>'subtotal_cents'), '1840');

\echo ===== every choice is checked against the dish
select zz_eq('a dish with a required group cannot be ordered without a choice',
  zz_try($$select zz_place('[{"menu_item_id":"00000000-0000-0000-0000-00000000c001","quantity":1}]', 'opt-key-000000000010')$$), 'options_required');
select zz_eq('two sizes at once is too many',
  zz_try($$select zz_place('[{"menu_item_id":"00000000-0000-0000-0000-00000000c001","quantity":1,"options":[{"option_id":"00000000-0000-0000-0000-00000000e001"},{"option_id":"00000000-0000-0000-0000-00000000e002"}]}]', 'opt-key-000000000011')$$), 'options_too_many');
select zz_eq('a group maximum is enforced (4 toppings where 3 are allowed)',
  zz_try($$select zz_place('[{"menu_item_id":"00000000-0000-0000-0000-00000000c001","quantity":1,"options":[{"option_id":"00000000-0000-0000-0000-00000000e001"},{"option_id":"00000000-0000-0000-0000-00000000e003"},{"option_id":"00000000-0000-0000-0000-00000000e004"},{"option_id":"00000000-0000-0000-0000-00000000e005"},{"option_id":"00000000-0000-0000-0000-00000000e003"}]}]', 'opt-key-000000000012')$$), 'options_too_many');
select zz_eq('an option''s own maximum is enforced (two of a once-only topping)',
  zz_try($$select zz_place('[{"menu_item_id":"00000000-0000-0000-0000-00000000c001","quantity":1,"options":[{"option_id":"00000000-0000-0000-0000-00000000e001"},{"option_id":"00000000-0000-0000-0000-00000000e003","quantity":2}]}]', 'opt-key-000000000013')$$), 'options_too_many');
select zz_eq('11 Sahawiq where 10 are allowed is too many',
  zz_try($$select zz_place('[{"menu_item_id":"00000000-0000-0000-0000-00000000c001","quantity":1,"options":[{"option_id":"00000000-0000-0000-0000-00000000e001"},{"option_id":"00000000-0000-0000-0000-00000000e008","quantity":11}]}]', 'opt-key-000000000014')$$), 'options_too_many');
select zz_eq('a retired option is refused',
  zz_try($$select zz_place('[{"menu_item_id":"00000000-0000-0000-0000-00000000c001","quantity":1,"options":[{"option_id":"00000000-0000-0000-0000-00000000e001"},{"option_id":"00000000-0000-0000-0000-00000000e006"}]}]', 'opt-key-000000000015')$$), 'option_unavailable');
select zz_eq('an option this branch does not offer is refused (no price row is never a free extra)',
  zz_try($$select zz_place('[{"menu_item_id":"00000000-0000-0000-0000-00000000c001","quantity":1,"options":[{"option_id":"00000000-0000-0000-0000-00000000e001"},{"option_id":"00000000-0000-0000-0000-00000000e007"}]}]', 'opt-key-000000000016')$$), 'option_unavailable');
select zz_eq('another dish''s option cannot be put on this one',
  zz_try($$select zz_place('[{"menu_item_id":"00000000-0000-0000-0000-00000000c002","quantity":1,"options":[{"option_id":"00000000-0000-0000-0000-00000000e002"}]}]', 'opt-key-000000000017')$$), 'option_unavailable');
select zz_eq('an option id that does not exist is refused',
  zz_try($$select zz_place('[{"menu_item_id":"00000000-0000-0000-0000-00000000c002","quantity":1,"options":[{"option_id":"00000000-0000-0000-0000-0000000fffff"}]}]', 'opt-key-000000000018')$$), 'option_unavailable');
select zz_eq('options that are not an array are refused',
  zz_try($$select zz_place('[{"menu_item_id":"00000000-0000-0000-0000-00000000c002","quantity":1,"options":"half"}]', 'opt-key-000000000019')$$), 'invalid_options');
select zz_eq('an option with a price in it is refused, not read',
  zz_try($$select zz_place('[{"menu_item_id":"00000000-0000-0000-0000-00000000c002","quantity":1,"options":[{"option_id":"bad","price_cents":0}]}]', 'opt-key-000000000020')$$), 'invalid_options');
select zz_eq('a zero option quantity is refused',
  zz_try($$select zz_place('[{"menu_item_id":"00000000-0000-0000-0000-00000000c001","quantity":1,"options":[{"option_id":"00000000-0000-0000-0000-00000000e001","quantity":0}]}]', 'opt-key-000000000021')$$), 'invalid_options');
select zz_eq('a price sent by the browser changes nothing: the line is still the server price',
  (zz_place('[{"menu_item_id":"00000000-0000-0000-0000-00000000c002","quantity":1,"unit_price_cents":1,"options":null}]', 'opt-key-000000000022')->>'subtotal_cents'), '450');
select zz_eq('21 of one dish split across option sets is still over the 20 limit',
  zz_try($$select zz_place('[{"menu_item_id":"00000000-0000-0000-0000-00000000c001","quantity":20,"options":[{"option_id":"00000000-0000-0000-0000-00000000e001"}]},{"menu_item_id":"00000000-0000-0000-0000-00000000c001","quantity":1,"options":[{"option_id":"00000000-0000-0000-0000-00000000e002"}]}]', 'opt-key-000000000023')$$), 'invalid_items');
reset role;

\echo ===== a member with a points reward and options
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000000000f1',false) \gset
set role authenticated;
select public.place_order('opttest','[{"menu_item_id":"00000000-0000-0000-0000-00000000c001","quantity":1,"options":[{"option_id":"00000000-0000-0000-0000-00000000e002"}]}]',
  null,null,'opt-key-member-00001',null,null,10000,'(343) 999-0102',1500) as r \gset m1_
select zz_eq('$23.95 food, $10 reward, HST on $13.95, 15% tip on $13.95: 2395/1000/181/209/1785',
  ((:'m1_r'::jsonb)->>'subtotal_cents') || '/' || ((:'m1_r'::jsonb)->>'discount_cents') || '/' || ((:'m1_r'::jsonb)->>'tax_cents') || '/' ||
  ((:'m1_r'::jsonb)->>'tip_cents') || '/' || ((:'m1_r'::jsonb)->>'total_cents'), '2395/1000/181/209/1785');
reset role;
select set_config('request.jwt.claim.sub','',false) \gset

\echo ===== Stripe test mode: the fake cards stop, and only the recorded session can pay
set role anon;
select zz_eq('stripe_begin is refused while payments are in fake-card test mode',
  zz_try($$select public.azal_stripe_begin('$$ || ((:'o2_r'::jsonb)->>'order_id') || $$','optg@example.invalid')$$), 'payments_not_in_stripe_test_mode');
reset role;
update public.app_settings set value = 'stripe_test' where key = 'payments_mode';
select zz_eq('the page is told stripe_test', public.azal_payments_mode()->>'mode', 'stripe_test');
set role anon;
select zz_eq('the fake test cards are refused in stripe_test mode',
  zz_try($$select public.pay_order_test('$$ || ((:'o2_r'::jsonb)->>'order_id') || $$','tok_test_ok','optg@example.invalid')$$), 'payments_not_in_test_mode');
select zz_eq('a guest must name the order''s email to pay it',
  zz_try($$select public.azal_stripe_begin('$$ || ((:'o2_r'::jsonb)->>'order_id') || $$','someone@example.invalid')$$), 'order_not_found');
select public.azal_stripe_begin(((:'o2_r'::jsonb)->>'order_id')::uuid, 'OptG@Example.invalid ') as b \gset s2_
select zz_eq('stripe_begin states the order''s own total and currency', ((:'s2_b'::jsonb)->>'total_cents') || ' ' || ((:'s2_b'::jsonb)->>'currency'), '4972 cad');
select zz_eq('stripe_begin hands back no email', ((:'s2_b'::jsonb) ? 'customer_email')::text, 'false');
select zz_eq('the browser cannot record a session',
  zz_try($$select public.azal_stripe_session_record('$$ || ((:'o2_r'::jsonb)->>'order_id') || $$','cs_test_abc',4972)$$), '42501');
select zz_eq('the browser cannot mark an order paid',
  zz_try($$select public.azal_stripe_mark_paid('$$ || ((:'o2_r'::jsonb)->>'order_id') || $$','cs_test_abc','evt_1',4972,'cad')$$), '42501');
reset role;

set role service_role;
select zz_eq('a session for a different amount is refused',
  zz_try($$select public.azal_stripe_session_record('$$ || ((:'o2_r'::jsonb)->>'order_id') || $$','cs_test_o2',4971)$$), 'amount_mismatch');
select zz_eq('a live-mode session id is refused',
  zz_try($$select public.azal_stripe_session_record('$$ || ((:'o2_r'::jsonb)->>'order_id') || $$','cs_live_o2',4972)$$), 'not_a_test_session');
select zz_eq('the session is recorded', public.azal_stripe_session_record(((:'o2_r'::jsonb)->>'order_id')::uuid, 'cs_test_o2', 4972)->>'session_id', 'cs_test_o2');
select zz_eq('recording it again is harmless', public.azal_stripe_session_record(((:'o2_r'::jsonb)->>'order_id')::uuid, 'cs_test_o2', 4972)->>'session_id', 'cs_test_o2');
select zz_eq('the same session cannot be moved onto another order',
  zz_try($$select public.azal_stripe_session_record('$$ || ((:'o1_r'::jsonb)->>'order_id') || $$','cs_test_o2',6272)$$), 'session_belongs_to_another_order');
select zz_eq('a payment for an unknown session is refused',
  zz_try($$select public.azal_stripe_mark_paid('$$ || ((:'o2_r'::jsonb)->>'order_id') || $$','cs_test_nope','evt_a1',4972,'cad')$$), 'unknown_session');
select zz_eq('a payment of a different amount is refused',
  zz_try($$select public.azal_stripe_mark_paid('$$ || ((:'o2_r'::jsonb)->>'order_id') || $$','cs_test_o2','evt_a2',4900,'cad')$$), 'amount_mismatch');
select zz_eq('a payment in another currency is refused',
  zz_try($$select public.azal_stripe_mark_paid('$$ || ((:'o2_r'::jsonb)->>'order_id') || $$','cs_test_o2','evt_a3',4972,'usd')$$), 'currency_mismatch');
reset role;
select zz_eq('nothing was paid by any refused event', (select payment_status from public.orders where id = ((:'o2_r'::jsonb)->>'order_id')::uuid), 'unpaid');
set role service_role;
select zz_eq('the verified payment marks the order paid', public.azal_stripe_mark_paid(((:'o2_r'::jsonb)->>'order_id')::uuid, 'cs_test_o2', 'evt_paid_o2', 4972, 'CAD', 'pi_test_1')->>'outcome', 'paid');
select zz_eq('the same event again is a duplicate, not a second payment', public.azal_stripe_mark_paid(((:'o2_r'::jsonb)->>'order_id')::uuid, 'cs_test_o2', 'evt_paid_o2', 4972, 'cad')->>'outcome', 'duplicate');
select zz_eq('a second event for a paid order is flagged for refund, never double-counted', public.azal_stripe_mark_paid(((:'o2_r'::jsonb)->>'order_id')::uuid, 'cs_test_o2', 'evt_paid_o2_again', 4972, 'cad')->>'outcome', 'already_paid');
reset role;
select zz_eq('the order is paid and paid_at is set', (select payment_status || '/' || (paid_at is not null) from public.orders where id = ((:'o2_r'::jsonb)->>'order_id')::uuid), 'paid/true');
select zz_eq('one payment_succeeded event and one needs-refund event',
  (select string_agg(event_type, ',' order by id) from public.payment_events where order_id = ((:'o2_r'::jsonb)->>'order_id')::uuid), 'payment_succeeded,payment_succeeded_needs_refund');
set role anon;
select zz_eq('a paid order cannot start another Checkout',
  zz_try($$select public.azal_stripe_begin('$$ || ((:'o2_r'::jsonb)->>'order_id') || $$','optg@example.invalid')$$), 'already_paid');
reset role;

\echo ===== the member reward is debited only when Stripe says paid
select zz_eq('no redeem entry before payment', (select count(*) from public.points_ledger where event_key = 'redeem:' || ((:'m1_r'::jsonb)->>'order_id'))::text, '0');
set role service_role;
select public.azal_stripe_session_record(((:'m1_r'::jsonb)->>'order_id')::uuid, 'cs_test_m1', 1785) \gset
select zz_eq('the member order is paid', public.azal_stripe_mark_paid(((:'m1_r'::jsonb)->>'order_id')::uuid, 'cs_test_m1', 'evt_paid_m1', 1785, 'cad')->>'outcome', 'paid');
reset role;
select zz_eq('the 10,000-point reward is debited once', (select string_agg(delta_points::text, ',') from public.points_ledger where event_key = 'redeem:' || ((:'m1_r'::jsonb)->>'order_id')), '-10000');

\echo ===== money that arrives after a cancellation is recorded for a refund, never as paid
reset role;
select set_config('request.jwt.claim.sub','',false) \gset
set role service_role;
select public.azal_stripe_session_record(((:'o1_r'::jsonb)->>'order_id')::uuid, 'cs_test_o1', 6272) \gset
reset role;
update public.orders set fulfilment_status = 'cancelled' where id = ((:'o1_r'::jsonb)->>'order_id')::uuid;
set role service_role;
select zz_eq('a payment for a cancelled order needs a refund', public.azal_stripe_mark_paid(((:'o1_r'::jsonb)->>'order_id')::uuid, 'cs_test_o1', 'evt_late_o1', 6272, 'cad')->>'outcome', 'needs_refund');
reset role;
select zz_eq('the cancelled order stays unpaid', (select payment_status from public.orders where id = ((:'o1_r'::jsonb)->>'order_id')::uuid), 'unpaid');
select zz_eq('the kitchen''s timeline says a refund is needed',
  (select count(*) from public.order_events where order_id = ((:'o1_r'::jsonb)->>'order_id')::uuid and event_type = 'payment_needs_refund')::text, '1');

\echo ===== switching payments off stops Stripe too
update public.app_settings set value = 'off' where key = 'payments_mode';
set role service_role;
select zz_eq('a webhook is refused when payments are off',
  zz_try($$select public.azal_stripe_mark_paid('$$ || ((:'m1_r'::jsonb)->>'order_id') || $$','cs_test_m1','evt_off',1785,'cad')$$), 'payments_not_in_stripe_test_mode');
reset role;

\echo ===== the 0022 one-way latch: Stripe TEST mode is test, and obeys the latch
select zz_eq('Stripe test sessions and events did not latch the database', (select locked::text from public.azal_payments_lock where id), 'false');
update public.app_settings set value = 'stripe_test' where key = 'payments_mode';
select zz_eq('stripe_test does not latch either', (select locked::text from public.azal_payments_lock where id), 'false');
update public.app_settings set value = 'test' where key = 'payments_mode';
select zz_eq('after Stripe test payments, fake cards still work on staging', public.azal_payments_mode()->>'mode', 'test');
select zz_eq('and the fake-card guard agrees', public.azal_test_payments_allowed()::text, 'true');
update public.app_settings set value = 'stripe_test' where key = 'payments_mode';
set role anon;
select zz_eq('a client cannot ask the Stripe guard directly', zz_try('select public.azal_stripe_test_allowed()'), '42501');
reset role;
begin;
set local azal.environment = 'production';
select zz_eq('on a database tagged production, Stripe test mode is refused', public.azal_stripe_test_allowed()::text, 'false');
select zz_eq('and the page is told off', public.azal_payments_mode()->>'mode', 'off');
set local role service_role;
select zz_eq('and a test webhook cannot mark an order paid there',
  zz_try($$select public.azal_stripe_mark_paid('$$ || ((:'m1_r'::jsonb)->>'order_id') || $$','cs_test_m1','evt_prod_tag',1785,'cad')$$), 'payments_not_in_stripe_test_mode');
rollback;
begin;
insert into public.payment_events (order_id, provider, provider_event_id, event_type, amount_cents)
  values (((:'m1_r'::jsonb)->>'order_id')::uuid, 'stripe', 'evt_live_zz', 'checkout.session.completed', 1785);
select zz_eq('a real provider''s event still latches', (select locked::text from public.azal_payments_lock where id), 'true');
select zz_eq('and then Stripe test mode is refused', public.azal_stripe_test_allowed()::text, 'false');
select zz_eq('and the page is told off', public.azal_payments_mode()->>'mode', 'off');
rollback;
begin;
update public.app_settings set value = 'live' where key = 'payments_mode';
select zz_eq('payments_mode live still latches', (select locked::text from public.azal_payments_lock where id), 'true');
rollback;
select zz_eq('nothing above left the staging latch set', (select locked::text from public.azal_payments_lock where id), 'false');
update public.app_settings set value = 'off' where key = 'payments_mode';
