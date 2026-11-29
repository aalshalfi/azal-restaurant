-- 0021 tip and HST receipt: behaviour tests. Run on a FRESH db after stub + 0001 baseline + 0002..0021.
-- Output lines start with PASS/FAIL. Synthetic users only (*@example.invalid), no real money anywhere.
--
-- What these pin, in the owner's words (2026-11-29 14:07): the tip is computed on the SERVER, on the
-- subtotal, added AFTER the tax, and no HST is charged on it; and the receipt shows the establishment's
-- HST number. Every amount below is checked to the cent.
\set ON_ERROR_STOP 0
create or replace function public.zz_try(sql text) returns text language plpgsql as $$
begin execute sql; return 'ok'; exception when others then return coalesce(nullif(sqlerrm,''), sqlstate) || '|' || sqlstate; end $$;
create or replace function public.zz_eq(name text, got text, want text) returns text language sql as $$
select case when got = want or split_part(got,'|',1) = want or split_part(got,'|',2) = want then 'PASS  ' || name else 'FAIL  ' || name || '  (got ' || coalesce(got,'NULL') || ', want ' || want || ')' end $$;
grant execute on function public.zz_try(text), public.zz_eq(text,text,text) to anon, authenticated;

-- Fixtures: a branch open around the clock, Lamb Mandi $24.99, a 5c rounding probe, a $10,000 catering
-- tray (for the overflow case), member m1 with 25,000 points, an Admin, and test payments.
insert into public.branches(slug,name_en,name_fr,city,timezone,tax_rate_bps)
 values ('tiptest','Test','Test','Ottawa','America/Toronto',1300);
insert into public.branch_hours(branch_slug,weekday,opens_local,closes_local,closed)
 select 'tiptest', d, '00:31','00:30', false from generate_series(0,6) d;
insert into public.menu_items(id,slug,name_en,name_fr,name_ar,active) values
 ('00000000-0000-0000-0000-00000000b001','tip-mandi','Lamb Mandi','Mandi d''agneau','مندي لحم',true),
 ('00000000-0000-0000-0000-00000000b002','tip-penny','Rounding probe','Sonde d''arrondi','سونده',true),
 ('00000000-0000-0000-0000-00000000b003','tip-tray','Catering tray','Plateau traiteur','صينية ضيافة',true);
insert into public.branch_menu_items(branch_slug,menu_item_id,price_cents,available) values
 ('tiptest','00000000-0000-0000-0000-00000000b001',2499,true),
 ('tiptest','00000000-0000-0000-0000-00000000b002',5,true),
 ('tiptest','00000000-0000-0000-0000-00000000b003',1000000,true);
insert into auth.users(id,email) values
 ('00000000-0000-0000-0000-0000000000e1','tipm1@example.invalid'),
 ('00000000-0000-0000-0000-0000000000e2','tipstaff@example.invalid');
insert into public.user_roles(user_id,role) values ('00000000-0000-0000-0000-0000000000e2','staff');
insert into public.staff_branch_access(user_id,branch_slug) values ('00000000-0000-0000-0000-0000000000e2','tiptest');
-- 0015 binds azal_is_admin() to the single owner identity, so the Admin here is that account.
insert into public.points_ledger(user_id,event_key,entry_type,delta_points,reason)
 values ('00000000-0000-0000-0000-0000000000e1','seed:tipm1','earn',25000,'fixture');
update public.app_settings set value = 'test' where key = 'payments_mode';

\echo ===== the owner decides which tips exist, on the server
select zz_eq('the tip rates come from app_settings, sorted', public.azal_tip_rates()::text, '{0,1000,1500,1800,2000}');
select zz_eq('azal_tip_options states the same list to the page',
  public.azal_tip_options()->>'rates_bps', '[0, 1000, 1500, 1800, 2000]');
