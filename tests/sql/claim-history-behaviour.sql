-- 0018 claimed guest orders enter the member's history (T-03): behaviour tests (Claude).
-- FRESH db after stub + 0001 + 0002-0004, 0006-0010, 0013-0017 (with the 0015 owner seed), then 0018 (applied twice).
-- Output lines start with PASS/FAIL. Synthetic users only (*@example.invalid).
\set ON_ERROR_STOP 0
create or replace function public.zz_try(sql text) returns text language plpgsql as $$
begin execute sql; return 'ok'; exception when others then return coalesce(nullif(sqlerrm,''), sqlstate) || '|' || sqlstate; end $$;
create or replace function public.zz_eq(name text, got text, want text) returns text language sql as $$
select case when got = want or split_part(got,'|',1) = want or split_part(got,'|',2) = want then 'PASS  ' || name else 'FAIL  ' || name || '  (got ' || coalesce(got,'NULL') || ', want ' || want || ')' end $$;
grant execute on function public.zz_try(text), public.zz_eq(text,text,text) to anon, authenticated;
insert into public.branches(slug,name_en,name_fr,city,timezone,tax_rate_bps) values ('test','Test','Test','Toronto','America/Toronto',1300);
insert into public.branch_hours(branch_slug,weekday,opens_local,closes_local,closed) select 'test', d, '00:00','23:59', false from generate_series(0,6) d;
insert into public.menu_items(id,slug,name_en,name_fr,active) values ('00000000-0000-0000-0000-00000000a001','mandi','Lamb Mandi','Mandi',true);
insert into public.branch_menu_items(branch_slug,menu_item_id,price_cents,available) values ('test','00000000-0000-0000-0000-00000000a001',2499,true);
insert into auth.users(id,email,email_confirmed_at) values
  ('00000000-0000-0000-0000-0000000000d1','amal@example.invalid',now()),
  ('00000000-0000-0000-0000-0000000000d2','other@example.invalid',now()),
  ('00000000-0000-0000-0000-0000000000d5','unverified@example.invalid',null);
update public.app_settings set value = 'test' where key = 'payments_mode';

\echo ===== guests place orders
set role anon;
select (public.place_order('test','[{"menu_item_id":"00000000-0000-0000-0000-00000000a001","quantity":1}]',null,null,'g-key-0000000000001','Amal','amal@example.invalid',0,'(343) 999-0002'))->>'order_id' as g1 \gset
select (public.place_order('test','[{"menu_item_id":"00000000-0000-0000-0000-00000000a001","quantity":1}]',null,null,'g-key-0000000000002','Amal','amal@example.invalid',0,'(343) 999-0002'))->>'order_id' as g2 \gset
select (public.place_order('test','[{"menu_item_id":"00000000-0000-0000-0000-00000000a001","quantity":1}]',null,null,'g-key-0000000000003','Amal','amal@example.invalid',0,'(343) 999-0002'))->>'order_id' as g3 \gset
select (public.place_order('test','[{"menu_item_id":"00000000-0000-0000-0000-00000000a001","quantity":1}]',null,null,'g-key-0000000000004','Zed','zed@example.invalid',0,'(343) 999-0003'))->>'order_id' as z1 \gset
select (public.place_order('test','[{"menu_item_id":"00000000-0000-0000-0000-00000000a001","quantity":1}]',((date_trunc('day', pg_catalog.now() at time zone 'America/Toronto') + interval '1 day 12 hours') at time zone 'America/Toronto'),null,'g-key-0000000000005','Unverified','unverified@example.invalid',0,'(343) 999-0005'))->>'order_id' as g5 \gset
select (public.place_order('test','[{"menu_item_id":"00000000-0000-0000-0000-00000000a001","quantity":1}]',((date_trunc('day', pg_catalog.now() at time zone 'America/Toronto') + interval '2 days 13 hours') at time zone 'America/Toronto'),null,'g-key-0000000000006','Amal','amal@example.invalid',0,'(343) 999-0002'))->>'order_id' as g6 \gset
select public.pay_order_test(:'g1'::uuid,'tok_test_ok','amal@example.invalid')->>'outcome' as p1 \gset
select public.pay_order_test(:'g2'::uuid,'tok_test_ok','amal@example.invalid')->>'outcome' as p2 \gset
select public.pay_order_test(:'z1'::uuid,'tok_test_ok','zed@example.invalid')->>'outcome' as p3 \gset
select public.pay_order_test(:'g5'::uuid,'tok_test_ok','unverified@example.invalid')->>'outcome' as p5 \gset
reset role;
-- A voided order is not historical paid activity and must never be linked.
update public.orders set payment_status = 'voided' where id = :'g6'::uuid;

