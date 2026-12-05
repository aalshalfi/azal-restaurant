-- 0042 the guest's tracking page shows THIS order's points: behaviour tests (Claude, 2026-12-03, #48 / Owner Decision 29).
-- Run on a FRESH db: the full chain (which ends with 0042) then 0042 again. Without 0042 the guest_points checks FAIL
-- (pinned in run-suites.sh). Output lines start with PASS/FAIL. Synthetic users only (*@example.invalid), no real money.
\set ON_ERROR_STOP 0
create or replace function public.zz_try(sql text) returns text language plpgsql as $$
begin execute sql; return 'ok'; exception when others then return coalesce(nullif(sqlerrm,''), sqlstate) || '|' || sqlstate; end $$;
create or replace function public.zz_eq(name text, got text, want text) returns text language sql as $$
select case when got = want or split_part(got,'|',1) = want or split_part(got,'|',2) = want then 'PASS  ' || name else 'FAIL  ' || name || '  (got ' || coalesce(got,'NULL') || ', want ' || want || ')' end $$;
create or replace function public.zz_val(sql text) returns text language plpgsql as $$
declare v text; begin execute sql into v; return v; exception when others then return coalesce(nullif(sqlerrm,''), sqlstate) || '|' || sqlstate; end $$;
grant execute on function public.zz_try(text), public.zz_eq(text,text,text), public.zz_val(text) to anon, authenticated;

insert into public.branches(slug,name_en,name_fr,city,timezone,tax_rate_bps) values ('gptest','Ottawa','Ottawa','Ottawa','America/Toronto',1300);
insert into public.branch_hours(branch_slug,weekday,opens_local,closes_local,closed) select 'gptest', d, '00:31','00:30', false from generate_series(0,6) d;
insert into public.menu_items(id,slug,name_en,name_fr,name_ar,active) values ('00000000-0000-0000-0000-00000000d501','gp-mandi','Lamb Mandi','Mandi','مندي',true);
insert into public.branch_menu_items(branch_slug,menu_item_id,price_cents,available) values ('gptest','00000000-0000-0000-0000-00000000d501',1680,true);
update public.app_settings set value = 'test' where key = 'payments_mode';

select set_config('request.jwt.claim.sub', '', false) \g /dev/null
-- a guest whose email IS registered, and one whose email is not: the page must answer the same way for both
insert into auth.users(id,email,email_confirmed_at) values ('00000000-0000-0000-0000-0000000000d9','known@example.invalid',now()) on conflict do nothing;
select set_config('zz.a', (public.place_order('gptest','[{"menu_item_id":"00000000-0000-0000-0000-00000000d501","quantity":1}]'::jsonb,
  null, null, 'gp-key-guest-order-a1', 'Amal', 'known@example.invalid', 0, '(343) 999-0101')->>'order_id'), false) \g /dev/null
select set_config('zz.b', (public.place_order('gptest','[{"menu_item_id":"00000000-0000-0000-0000-00000000d501","quantity":1}]'::jsonb,
  null, null, 'gp-key-guest-order-b1', 'Badr', 'stranger@example.invalid', 0, '(343) 999-0102')->>'order_id'), false) \g /dev/null
create or replace function public.zz_gp(o text, e text) returns text language sql as $$ select coalesce((public.azal_order_track(o::uuid, e)->'guest_points')::text, 'null') $$;
grant execute on function public.zz_gp(text,text) to anon;

\echo ===== before payment: no card
set role anon;
select zz_eq('an unpaid guest order has no points card', zz_val(format($q$select public.zz_gp(%L,'known@example.invalid')$q$, current_setting('zz.a'))), 'null');
reset role;
select public.pay_order_test(current_setting('zz.a')::uuid, 'tok_test_ok', 'known@example.invalid') \g /dev/null
select public.pay_order_test(current_setting('zz.b')::uuid, 'tok_test_ok', 'stranger@example.invalid') \g /dev/null

\echo ===== paid, not yet picked up: points pending, no number, identical for registered and unregistered emails
set role anon;
select zz_eq('paid guest order: points pending without a number', zz_val(format($q$select public.zz_gp(%L,'known@example.invalid')$q$, current_setting('zz.a'))), '{"state": "pending", "points": null}');
select zz_eq('the same answer for an email with no account', zz_val(format($q$select public.zz_gp(%L,'stranger@example.invalid')$q$, current_setting('zz.b'))), '{"state": "pending", "points": null}');
reset role;

\echo ===== handed over: the points of this order, and only them
insert into public.points_claims(order_id, guest_email, points, expires_at) values (current_setting('zz.a')::uuid, 'known@example.invalid', 168, now() + interval '90 days');
set role anon;
select zz_eq('the card shows this order''s 168 points', zz_val(format($q$select public.zz_gp(%L,'known@example.invalid')$q$, current_setting('zz.a'))), '{"state": "ready", "points": 168}');
select zz_eq('nothing about any balance is in the answer', zz_val(format($q$select (public.azal_order_track(%L,'known@example.invalid')::text ~ 'balance')::text$q$, current_setting('zz.a'))), 'false');
reset role;
update public.points_claims set expires_at = now() - interval '1 day' where order_id = current_setting('zz.a')::uuid;
set role anon;
select zz_eq('an expired claim says expired', zz_val(format($q$select public.zz_gp(%L,'known@example.invalid')::jsonb->>'state'$q$, current_setting('zz.a'))), 'expired');
reset role;

\echo ===== an order by a member: no guest card
insert into auth.users(id,email,email_confirmed_at) values ('00000000-0000-0000-0000-0000000000d8','member-gp@example.invalid',now()) on conflict do nothing;
insert into public.profiles(id) values ('00000000-0000-0000-0000-0000000000d8') on conflict do nothing;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000d8', false) \g /dev/null
set role authenticated;
select set_config('zz.m', (public.place_order('gptest','[{"menu_item_id":"00000000-0000-0000-0000-00000000d501","quantity":1}]'::jsonb,
  null, null, 'gp-key-member-order-1', null, null, 0, '(343) 999-0103')->>'order_id'), false) \g /dev/null
select zz_eq('a member''s own order carries no guest points card', zz_val(format($q$select coalesce((public.azal_order_track(%L)->'guest_points')::text,'null')$q$, current_setting('zz.m'))), 'null');
reset role;
drop function public.zz_gp(text,text); drop function public.zz_try(text); drop function public.zz_eq(text,text,text); drop function public.zz_val(text);