select zz_eq('15% of $24.99 is $3.75, half-up', public.azal_tip_cents(2499,1500)::text, '375');
select zz_eq('18% of $24.99 is $4.50', public.azal_tip_cents(2499,1800)::text, '450');
select zz_eq('10% of $24.99 is $2.50', public.azal_tip_cents(2499,1000)::text, '250');
select zz_eq('20% of $24.99 is $5.00', public.azal_tip_cents(2499,2000)::text, '500');
select zz_eq('an exact half cent rounds up, never down', public.azal_tip_cents(5,1000)::text, '1');
select zz_eq('no tip is no cents', public.azal_tip_cents(2499,0)::text, '0');
select zz_eq('a tip on nothing is nothing', public.azal_tip_cents(0,2000)::text, '0');
select zz_eq('a $20,000 tray does not overflow the tip arithmetic', public.azal_tip_cents(2000000,1500)::text, '300000');

\echo ===== a guest order: tip on the subtotal, after the tax, never taxed
set role anon;
select public.place_order('tiptest','[{"menu_item_id":"00000000-0000-0000-0000-00000000b001","quantity":1}]',
  null,null,'tip-key-00000000001','Amal','tipg@example.invalid',0,'(343) 999-0101',1500) as r \gset t15_
select zz_eq('subtotal is the server price, $24.99', (:'t15_r'::jsonb)->>'subtotal_cents', '2499');
select zz_eq('HST 13% of $24.99 is $3.25', (:'t15_r'::jsonb)->>'tax_cents', '325');
select zz_eq('the tip is 15% of the subtotal, $3.75', (:'t15_r'::jsonb)->>'tip_cents', '375');
select zz_eq('the rate the guest chose is recorded', (:'t15_r'::jsonb)->>'tip_bps', '1500');
select zz_eq('the tip was computed on the subtotal, not the taxed amount', (:'t15_r'::jsonb)->>'tip_base_cents', '2499');
select zz_eq('the total is subtotal + HST + tip = $31.99', (:'t15_r'::jsonb)->>'total_cents', '3199');

select public.place_order('tiptest','[{"menu_item_id":"00000000-0000-0000-0000-00000000b001","quantity":1}]',
  null,null,'tip-key-00000000002','Amal','tipg@example.invalid',0,'(343) 999-0101',0) as r \gset t00_
select zz_eq('the same order without a tip pays the same HST: no HST on the tip',
  ((:'t00_r'::jsonb)->>'tax_cents') || '/' || ((:'t15_r'::jsonb)->>'tax_cents'), '325/325');
select zz_eq('no tip chosen, no tip charged', ((:'t00_r'::jsonb)->>'tip_cents') || '/' || ((:'t00_r'::jsonb)->>'total_cents'), '0/2824');
select zz_eq('the tip is the whole difference between the two totals',
  (((:'t15_r'::jsonb)->>'total_cents')::integer - ((:'t00_r'::jsonb)->>'total_cents')::integer)::text, '375');

\echo ===== a custom amount is allowed, and capped at the food charged
select public.place_order('tiptest','[{"menu_item_id":"00000000-0000-0000-0000-00000000b001","quantity":1}]',
  null,null,'tip-key-00000000003','Amal','tipg@example.invalid',0,'(343) 999-0101',0,300) as r \gset tc_
select zz_eq('a custom $3.00 tip is charged as given', ((:'tc_r'::jsonb)->>'tip_cents') || '/' || ((:'tc_r'::jsonb)->>'tip_bps'), '300/0');
select zz_eq('a custom tip changes no tax', (:'tc_r'::jsonb)->>'tax_cents', '325');
select zz_eq('a custom tip is in the total', (:'tc_r'::jsonb)->>'total_cents', '3124');
select zz_eq('a tip larger than the food is refused', zz_try($$select public.place_order('tiptest','[{"menu_item_id":"00000000-0000-0000-0000-00000000b001","quantity":1}]',
  null,null,'tip-key-00000000004','Amal','tipg@example.invalid',0,'(343) 999-0101',0,2500)$$), 'tip_exceeds_order');
select zz_eq('a tip exactly equal to the food is allowed',
  (public.place_order('tiptest','[{"menu_item_id":"00000000-0000-0000-0000-00000000b001","quantity":1}]',
  null,null,'tip-key-00000000005','Amal','tipg@example.invalid',0,'(343) 999-0101',0,2499)->>'total_cents'), '5323');

