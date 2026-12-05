-- 0038 Management "Bookings": behaviour tests (Claude, 2026-12-01).
-- Run on a FRESH db: production's chain + 0005 + 0037 + 0038 twice; and on the full chain. Lines start PASS/FAIL. Synthetic data only.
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
select zz_bk('HBBB2345', zz_at(18,30), 6) as b \gset
select zz_bk('HCCC2345', zz_at(19,0), 2, 'cancelled') as c \gset
select zz_bk('HDDD2345', zz_at(0,30), 3) as late \gset
select zz_bk('HEEE2345', zz_at(19,0, 3), 5) as up \gset
select zz_bk('HFFF2345', zz_at(19,0, -2), 2, 'completed') as old \gset

\echo ===== who may see the bookings
set role anon;
select zz_eq('anon cannot read the host list', zz_try($$select public.azal_host_bookings('hstest','today')$$), '42501');
reset role; set role authenticated;
select zz_as('00000000-0000-0000-0000-0000000000b4');
select zz_eq('a signed-in guest cannot read it', zz_try($$select public.azal_host_bookings('hstest','today')$$), 'not_allowed');
select zz_as('00000000-0000-0000-0000-0000000000b3');
select zz_eq('staff of another branch cannot read it', zz_try($$select public.azal_host_bookings('hstest','today')$$), 'not_allowed');
select zz_as('00000000-0000-0000-0000-0000000000b2');
select zz_eq('the branch manager reads it', zz_try($$select public.azal_host_bookings('hstest','today')$$), 'ok');
select zz_as('00000000-0000-0000-0000-0000000000b1');
select zz_eq('branch staff read it', zz_try($$select public.azal_host_bookings('hstest','today')$$), 'ok');
select zz_eq('a bad view is refused', zz_try($$select public.azal_host_bookings('hstest','all')$$), 'invalid');

\echo ===== today
select public.azal_host_bookings('hstest','today') as t \gset
select zz_eq('today lists today only, in time order', (select string_agg(e->>'code', ',') from jsonb_array_elements(:'t'::jsonb->'bookings') e), 'HDDD2345,HAAA2345,HBBB2345,HCCC2345');
select zz_eq('a line carries name, phone, party, status', (select (e->>'name')||'|'||(e->>'phone')||'|'||(e->>'party')||'|'||(e->>'status') from jsonb_array_elements(:'t'::jsonb->'bookings') e where e->>'code'='HAAA2345'), 'Guest HAAA2345|+13435550100|4|confirmed');
select zz_eq('summary: 3 tables, 13 guests (cancelled not counted), 1 cancelled', (select (s->>'tables')||'/'||(s->>'guests')||'/'||(s->>'cancelled')||'/'||(s->>'seated')||'/'||(s->>'no_show') from (select :'t'::jsonb->'summary' s) x), '3/13/1/0/0');
select zz_eq('busiest half hour: 18:30 with 10 seats', (select ((s->>'busiest_at')::timestamptz = zz_at(18,30))::text||'/'||(s->>'busiest_seats') from (select :'t'::jsonb->'summary' s) x), 'true/10');
select zz_eq('settings are shown read-only (50 seats, booking on)', (select (s->>'seats')||'/'||(s->>'booking_enabled') from (select :'t'::jsonb->'settings' s) x), '50/true');
select zz_eq('staff may not close days', :'t'::jsonb->>'can_close', 'false');
select zz_eq('upcoming lists the next 30 days', (select string_agg(e->>'code', ',') from jsonb_array_elements(public.azal_host_bookings('hstest','upcoming')->'bookings') e), 'HEEE2345');
select zz_eq('history lists the past, newest first', (select string_agg(e->>'code', ',') from jsonb_array_elements(public.azal_host_bookings('hstest','history')->'bookings') e), 'HFFF2345');