\echo ===== another member
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000000000d2',false) \gset
select set_config('request.jwt.claim.email','other@example.invalid',false) \gset
set role authenticated;
select zz_eq('a member with another email links nothing', public.claim_guest_points()->>'orders_linked', '0');
reset role;
select zz_eq('all six guest orders are still unowned after that', (select count(*) from public.orders where user_id is null and guest_email is not null)::text, '6');

\echo ===== unverified account cannot claim a paid guest order
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000000000d5',false) \gset
select set_config('request.jwt.claim.email','unverified@example.invalid',false) \gset
set role authenticated;
select zz_eq('unconfirmed Auth email cannot claim points or link paid orders', zz_try('select public.claim_guest_points()'), 'email_not_verified');
reset role;
select zz_eq('unconfirmed email order remains unowned', (select (user_id is null)::text from public.orders where id = :'g5'::uuid), 'true');

\echo ===== the claiming member
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000000000d1',false) \gset
select set_config('request.jwt.claim.email','amal@example.invalid',false) \gset
set role authenticated;
select zz_eq('before claiming, history is empty', (select count(*) from public.orders)::text, '0');
select zz_eq('claim links the two paid orders of her own email', public.claim_guest_points()->>'orders_linked', '2');
select zz_eq('both now appear in her history', (select count(*) from public.orders where id in (:'g1'::uuid, :'g2'::uuid))::text, '2');
select zz_eq('the unpaid order is not linked', (select count(*) from public.orders where id = :'g3'::uuid)::text, '0');
select zz_eq('another guest''s paid order is never linked', (select count(*) from public.orders where id = :'z1'::uuid)::text, '0');
select zz_eq('claiming again links nothing (exactly once)', public.claim_guest_points()->>'orders_linked', '0');
reset role;
select zz_eq('voided guest order remains unowned and unclaimed', (select (user_id is null and guest_claimed_at is null and payment_status='voided')::text from public.orders where id = :'g6'::uuid), 'true');
select zz_eq('guest name and email stay on the linked order for audit', (select guest_name||'/'||guest_email||'/'||(guest_claimed_at is not null)::text from public.orders where id = :'g1'::uuid), 'Amal/amal@example.invalid/true');
select zz_eq('owner is the claiming member', (select user_id::text from public.orders where id = :'g1'::uuid), '00000000-0000-0000-0000-0000000000d1');
select zz_eq('unpaid, voided, other guest and unverified guest stay unowned', (select count(*) from public.orders where user_id is null)::text, '4');
select zz_eq('the other member still sees nothing of hers', (select count(*) from public.orders where user_id = '00000000-0000-0000-0000-0000000000d2')::text, '0');
-- Still refused, but by the 0018 immutability guard rather than the check constraint: the guard fires
-- on any UPDATE OF guest_claimed_at and so reaches this first. The constraint's own proof of the same
-- invariant is the next assertion, which gets there without touching the stamp.
select zz_eq('DB refuses clearing the claim stamp from a claimed order', zz_try($$update public.orders set guest_claimed_at = null where id = '$$ || :'g1' || $$'$$), '42501');
select zz_eq('check constraint refuses an owned order carrying guest fields with no claim stamp', zz_try($$update public.orders set user_id = '00000000-0000-0000-0000-0000000000d1' where id = '$$ || :'g3' || $$'$$), '23514');
select zz_eq('DB refuses stamping an ordinary guest order without an owner', zz_try($$update public.orders set guest_claimed_at = now() where id = '$$ || :'g3' || $$'$$), '23514');

