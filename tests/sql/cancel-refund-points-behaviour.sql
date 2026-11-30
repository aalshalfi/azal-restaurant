-- 0025 cancel, refund and points adjustment: behaviour tests. Run on a FRESH db after stub + 0001 baseline + a chain
-- that ends in 0025 (fresh-db.sh full, or production's own chain + 0024 + 0025).
-- Output lines start with PASS/FAIL. Synthetic users only (*@example.invalid). Test money only.
--
-- What these pin:
--   * only the Admin may cancel, refund or adjust (manager, staff, customer and anonymous are refused);
--   * a cancel needs a reason, and is refused after hand-over or a second time;
--   * cancelling a paid order records a TEST refund and returns the redeemed points;
--   * a goodwill refund after hand-over takes back the points earned; a kitchen-rejected paid order can be refunded;
--   * a guest's pending claim is voided;
--   * an order paid through Stripe is refused (no fake refund success);
--   * the same request key gives the same answer once, and nothing twice;
--   * an adjustment never takes a balance below zero;
--   * every action writes one audit row, and the ledger is only ever appended to.
\set ON_ERROR_STOP 0
create or replace function public.zz_try(sql text) returns text language plpgsql as $$
begin execute sql; return 'ok'; exception when others then return coalesce(nullif(sqlerrm,''), sqlstate) || '|' || sqlstate; end $$;
create or replace function public.zz_eq(name text, got text, want text) returns text language sql as $$
select case when got = want or split_part(got,'|',1) = want or split_part(got,'|',2) = want then 'PASS  ' || name else 'FAIL  ' || name || '  (got ' || coalesce(got,'NULL') || ', want ' || want || ')' end $$;
grant execute on function public.zz_try(text), public.zz_eq(text,text,text) to anon, authenticated;
update public.app_settings set value = 'test' where key = 'payments_mode';

-- Fixtures: one branch, a member with points, a manager, a staff member, a guest.
insert into public.branches(slug,name_en,name_fr,city,timezone,tax_rate_bps) values ('crtest','Test','Test','Ottawa','America/Toronto',1300);
insert into auth.users(id,email) values
 ('00000000-0000-0000-0000-0000000000e1','crmember@example.invalid'),
 ('00000000-0000-0000-0000-0000000000e2','crmanager@example.invalid'),
 ('00000000-0000-0000-0000-0000000000e3','crstaff@example.invalid');
insert into public.profiles(id) values ('00000000-0000-0000-0000-0000000000e1'),('00000000-0000-0000-0000-0000000000e2'),('00000000-0000-0000-0000-0000000000e3') on conflict do nothing;
insert into public.user_roles(user_id,role) values ('00000000-0000-0000-0000-0000000000e2','manager'),('00000000-0000-0000-0000-0000000000e3','staff');
insert into public.staff_branch_access(user_id,branch_slug) values ('00000000-0000-0000-0000-0000000000e2','crtest'),('00000000-0000-0000-0000-0000000000e3','crtest');

-- An order as the server would have written it: subtotal $20.00, 13% tax; optionally 100 points redeemed for $1.00.
create or replace function public.zz_order(p_id uuid, p_user uuid, p_guest text, p_redeem integer) returns void language plpgsql as $$
declare v_disc integer := case when p_redeem > 0 then 100 else 0 end; v_tax integer;
begin
  v_tax := ((2000 - v_disc) * 1300 + 5000) / 10000;
  insert into public.orders(id, branch_slug, user_id, guest_email, guest_name, idempotency_key, request_hash,
    subtotal_cents, discount_cents, redeemed_points, tax_rate_bps, tax_cents, total_cents)
  values (p_id, 'crtest', p_user, p_guest, case when p_guest is null then null else 'Guest' end,
    'zz-key-' || replace(p_id::text,'-',''), repeat('a',64), 2000, v_disc, p_redeem, 1300, v_tax, 2000 - v_disc + v_tax);
end $$;
create or replace function public.zz_pay(p_id uuid, p_provider text) returns void language plpgsql as $$
begin
  insert into public.payment_events(order_id, provider, provider_event_id, event_type, amount_cents)
  select p_id, p_provider, 'zz_pay_' || p_id, 'payment_succeeded', total_cents from public.orders where id = p_id;
  update public.orders set payment_status = 'paid' where id = p_id;
end $$;

-- A: member order, paid with 100 points redeemed, still preparing.        -> cancel
-- B: member order, paid, handed over, 190 points earned.                  -> goodwill refund
-- C: member order, unpaid, placed.                                         -> cancel without money
-- D: guest order, paid, handed over, pending claim of 190 points.          -> refund voids the claim
-- E: member order paid through Stripe test, preparing.                     -> refused, no fake refund
-- F: member order, paid, then rejected by the kitchen (still paid).        -> refund closes it
select public.zz_order('00000000-0000-0000-0000-00000000a001','00000000-0000-0000-0000-0000000000e1',null,100),
       public.zz_order('00000000-0000-0000-0000-00000000a002','00000000-0000-0000-0000-0000000000e1',null,0),
       public.zz_order('00000000-0000-0000-0000-00000000a003','00000000-0000-0000-0000-0000000000e1',null,0),
       public.zz_order('00000000-0000-0000-0000-00000000a004',null,'crguest@example.invalid',0),
       public.zz_order('00000000-0000-0000-0000-00000000a005','00000000-0000-0000-0000-0000000000e1',null,0),
       public.zz_order('00000000-0000-0000-0000-00000000a006','00000000-0000-0000-0000-0000000000e1',null,0) \g /dev/null
select public.zz_pay('00000000-0000-0000-0000-00000000a001','azal-test'), public.zz_pay('00000000-0000-0000-0000-00000000a002','azal-test'),
       public.zz_pay('00000000-0000-0000-0000-00000000a004','azal-test'), public.zz_pay('00000000-0000-0000-0000-00000000a005','stripe_test'),
       public.zz_pay('00000000-0000-0000-0000-00000000a006','azal-test') \g /dev/null
-- F: paid, then rejected by the kitchen (stays paid).
update public.orders set fulfilment_status = 'cancelled', rejection_reason = 'Oven down' where id = '00000000-0000-0000-0000-00000000a006';
update public.orders set fulfilment_status = 'preparing' where id in ('00000000-0000-0000-0000-00000000a001','00000000-0000-0000-0000-00000000a005');
update public.orders set fulfilment_status = 'handed_over', handed_over_at = now() where id in ('00000000-0000-0000-0000-00000000a002','00000000-0000-0000-0000-00000000a004');
insert into public.points_ledger(user_id, order_id, event_key, entry_type, delta_points, reason) values
 ('00000000-0000-0000-0000-0000000000e1', null, 'zz_seed', 'earn', 500, 'seed'),
 ('00000000-0000-0000-0000-0000000000e1', '00000000-0000-0000-0000-00000000a001', 'redeem:zz-a1', 'redeem', -100, 'redeemed on A'),
 ('00000000-0000-0000-0000-0000000000e1', '00000000-0000-0000-0000-00000000a002', 'earn:zz-a2', 'earn', 190, 'earned on B');
insert into public.points_claims(order_id, guest_email, points, expires_at) values ('00000000-0000-0000-0000-00000000a004','crguest@example.invalid',190, now() + interval '90 days');
grant execute on function public.zz_try(text) to authenticated;

\echo ===== only the Admin
select set_config('request.jwt.claim.sub','',false) \g /dev/null
set role anon;
select zz_eq('anonymous: cannot cancel', zz_try($$select public.azal_admin_order_cancel('00000000-0000-0000-0000-00000000a001','x','zz-anon-key-000000001')$$), '42501');
reset role;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000000000e1',false) \g /dev/null
set role authenticated;
select zz_eq('customer: cannot cancel their own order here', zz_try($$select public.azal_admin_order_cancel('00000000-0000-0000-0000-00000000a001','x','zz-cust-key-000000001')$$), '42501');
select zz_eq('customer: cannot give themselves points', zz_try($$select public.azal_admin_points_adjust('00000000-0000-0000-0000-0000000000e1',1000,'goodwill','x','zz-cust-key-000000002')$$), '42501');
reset role;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000000000e2',false) \g /dev/null
set role authenticated;
select zz_eq('manager: cannot cancel, even on the assigned branch', zz_try($$select public.azal_admin_order_cancel('00000000-0000-0000-0000-00000000a001','x','zz-mgr-key-0000000001')$$), '42501');
select zz_eq('manager: cannot refund', zz_try($$select public.azal_admin_order_refund('00000000-0000-0000-0000-00000000a002','x','zz-mgr-key-0000000002')$$), '42501');
select zz_eq('manager: cannot adjust points', zz_try($$select public.azal_admin_points_adjust('00000000-0000-0000-0000-0000000000e1',10,'goodwill','x','zz-mgr-key-0000000003')$$), '42501');
reset role;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000000000e3',false) \g /dev/null
set role authenticated;
select zz_eq('staff: cannot cancel', zz_try($$select public.azal_admin_order_cancel('00000000-0000-0000-0000-00000000a001','x','zz-stf-key-0000000001')$$), '42501');
select zz_eq('staff: cannot read the helper that moves money', zz_try($$select public.azal_admin_refund_effects('00000000-0000-0000-0000-00000000a001','x')$$), '42501');
reset role;
select zz_eq('nothing above changed any order', (select string_agg(payment_status || '/' || fulfilment_status, ',' order by id) from public.orders where branch_slug = 'crtest'),
  'paid/preparing,paid/handed_over,unpaid/placed,paid/handed_over,paid/preparing,paid/cancelled');

\echo ===== cancel
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000000000a0',false) \g /dev/null
set role authenticated;
select zz_eq('a reason is required', zz_try($$select public.azal_admin_order_cancel('00000000-0000-0000-0000-00000000a001','   ','zz-adm-key-0000000001')$$), 'reason_required');
select zz_eq('a malformed request key is refused', zz_try($$select public.azal_admin_order_cancel('00000000-0000-0000-0000-00000000a001','Kitchen fire','short')$$), 'invalid_request_key');
select zz_eq('Stripe-paid order: refused, no fake refund', zz_try($$select public.azal_admin_order_cancel('00000000-0000-0000-0000-00000000a005','Out of lamb','zz-adm-key-0000000005')$$), 'refund_requires_provider');
select public.azal_admin_order_cancel('00000000-0000-0000-0000-00000000a001','Out of lamb','zz-adm-key-0000000010') as r \gset ca_
select zz_eq('paid order: cancelled and refunded (test)', (:'ca_r'::jsonb->>'fulfilment_status') || '/' || (:'ca_r'::jsonb->>'payment_status') || '/' || (:'ca_r'::jsonb->>'test_mode'), 'cancelled/refunded/true');
select zz_eq('paid order: 100 redeemed points returned', :'ca_r'::jsonb->>'points_returned', '100');
select zz_eq('same key again: same answer, flagged duplicate', (public.azal_admin_order_cancel('00000000-0000-0000-0000-00000000a001','Out of lamb','zz-adm-key-0000000010')->>'duplicate'), 'true');
select zz_eq('a new key on a cancelled order is refused', zz_try($$select public.azal_admin_order_cancel('00000000-0000-0000-0000-00000000a001','Again','zz-adm-key-0000000011')$$), 'already_cancelled');
select zz_eq('handed-over order: cancel refused (refund instead)', zz_try($$select public.azal_admin_order_cancel('00000000-0000-0000-0000-00000000a002','Late','zz-adm-key-0000000012')$$), 'handed_over');
select zz_eq('unpaid order: cancelled, no money moves', (public.azal_admin_order_cancel('00000000-0000-0000-0000-00000000a003','Duplicate order','zz-adm-key-0000000013')->>'payment_status'), 'unpaid');
reset role;
select zz_eq('one test refund event for A, for the full total', (select count(*) || ':' || sum(amount_cents) from public.payment_events where order_id = '00000000-0000-0000-0000-00000000a001' and event_type = 'refund_succeeded'),
  (select '1:' || total_cents from public.orders where id = '00000000-0000-0000-0000-00000000a001'));
select zz_eq('the customer sees the reason, apart from a kitchen rejection', (select coalesce(cancel_reason,'-') || '/' || coalesce(rejection_reason,'-') from public.orders where id = '00000000-0000-0000-0000-00000000a001'), 'Out of lamb/-');
select zz_eq('one admin_cancel order event with the reason', (select count(*) || ':' || max(details->>'reason') from public.order_events where order_id = '00000000-0000-0000-0000-00000000a001' and event_type = 'admin_cancel'), '1:Out of lamb');
select zz_eq('redeemed points returned exactly once', (select count(*)::text from public.points_ledger where order_id = '00000000-0000-0000-0000-00000000a001' and entry_type = 'redeem_refund'), '1');
select zz_eq('Stripe order untouched', (select payment_status || '/' || fulfilment_status from public.orders where id = '00000000-0000-0000-0000-00000000a005'), 'paid/preparing');

\echo ===== goodwill refund after hand-over
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000000000a0',false) \g /dev/null
set role authenticated;
select zz_eq('refund before hand-over: told to cancel instead', zz_try($$select public.azal_admin_order_refund('00000000-0000-0000-0000-00000000a005','x','zz-adm-key-0000000020')$$), 'cancel_instead');
select zz_eq('refund of an unpaid order: refused', zz_try($$select public.azal_admin_order_refund('00000000-0000-0000-0000-00000000a003','x','zz-adm-key-0000000021')$$), 'not_paid');
select public.azal_admin_order_refund('00000000-0000-0000-0000-00000000a002','Cold food','zz-adm-key-0000000022') as r \gset rf_
select zz_eq('handed-over order: refunded, still handed over', (:'rf_r'::jsonb->>'payment_status') || '/' || (:'rf_r'::jsonb->>'fulfilment_status'), 'refunded/handed_over');
select zz_eq('the 190 earned points are taken back', :'rf_r'::jsonb->>'points_reversed', '190');
select zz_eq('same key: duplicate, nothing new', public.azal_admin_order_refund('00000000-0000-0000-0000-00000000a002','Cold food','zz-adm-key-0000000022')->>'duplicate', 'true');
select zz_eq('new key: already refunded', zz_try($$select public.azal_admin_order_refund('00000000-0000-0000-0000-00000000a002','x','zz-adm-key-0000000023')$$), 'already_refunded');
select zz_eq('guest order: refunded', public.azal_admin_order_refund('00000000-0000-0000-0000-00000000a004','Wrong dish','zz-adm-key-0000000024')->>'claim_voided', 'true');
select zz_eq('kitchen-rejected paid order: refunded, kitchen reason kept', public.azal_admin_order_refund('00000000-0000-0000-0000-00000000a006','Kitchen rejected it','zz-adm-key-0000000025')->>'payment_status', 'refunded');
reset role;
select zz_eq('kitchen rejection wording is untouched', (select rejection_reason || '/' || coalesce(cancel_reason,'-') from public.orders where id = '00000000-0000-0000-0000-00000000a006'), 'Oven down/-');
select zz_eq('earn reversed exactly once', (select count(*) || ':' || sum(delta_points) from public.points_ledger where order_id = '00000000-0000-0000-0000-00000000a002' and entry_type = 'earn_reversal'), '1:-190');
select zz_eq('the guest claim can no longer be claimed', (select status from public.points_claims where order_id = '00000000-0000-0000-0000-00000000a004'), 'voided');
select zz_eq('member balance: 500 seed - 100 + 100 returned + 190 - 190 = 500', public.azal_points_balance('00000000-0000-0000-0000-0000000000e1')::text, '500');

\echo ===== points adjustment
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000000000a0',false) \g /dev/null
set role authenticated;
select zz_eq('zero is refused', zz_try($$select public.azal_admin_points_adjust('00000000-0000-0000-0000-0000000000e1',0,'goodwill','x','zz-adm-key-0000000030')$$), 'invalid_delta');
select zz_eq('an unknown category is refused', zz_try($$select public.azal_admin_points_adjust('00000000-0000-0000-0000-0000000000e1',10,'bribe','x','zz-adm-key-0000000031')$$), 'invalid_category');
select zz_eq('a note is required', zz_try($$select public.azal_admin_points_adjust('00000000-0000-0000-0000-0000000000e1',10,'goodwill','','zz-adm-key-0000000032')$$), 'reason_required');
select zz_eq('below zero is refused', zz_try($$select public.azal_admin_points_adjust('00000000-0000-0000-0000-0000000000e1',-501,'correction','Too many','zz-adm-key-0000000033')$$), 'points_insufficient');
select zz_eq('credit 250: new balance 750', public.azal_admin_points_adjust('00000000-0000-0000-0000-0000000000e1',250,'goodwill','Birthday','zz-adm-key-0000000034')->>'balance', '750');
select zz_eq('same key: duplicate, balance still 750', (select r->>'duplicate' || ':' || (r->>'balance') from (select public.azal_admin_points_adjust('00000000-0000-0000-0000-0000000000e1',250,'goodwill','Birthday','zz-adm-key-0000000034') r) s), 'true:750');
select zz_eq('same key, different amount: refused', zz_try($$select public.azal_admin_points_adjust('00000000-0000-0000-0000-0000000000e1',999,'goodwill','Birthday','zz-adm-key-0000000034')$$), 'request_key_reused');
select zz_eq('debit down to exactly zero is allowed', public.azal_admin_points_adjust('00000000-0000-0000-0000-0000000000e1',-750,'correction','Test account','zz-adm-key-0000000035')->>'balance', '0');
select zz_eq('an unknown customer is refused', zz_try($$select public.azal_admin_points_adjust('00000000-0000-0000-0000-0000000000ff',10,'goodwill','x','zz-adm-key-0000000036')$$), 'unknown_customer');
reset role;
select zz_eq('the member sees the category, not the note', (select string_agg(reason, ',' order by id) from public.points_ledger where entry_type = 'adjustment'), 'goodwill,correction');
select zz_eq('the note stays in the audit log', (select string_agg(metadata->>'note', ',' order by id) from public.admin_audit_log where action = 'points_adjusted'), 'Birthday,Test account');

\echo ===== audit and history
select zz_eq('one audit row per action (2 cancels, 3 refunds, 2 adjustments)',
  (select string_agg(action || ':' || n, ',' order by action) from (select action, count(*) n from public.admin_audit_log where action in ('order_cancelled','order_refunded','points_adjusted') group by action) s),
  'order_cancelled:2,order_refunded:3,points_adjusted:2');
select zz_eq('every audit row names the Admin', (select count(*)::text from public.admin_audit_log where action in ('order_cancelled','order_refunded','points_adjusted') and actor_user_id <> '00000000-0000-0000-0000-0000000000a0'), '0');
select zz_eq('the audit log still refuses edits', (zz_try($$update public.admin_audit_log set reason = 'x' where action = 'order_cancelled'$$) <> 'ok')::text, 'true');
select zz_eq('an earn may still not be negative', zz_try($$insert into public.points_ledger(user_id,event_key,entry_type,delta_points,reason) values ('00000000-0000-0000-0000-0000000000e1','zz-bad','earn',-5,'x')$$), '23514');
select zz_eq('an adjustment may not be zero', zz_try($$insert into public.points_ledger(user_id,event_key,entry_type,delta_points,reason) values ('00000000-0000-0000-0000-0000000000e1','zz-bad2','adjustment',0,'x')$$), '23514');