\echo ===== the browser cannot invent a tip the owner does not offer
select zz_eq('a rate outside the owner list is refused', zz_try($$select public.place_order('tiptest','[{"menu_item_id":"00000000-0000-0000-0000-00000000b001","quantity":1}]',
  null,null,'tip-key-00000000006','Amal','tipg@example.invalid',0,'(343) 999-0101',1200)$$), 'invalid_tip');
select zz_eq('a rate and a custom amount together are refused', zz_try($$select public.place_order('tiptest','[{"menu_item_id":"00000000-0000-0000-0000-00000000b001","quantity":1}]',
  null,null,'tip-key-00000000007','Amal','tipg@example.invalid',0,'(343) 999-0101',1500,300)$$), 'invalid_tip');
select zz_eq('a negative tip is refused', zz_try($$select public.place_order('tiptest','[{"menu_item_id":"00000000-0000-0000-0000-00000000b001","quantity":1}]',
  null,null,'tip-key-00000000008','Amal','tipg@example.invalid',0,'(343) 999-0101',0,-100)$$), 'invalid_tip');
select zz_eq('a negative rate is refused', zz_try($$select public.place_order('tiptest','[{"menu_item_id":"00000000-0000-0000-0000-00000000b001","quantity":1}]',
  null,null,'tip-key-00000000009','Amal','tipg@example.invalid',0,'(343) 999-0101',-1500)$$), 'invalid_tip');

\echo ===== a second tap never replays an order at the first tip
select zz_eq('the same key with a different tip is a conflict, not a silent replay',
  zz_try($$select public.place_order('tiptest','[{"menu_item_id":"00000000-0000-0000-0000-00000000b001","quantity":1}]',
  null,null,'tip-key-00000000001','Amal','tipg@example.invalid',0,'(343) 999-0101',1800)$$), 'idempotency_conflict');
select public.place_order('tiptest','[{"menu_item_id":"00000000-0000-0000-0000-00000000b001","quantity":1}]',
  null,null,'tip-key-00000000001','Amal','tipg@example.invalid',0,'(343) 999-0101',1500) as r \gset rp_
select zz_eq('the same key with the same tip replays the first order',
  ((:'rp_r'::jsonb)->>'replayed') || '/' || ((:'rp_r'::jsonb)->>'order_id'), 'true/' || ((:'t15_r'::jsonb)->>'order_id'));
select zz_eq('a replay states the tip it charged',
  ((:'rp_r'::jsonb)->>'tip_cents') || '/' || ((:'rp_r'::jsonb)->>'tip_bps') || '/' || ((:'rp_r'::jsonb)->>'total_cents'), '375/1500/3199');
reset role;

\echo ===== a member: the tip follows the food actually charged, and earns no points
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000000000e1',false) \gset
set role authenticated;
select public.place_order('tiptest','[{"menu_item_id":"00000000-0000-0000-0000-00000000b001","quantity":2}]',
  null,null,'tip-key-00000000010',null,null,10000,'(343) 999-0102',1500) as r \gset m_
select zz_eq('two mandis are $49.98', (:'m_r'::jsonb)->>'subtotal_cents', '4998');
select zz_eq('a $10 reward takes the food charged to $39.98', (:'m_r'::jsonb)->>'tip_base_cents', '3998');
select zz_eq('HST is charged on the discounted food, $5.20', (:'m_r'::jsonb)->>'tax_cents', '520');
select zz_eq('the tip is 15% of the discounted food, $6.00', (:'m_r'::jsonb)->>'tip_cents', '600');
select zz_eq('the total is 4998 - 1000 + 520 + 600 = $51.18', (:'m_r'::jsonb)->>'total_cents', '5118');
select public.pay_order_test((:'m_r'::jsonb->>'order_id')::uuid,'tok_test_ok') as r \gset pay_
select zz_eq('the card pays the full total, tip included',
  ((:'pay_r'::jsonb)->>'outcome') || '/' || ((:'pay_r'::jsonb)->>'total_cents'), 'paid/5118');