\echo ===== F-OWN-18 x 0015 erasure: all five ownership states, and both scrub paths after 0018
-- Why this section exists: 0018 adds guest_claimed_at to order_owner_present. 0015's erasure sets
-- guest_identity_scrubbed = (user_id is null), so a CLAIMED order that is later scrubbed keeps its
-- owner and claim stamp while losing its guest identity. Before the fifth state was added to the
-- constraint, azal_admin_anonymize_customer_server aborted with 23514 and the ENTIRE erasure rolled
-- back: a customer who had claimed her guest orders could never be anonymized again. Reproduced on a
-- fresh PostgreSQL 16 before the fix. The audit fact that a row began as a guest order survives in
-- guest_claimed_at, not in the flag.
-- Pickup times are fixed local hours (12:00-14:00 Toronto, tomorrow or the day after): times relative to now()
-- fell outside the 00:00-23:59 window when CI ran between 21:00 and midnight Toronto and failed as 'closed'.
-- auth.uid() must be clear here, or place_order treats these as member orders and raises invalid_guest.
select set_config('request.jwt.claim.sub','',false) \gset
select set_config('request.jwt.claim.email','',false) \gset
insert into auth.users(id,email,email_confirmed_at) values
  ('00000000-0000-0000-0000-0000000000d3','noor@example.invalid',now()),
  ('00000000-0000-0000-0000-0000000000d4','solo@example.invalid',now());
set role anon;
select (public.place_order('test','[{"menu_item_id":"00000000-0000-0000-0000-00000000a001","quantity":1}]',((date_trunc('day', pg_catalog.now() at time zone 'America/Toronto') + interval '1 day 13 hours') at time zone 'America/Toronto'),null,'n-key-0000000000001','Noor','noor@example.invalid',0,'(343) 999-0004'))->>'order_id' as n1 \gset
select (public.place_order('test','[{"menu_item_id":"00000000-0000-0000-0000-00000000a001","quantity":1}]',((date_trunc('day', pg_catalog.now() at time zone 'America/Toronto') + interval '1 day 14 hours') at time zone 'America/Toronto'),null,'u-key-0000000000001','Solo','solo@example.invalid',0,'(343) 999-0005'))->>'order_id' as u1 \gset
select public.pay_order_test(:'n1'::uuid,'tok_test_ok','noor@example.invalid')->>'outcome' as pn \gset
select public.pay_order_test(:'u1'::uuid,'tok_test_ok','solo@example.invalid')->>'outcome' as pu \gset
reset role;

select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000000000d3',false) \gset
select set_config('request.jwt.claim.email','noor@example.invalid',false) \gset
set role authenticated;
select zz_eq('Noor claims her own paid guest order', public.claim_guest_points()->>'orders_linked', '1');
reset role;
select set_config('request.jwt.claim.sub','',false) \gset
select set_config('request.jwt.claim.email','',false) \gset

select zz_eq('state 2 claimed order: owner + identity + claim stamp, not scrubbed',
  (select (user_id is not null)::text||'/'||(guest_email is not null)::text||'/'||(guest_claimed_at is not null)::text||'/'||guest_identity_scrubbed::text
     from public.orders where id = :'n1'::uuid), 'true/true/true/false');
select zz_eq('Solo''s order is still an unclaimed guest order (state 3)',
  (select (user_id is null)::text||'/'||(guest_email is not null)::text||'/'||(guest_claimed_at is null)::text||'/'||guest_identity_scrubbed::text
     from public.orders where id = :'u1'::uuid), 'true/true/true/false');

