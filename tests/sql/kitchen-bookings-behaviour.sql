-- 0044 Kitchen bookings + Management report: behaviour tests (Claude, 2026-12-07; Request #44, Decision 17).
-- Run on a FRESH db: the full chain, then 0044 again. Lines start PASS/FAIL. Synthetic data only.
\set ON_ERROR_STOP 0
create or replace function public.zz_try(sql text) returns text language plpgsql as $$
begin execute sql; return 'ok'; exception when others then return coalesce(nullif(sqlerrm,''), sqlstate) || '|' || sqlstate; end $$;
create or replace function public.zz_eq(name text, got text, want text) returns text language sql as $$
select case when got = want or split_part(got,'|',1) = want or split_part(got,'|',2) = want then 'PASS  ' || name else 'FAIL  ' || name || '  (got ' || coalesce(got,'NULL') || ', want ' || want || ')' end $$;
create or replace function public.zz_val(sql text) returns text language plpgsql as $$
declare v text; begin execute sql into v; return v; exception when others then return coalesce(nullif(sqlerrm,''), sqlstate) || '|' || sqlstate; end $$;
grant execute on function public.zz_try(text), public.zz_eq(text,text,text), public.zz_val(text) to anon, authenticated;
create or replace function public.zz_as(p uuid) returns void language sql as $$ select set_config('request.jwt.claim.sub', coalesce(p::text, ''), false) $$;
grant execute on function public.zz_as(uuid) to anon, authenticated;

insert into public.branches(slug,name_en,name_fr,city,timezone,tax_rate_bps) values ('hstest','Ottawa','Ottawa','Ottawa','America/Toronto',1300),('hsother','Other','Other','Other','America/Toronto',1300);
insert into public.reservation_settings(branch_slug, notify_email, booking_enabled) values ('hstest','host@example.invalid', true);
insert into auth.users(id,email) values ('00000000-0000-0000-0000-0000000000b1','hstaff@example.invalid'),('00000000-0000-0000-0000-0000000000b2','hmgr@example.invalid'),
 ('00000000-0000-0000-0000-0000000000b3','hother@example.invalid'),('00000000-0000-0000-0000-0000000000b4','hguest@example.invalid'),('00000000-0000-0000-0000-0000000000b5','hadmin@example.invalid');
insert into public.user_roles(user_id,role) values ('00000000-0000-0000-0000-0000000000b1','staff'),('00000000-0000-0000-0000-0000000000b2','manager'),('00000000-0000-0000-0000-0000000000b3','staff'),('00000000-0000-0000-0000-0000000000b5','admin');
insert into public.staff_branch_access(user_id,branch_slug) values ('00000000-0000-0000-0000-0000000000b1','hstest'),('00000000-0000-0000-0000-0000000000b2','hstest'),('00000000-0000-0000-0000-0000000000b3','hsother'),('00000000-0000-0000-0000-0000000000b5','hstest');
-- local wall time today (+d days) in Toronto
create or replace function public.zz_at(h int, m int, d int default 0) returns timestamptz language sql as $$
select (((now() at time zone 'America/Toronto')::date + d) + make_time(h, m, 0)) at time zone 'America/Toronto' $$;
create or replace function public.zz_bk(p_code text, p_at timestamptz, p_party int, p_status text default 'confirmed') returns uuid language sql as $$
insert into public.reservations (branch_slug, guest_name, guest_email, guest_phone, party_size, starts_at, ends_at, status, code, idempotency_key, request_hash)
values ('hstest', 'Guest ' || p_code, lower(p_code) || '@example.invalid', '+13435550100', p_party, p_at, p_at + interval '60 minutes', p_status, p_code, 'host-key-' || p_code || '-0000', 'x') returning id $$;
select zz_bk('HAAA2345', zz_at(18,0), 4) as a \gset
select zz_bk('HCCC2345', zz_at(19,0), 2, 'cancelled') as c \gset
select zz_bk('HEEE2345', zz_at(19,0, 1), 5) as tm \gset
select zz_bk('HFFF2345', zz_at(19,0, 5), 3) as wk \gset
select zz_bk('HGGG2345', zz_at(19,0, -2), 2, 'completed') as old \gset

reset role;
insert into public.staff_branch_access(user_id,branch_slug) values ('00000000-0000-0000-0000-0000000000a0','hstest') on conflict do nothing;
\echo ===== who may run the bookings (kitchen only)
set role anon;
select zz_eq('anon cannot read the list', zz_try($$select public.azal_host_bookings('hstest','today')$$), '42501');
reset role; set role authenticated;
select zz_as('00000000-0000-0000-0000-0000000000a0');
select zz_eq('Admin (with branch access) cannot read the kitchen list', zz_try($$select public.azal_host_bookings('hstest','today')$$), 'not_allowed');
select zz_eq('Admin cannot seat or cancel', zz_try(format($$select public.staff_set_reservation_status(%L, 'seated')$$, :'a')), 'not_found');
select zz_eq('Admin cannot see a phone', zz_try(format($$select public.azal_booking_phone(%L)$$, :'a')), 'not_found');
select zz_as('00000000-0000-0000-0000-0000000000b2');
select zz_eq('a manager cannot read the kitchen list', zz_try($$select public.azal_host_bookings('hstest','today')$$), 'not_allowed');
select zz_as('00000000-0000-0000-0000-0000000000b3');
select zz_eq('kitchen of another branch cannot read it', zz_try($$select public.azal_host_bookings('hstest','today')$$), 'not_allowed');
select zz_as('00000000-0000-0000-0000-0000000000b1');
select zz_eq('the branch kitchen reads it', zz_try($$select public.azal_host_bookings('hstest','today')$$), 'ok');

\echo ===== the list hides the phone
select public.azal_host_bookings('hstest','today') as t \gset
select zz_eq('a line has the last four digits, no phone, no email', (select (e->>'phone_last4')||'|'||coalesce(e->>'phone','none')||'|'||coalesce(e->>'email','none') from jsonb_array_elements(:'t'::jsonb->'bookings') e where e->>'code'='HAAA2345'), '0100|none|none');
select zz_eq('summary: 1 booking (cancelled apart), 4 guests, 1 cancelled', (select (s->>'bookings')||'/'||(s->>'guests')||'/'||(s->>'cancelled') from (select :'t'::jsonb->'summary' s) x), '1/4/1');
select zz_eq('tomorrow lists tomorrow only', (select string_agg(e->>'code', ',') from jsonb_array_elements(public.azal_host_bookings('hstest','tomorrow')->'bookings') e), 'HEEE2345');
select zz_eq('next 7 days lists today to day 6', (select string_agg(e->>'code', ',') from jsonb_array_elements(public.azal_host_bookings('hstest','week')->'bookings') e), 'HAAA2345,HCCC2345,HEEE2345,HFFF2345');
select zz_eq('showing the phone gives the number', (public.azal_booking_phone(:'a')->>'phone'), '+13435550100');
reset role;
select zz_eq('...and is logged with who', (select count(*)::text || '|' || min(actor::text) from public.booking_phone_reveals where reservation_id = :'a'), '1|00000000-0000-0000-0000-0000000000b1');
set role authenticated; select zz_as('00000000-0000-0000-0000-0000000000b4');
select zz_eq('a signed-in guest cannot see a phone', zz_try(format($$select public.azal_booking_phone(%L)$$, :'a')), 'not_found');
select zz_eq('nobody reads the reveal log directly', zz_try($$select count(*) from public.booking_phone_reveals$$), '42501');

\echo ===== the kitchen moves bookings on
select zz_as('00000000-0000-0000-0000-0000000000b1');
select zz_eq('a cancel without a reason is refused', zz_try(format($$select public.staff_set_reservation_status(%L, 'cancelled')$$, :'tm')), 'reason_required');
select zz_eq('a blank reason is refused', zz_try(format($$select public.staff_set_reservation_status(%L, 'cancelled', '   ')$$, :'tm')), 'reason_required');
select zz_eq('a cancel with a reason', (public.staff_set_reservation_status(:'tm', 'cancelled', 'Guest called to cancel')->>'status'), 'cancelled');
select zz_eq('...the reason shows on its line', (select e2->>'reason' from jsonb_array_elements(public.azal_host_bookings('hstest','tomorrow')->'bookings') e, jsonb_array_elements(e->'events') e2 where e->>'code'='HEEE2345' and e2->>'to'='cancelled'), 'Guest called to cancel');
reset role;
select zz_eq('...one cancellation email queued', (select count(*)::text from public.reservation_outbox where reservation_id = :'tm' and kind = 'guest_cancellation'), '1');
select zz_bk('HHHH2345', now() + interval '5 minutes', 2) as soon \gset
select zz_bk('HJJJ2345', now() - interval '20 minutes', 2) as late \gset
set role authenticated; select zz_as('00000000-0000-0000-0000-0000000000b1');
select zz_eq('no-show before 15 minutes is refused', zz_try(format($$select public.staff_set_reservation_status(%L, 'no_show')$$, :'soon')), 'bad_transition');
select zz_eq('no-show after 15 minutes', (public.staff_set_reservation_status(:'late', 'no_show')->>'status'), 'no_show');
select zz_eq('seat, then complete', (public.staff_set_reservation_status(:'a', 'seated')->>'status') || '/' || (public.staff_set_reservation_status(:'a', 'completed')->>'status'), 'seated/completed');
select zz_eq('a two-argument call still works for seat (reason defaults to null)', zz_try(format($$select public.staff_set_reservation_status(%L::uuid, 'seated'::text)$$, :'wk')), 'ok');
reset role;
select zz_eq('...and only one staff_set_reservation_status exists (no reason-less overload)', (select count(*)::text from pg_proc where proname = 'staff_set_reservation_status'), '1');

\echo ===== Management report (Admin only, counts only)
set role authenticated; select zz_as('00000000-0000-0000-0000-0000000000b1');
select zz_eq('the kitchen cannot read the report', zz_try($$select public.azal_bookings_report('hstest', current_date - 3, current_date + 3)$$), 'not_allowed');
select zz_as('00000000-0000-0000-0000-0000000000a0');
select public.azal_bookings_report('hstest', (now() at time zone 'America/Toronto')::date - 2, (now() at time zone 'America/Toronto')::date + 1) as r \gset
select zz_eq('one line per day, 4 days', (select jsonb_array_length(:'r'::jsonb->'days'))::text, '4');
select zz_eq('today: 3 bookings, 1 seated, 1 no-show, 1 cancelled', (select (d->>'bookings')||'/'||(d->>'seated')||'/'||(d->>'no_show')||'/'||(d->>'cancelled') from jsonb_array_elements(:'r'::jsonb->'days') d where (d->>'day')::date = (now() at time zone 'America/Toronto')::date), '3/1/1/1');
select zz_eq('the report carries no names, phones, emails or codes', (select (:'r'::text ~* '(guest |phone|@|HAAA|name|code)')::text), 'false');
select zz_eq('more than 92 days is refused', zz_try($$select public.azal_bookings_report('hstest', current_date - 100, current_date)$$), 'invalid_range');
reset role;
select zz_eq('search_path pinned on the 0044 functions', (select count(*)::text from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname in ('azal_kitchen_can_access','azal_host_can_see','azal_host_bookings','azal_booking_phone','staff_set_reservation_status','azal_bookings_report') and array_to_string(p.proconfig, ',') like '%search_path=""%'), '6');