reset role;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000000000e2',false) \gset
set role authenticated;
select zz_eq('the kitchen hands the order over', public.staff_update_order((:'m_r'::jsonb->>'order_id')::uuid,'accept')->>'fulfilment_status', 'accepted');
select zz_eq('ready', public.staff_update_order((:'m_r'::jsonb->>'order_id')::uuid,'ready')->>'fulfilment_status', 'ready');
select zz_eq('handed over', public.staff_update_order((:'m_r'::jsonb->>'order_id')::uuid,'hand_over')->>'fulfilment_status', 'handed_over');
reset role;
select set_config('request.jwt.claim.sub','',false) \gset
select zz_eq('points are earned on the food charged only: never on the tip and never on the HST',
  (select delta_points::text from public.points_ledger where order_id = (:'m_r'::jsonb->>'order_id')::uuid and entry_type = 'earn'), '399');

\echo ===== a tray large enough to overflow 32-bit arithmetic
select set_config('request.jwt.claim.sub','',false) \gset
set role anon;
select public.place_order('tiptest','[{"menu_item_id":"00000000-0000-0000-0000-00000000b003","quantity":2}]',
  null,null,'tip-key-00000000011','Amal','tipg2@example.invalid',0,'(343) 999-0103',1500) as r \gset big_
select zz_eq('a $20,000 order is priced without an integer overflow', (:'big_r'::jsonb)->>'subtotal_cents', '2000000');
select zz_eq('its HST is $2,600.00', (:'big_r'::jsonb)->>'tax_cents', '260000');
select zz_eq('its 15% tip is $3,000.00', (:'big_r'::jsonb)->>'tip_cents', '300000');
select zz_eq('its total is $25,600.00', (:'big_r'::jsonb)->>'total_cents', '2560000');
reset role;

\echo ===== the database itself refuses a taxed tip, whoever writes the row
select zz_eq('a row whose HST includes the tip is refused',
  zz_try($$update public.orders set tax_cents = tax_cents + 49, total_cents = total_cents + 49
    where idempotency_key = 'tip-key-00000000001'$$), '23514');
select zz_eq('a total that leaves the tip out is refused',
  zz_try($$update public.orders set total_cents = subtotal_cents + tax_cents
    where idempotency_key = 'tip-key-00000000001'$$), '23514');
select zz_eq('a tip larger than the food is refused at the table, not only in the function',
  zz_try($$update public.orders set tip_cents = subtotal_cents + 1, total_cents = subtotal_cents + tax_cents + subtotal_cents + 1
    where idempotency_key = 'tip-key-00000000001'$$), '23514');
select zz_eq('a rate above 100% is refused',
  zz_try($$update public.orders set tip_bps = 10001 where idempotency_key = 'tip-key-00000000001'$$), '23514');
select zz_eq('the order survived every refused write intact',
  (select tax_cents || '/' || tip_cents || '/' || total_cents from public.orders where idempotency_key = 'tip-key-00000000001'), '325/375/3199');

\echo ===== the HST registration number: real or absent, never invented
select zz_eq('a branch starts with no HST number', (select hst_number from public.branches where slug = 'tiptest'), '');
select zz_eq('a number that is not a registration number is refused at the table',
  zz_try($$update public.branches set hst_number = '123456789' where slug = 'tiptest'$$), '23514');
select zz_eq('a plausible-looking fake with the wrong shape is refused',
  zz_try($$update public.branches set hst_number = '12345RT0001' where slug = 'tiptest'$$), '23514');
set role anon;
select zz_eq('an anonymous visitor cannot set it', zz_try($$select public.azal_set_branch_receipt_info('tiptest','123456789RT0001')$$), '42501');
reset role;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000000000e1',false) \gset
set role authenticated;
select zz_eq('a member cannot set it', zz_try($$select public.azal_set_branch_receipt_info('tiptest','123456789RT0001')$$), 'not_admin');
reset role;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000000000a0',false) \gset
set role authenticated;
select zz_eq('an Admin setting a malformed number is refused',
  zz_try($$select public.azal_set_branch_receipt_info('tiptest','RT123')$$), 'invalid_hst_number');
select zz_eq('an Admin sets the number, spaces and case canonicalised',
  public.azal_set_branch_receipt_info('tiptest','12345 6789 rt 0001','1234 Bank Street, Ottawa','k1s 3y3','(343) 999-0199','مطعم أزال')->>'hst_number',
  '123456789RT0001');