\echo ----- the fix: erasing a customer whose guest orders were ALREADY claimed must succeed
set role service_role;
select zz_eq('Admin erasure of a customer with CLAIMED guest orders succeeds (23514 before the fifth state)',
  zz_try($$select public.azal_admin_anonymize_customer_server('00000000-0000-0000-0000-0000000000a0','00000000-0000-0000-0000-0000000000d3','privacy request','noor@example.invalid')$$), 'ok');
reset role;
select zz_eq('state 5 claimed-then-erased: identity gone, owner and claim stamp kept',
  (select (user_id is not null)::text||'/'||(guest_email is null)::text||'/'||(guest_name is null)::text||'/'||(guest_claimed_at is not null)::text||'/'||guest_identity_scrubbed::text
     from public.orders where id = :'n1'::uuid), 'true/true/true/true/false');
select zz_eq('erasure keeps the order and its money intact',
  (select (total_cents > 0)::text from public.orders where id = :'n1'::uuid), 'true');
select zz_eq('erasure clears the kitchen-visible phone and note too',
  (select (contact_phone is null and customer_note is null)::text from public.orders where id = :'n1'::uuid), 'true');

\echo ----- the original 0015 path is unchanged: an UNCLAIMED guest order still erases, and still sets the flag
set role service_role;
select zz_eq('Admin erasure of an UNCLAIMED guest order still succeeds',
  zz_try($$select public.azal_admin_anonymize_customer_server('00000000-0000-0000-0000-0000000000a0','00000000-0000-0000-0000-0000000000d4','privacy request','solo@example.invalid')$$), 'ok');
reset role;
select zz_eq('state 4 unclaimed-erased: no owner, no identity, no claim stamp, flag set',
  (select (user_id is null)::text||'/'||(guest_email is null)::text||'/'||(guest_claimed_at is null)::text||'/'||guest_identity_scrubbed::text
     from public.orders where id = :'u1'::uuid), 'true/true/true/true');

\echo ----- an erased guest order can never be swept into an account afterwards
insert into auth.users(id,email,email_confirmed_at) values ('00000000-0000-0000-0000-0000000000d6','solo@example.invalid',now());
insert into public.profiles(id) values ('00000000-0000-0000-0000-0000000000d6') on conflict (id) do nothing;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000000000d6',false) \gset
select set_config('request.jwt.claim.email','solo@example.invalid',false) \gset
set role authenticated;
select zz_eq('an erased guest order is never claimable', public.claim_guest_points()->>'orders_linked', '0');
reset role;
select set_config('request.jwt.claim.sub','',false) \gset
select set_config('request.jwt.claim.email','',false) \gset

\echo ----- the constraint is wider by exactly one state, not loose: these stay refused
select zz_eq('DB still refuses an erased row that kept a guest email',
  zz_try(format('update public.orders set guest_email = %L where id = %L', 'leak@example.invalid', :'u1')), '23514');
select zz_eq('DB still refuses a claim stamp on a row with no owner',
  zz_try(format('update public.orders set guest_claimed_at = pg_catalog.now() where id = %L', :'u1')), '23514');
select zz_eq('DB still refuses an owned row flagged as scrubbed',
  zz_try(format('update public.orders set guest_identity_scrubbed = true where id = %L', :'n1')), '23514');
-- A check constraint cannot catch this one: dropping the stamp from an erased claimed order lands
-- exactly on state 1, so the row would pass as a member's own order and the audit trace would be gone.
-- The 0019-style immutability trigger is what refuses it.
select zz_eq('the claim stamp cannot be cleared once set (audit trace survives erasure)',
  zz_try(format('update public.orders set guest_claimed_at = null where id = %L', :'n1')), '42501');
select zz_eq('the claim stamp cannot be moved to a different time either',
  zz_try(format('update public.orders set guest_claimed_at = pg_catalog.now() where id = %L', :'n1')), '42501');
select zz_eq('the stamp really is still there',
  (select (guest_claimed_at is not null)::text from public.orders where id = :'n1'::uuid), 'true');