\echo ===== the host moves bookings on
select zz_eq('staff seat a table', (public.staff_set_reservation_status(:'a', 'seated')->>'status'), 'seated');
select zz_eq('staff finish it (Done)', (public.staff_set_reservation_status(:'a', 'completed')->>'status'), 'completed');
-- Time-independent: a booking that starts 5 minutes from now (b at 18:30 is already past after 18:45 Toronto).
reset role;
select zz_bk('HGGG2345', now() + interval '5 minutes', 2) as soon \gset
set role authenticated; select zz_as('00000000-0000-0000-0000-0000000000b1');
select zz_eq('no-show before 15 minutes is refused', zz_try(format($$select public.staff_set_reservation_status(%L, 'no_show')$$, :'soon')), 'bad_transition');
select zz_as('00000000-0000-0000-0000-0000000000b2');
select zz_eq('the manager may seat too (new in 0038)', (public.staff_set_reservation_status(:'b', 'seated')->>'status'), 'seated');
select zz_as('00000000-0000-0000-0000-0000000000b3');
select zz_eq('staff of another branch cannot touch it', zz_try(format($$select public.staff_set_reservation_status(%L, 'cancelled')$$, :'up')), 'not_found');
reset role;
update public.reservations set starts_at = now() - interval '20 minutes', ends_at = now() + interval '40 minutes' where id = :'late';
set role authenticated; select zz_as('00000000-0000-0000-0000-0000000000b1');
select zz_eq('no-show after 15 minutes', (public.staff_set_reservation_status(:'late', 'no_show')->>'status'), 'no_show');
select zz_eq('a host cancel queues one cancellation email', (public.staff_set_reservation_status(:'up', 'cancelled')->>'status'), 'cancelled');
reset role;
select zz_eq('...exactly one guest_cancellation row', (select count(*)::text from public.reservation_outbox where reservation_id = :'up' and kind = 'guest_cancellation'), '1');

\echo ===== closing a day
set role authenticated; select zz_as('00000000-0000-0000-0000-0000000000b1');
select zz_eq('staff cannot close a day', zz_try($$select public.azal_host_close_day('hstest', (now() at time zone 'America/Toronto')::date + 5, 'Private event')$$), 'not_allowed');
select zz_as('00000000-0000-0000-0000-0000000000b2');
select zz_eq('the manager closes a day; bookings already there are counted, not cancelled', (public.azal_host_close_day('hstest', (now() at time zone 'America/Toronto')::date + 3, 'Private event')->>'bookings_on_day'), '0');
select zz_eq('a past day cannot be closed', zz_try($$select public.azal_host_close_day('hstest', (now() at time zone 'America/Toronto')::date - 1, null)$$), 'invalid_day');
select zz_eq('the closed day shows in the list', (select string_agg((e->>'day')||':'||(e->>'reason'), ',') from jsonb_array_elements(public.azal_host_bookings('hstest','today')->'closures') e), ((now() at time zone 'America/Toronto')::date + 3)::text || ':Private event');
select zz_eq('the manager sees can_close', public.azal_host_bookings('hstest','today')->>'can_close', 'true');
reset role; set role anon;
select zz_eq('guests get no times on a closed day', (select count(*)::text from public.reservation_availability('hstest', (now() at time zone 'America/Toronto')::date + 3, 2)), '0');
reset role; set role authenticated; select zz_as('00000000-0000-0000-0000-0000000000a0');
select zz_eq('an admin reopens it', (public.azal_host_reopen_day('hstest', (now() at time zone 'America/Toronto')::date + 3)->>'closed'), 'false');
select zz_eq('...and it is gone', (select jsonb_array_length(public.azal_host_bookings('hstest','today')->'closures'))::text, '0');
reset role;
select zz_eq('search_path pinned on the new functions', (select count(*)::text from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname in ('azal_host_bookings','azal_host_close_day','azal_host_reopen_day','azal_host_can_see','staff_set_reservation_status') and array_to_string(p.proconfig, ',') like '%search_path=""%'), '5');