select zz_eq('the address is kept as given', (select address_line from public.branches where slug = 'tiptest'), '1234 Bank Street, Ottawa');
select zz_eq('the postal code is upper-cased', (select postal_code from public.branches where slug = 'tiptest'), 'K1S 3Y3');
select zz_eq('the Arabic name is kept', (select name_ar from public.branches where slug = 'tiptest'), 'مطعم أزال');
reset role;
select set_config('request.jwt.claim.sub','',false) \gset
select zz_eq('the change is in the audit log, with the Admin who made it',
  (select action || '/' || target_id || '/' || (metadata->>'hst_number') from public.admin_audit_log
    where actor_user_id = '00000000-0000-0000-0000-0000000000a0' order by id desc limit 1),
  'branch_receipt_info_set/tiptest/123456789RT0001');

\echo ===== the receipt
set role anon;
select ((:'t15_r'::jsonb)->>'order_id') as oid \gset g_
select public.azal_receipt((:'t15_r'::jsonb->>'order_id')::uuid, 'tipg@example.invalid') as r \gset rc_
select zz_eq('the receipt carries the HST registration number', (:'rc_r'::jsonb)->'branch'->>'hst_number', '123456789RT0001');
select zz_eq('and says it is no longer pending', (:'rc_r'::jsonb)->'branch'->>'hst_number_pending', 'false');
select zz_eq('the receipt names the tax', (:'rc_r'::jsonb)->'money'->>'tax_label', 'HST');
select zz_eq('the receipt states the rate it charged', (:'rc_r'::jsonb)->'money'->>'tax_rate_bps', '1300');
select zz_eq('the taxed amount on the receipt is the food, not the tip', (:'rc_r'::jsonb)->'money'->>'taxable_cents', '2499');
select zz_eq('the receipt states plainly that the tip was not taxed', (:'rc_r'::jsonb)->'money'->>'tip_taxed', 'false');
select zz_eq('the receipt money adds up: 2499 + 325 + 375 = 3199',
  ((((:'rc_r'::jsonb)->'money'->>'subtotal_cents')::integer - ((:'rc_r'::jsonb)->'money'->>'discount_cents')::integer
   + ((:'rc_r'::jsonb)->'money'->>'tax_cents')::integer + ((:'rc_r'::jsonb)->'money'->>'tip_cents')::integer)::text),
  (:'rc_r'::jsonb)->'money'->>'total_cents');
select zz_eq('the receipt lists the dish with its price', (:'rc_r'::jsonb)->'lines'->0->>'name_en' || '/' || ((:'rc_r'::jsonb)->'lines'->0->>'line_total_cents'), 'Lamb Mandi/2499');
select zz_eq('the receipt can print the dish in Arabic, as the guest read it',
  (:'rc_r'::jsonb)->'lines'->0->>'name_ar', 'مندي لحم');
select zz_eq('and in French', (:'rc_r'::jsonb)->'lines'->0->>'name_fr', 'Mandi d''agneau');
select zz_eq('the receipt carries the pickup code the guest shows at the counter',
  ((((:'rc_r'::jsonb)->'order'->>'order_code') ~ '^[1-9][0-9]{5}$'))::text, 'true');
select zz_eq('a guest naming the wrong email is told nothing',
  zz_try('select public.azal_receipt(''' || :'g_oid' || '''::uuid, ''someone-else@example.invalid'')'), 'not_found');
select zz_eq('a guest naming no email is told nothing',
  zz_try('select public.azal_receipt(''' || :'g_oid' || '''::uuid)'), 'not_found');
select zz_eq('an order that does not exist is told nothing either',
  zz_try($$select public.azal_receipt('00000000-0000-0000-0000-00000000dead', 'tipg@example.invalid')$$), 'not_found');
reset role;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000000000e1',false) \gset
set role authenticated;
select zz_eq('a member reads their own receipt without naming an email',
  public.azal_receipt((:'m_r'::jsonb->>'order_id')::uuid)->'money'->>'tip_cents', '600');
select zz_eq('a member cannot read a guest receipt by id alone',
  zz_try('select public.azal_receipt(''' || :'g_oid' || '''::uuid)'), 'not_found');
reset role;
