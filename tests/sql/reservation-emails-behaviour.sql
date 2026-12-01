-- 0037 reservation emails: behaviour tests (Claude, 2026-12-01).
-- Run on a FRESH db: production's chain, then 0005, tests/sql/reservation-emails-seed.sql, then 0037 twice;
-- and on the full chain with the seed before 0037. Lines start PASS/FAIL. Synthetic data only, no network.
--
-- What these pin: a booking's confirmation and the restaurant's notice reach the sender; cancellations do too;
-- a reminder is queued once, about 3 hours before, and only for a confirmed booking made well ahead; nothing is
-- sent about a table that has started; the pre-0037 backlog is never sent; a rerun of 0037 changes nothing;
-- only the service role can claim or record.
\set ON_ERROR_STOP 0
create or replace function public.zz_try(sql text) returns text language plpgsql as $$
begin execute sql; return 'ok'; exception when others then return coalesce(nullif(sqlerrm,''), sqlstate) || '|' || sqlstate; end $$;
create or replace function public.zz_eq(name text, got text, want text) returns text language sql as $$
select case when got = want or split_part(got,'|',1) = want or split_part(got,'|',2) = want then 'PASS  ' || name else 'FAIL  ' || name || '  (got ' || coalesce(got,'NULL') || ', want ' || want || ')' end $$;
grant execute on function public.zz_try(text), public.zz_eq(text,text,text) to anon, authenticated, service_role;
create or replace function public.zz_t(h int, m int, plus int default 3) returns timestamptz language sql as $$
select (((now() at time zone 'America/Toronto')::date + plus) + make_time(h, m, 0)) at time zone 'America/Toronto' $$;
grant execute on function public.zz_t(int,int,int) to anon, authenticated, service_role;
-- A booking placed directly (as if made long ago), for the reminder and stale rules.
create or replace function public.zz_direct(p_code text, p_starts timestamptz, p_created timestamptz, p_status text default 'confirmed') returns uuid language sql as $$
insert into public.reservations (branch_slug, guest_name, guest_email, guest_phone, party_size, starts_at, ends_at, status, code, idempotency_key, request_hash, created_at)
values ('rmtest', 'Direct ' || p_code, lower(p_code) || '@example.invalid', '+13435550100', 3, p_starts, p_starts + interval '60 minutes', p_status, p_code, 'direct-key-' || p_code || '-000', 'x', p_created)
returning id $$;

\echo ===== the backlog from before 0037 is never sent
select zz_eq('pre-0037 rows are skipped as backlog', (select string_agg(distinct ob.status || ':' || ob.last_error, ',') from public.reservation_outbox ob join public.reservations r on r.id = ob.reservation_id where r.guest_email = 'old@example.invalid'), 'skipped:backlog_before_sender');
select zz_eq('the backlog booking itself is untouched (still confirmed)', (select status from public.reservations where guest_email = 'old@example.invalid'), 'confirmed');

\echo ===== a guest books: two emails are queued
set role anon;
select public.reserve_table('rmtest', zz_t(19,0), 4, 'Sara A.', 'sara@example.invalid', '343 555 0101', 'rm-key-0000000001') as r1 \gset
reset role;
select zz_eq('confirmation + restaurant notice queued', (select string_agg(ob.kind || ':' || ob.status || ':' || ob.to_email, ',' order by ob.kind) from public.reservation_outbox ob join public.reservations r on r.id = ob.reservation_id where r.code = :'r1'::jsonb->>'code'),
  'guest_confirmation:queued:sara@example.invalid,restaurant_notice:queued:host@example.invalid');

\echo ===== rerunning 0037 changes nothing
\ir ../../supabase/migrations/0037_reservation_emails.sql
select zz_eq('a rerun keeps new rows queued (only the first run skips the backlog)', (select count(*)::text from public.reservation_outbox ob join public.reservations r on r.id = ob.reservation_id where r.code = :'r1'::jsonb->>'code' and ob.status = 'queued'), '2');

\echo ===== only the service role opens the sender doors
set role anon;
select zz_eq('anon cannot claim', zz_try($$select * from public.azal_reservation_email_claim(10)$$), '42501');
select zz_eq('anon cannot record', zz_try($$select public.azal_reservation_email_result(1, true, 'x', null)$$), '42501');
reset role; set role authenticated;
select zz_eq('a signed-in user cannot claim', zz_try($$select * from public.azal_reservation_email_claim(10)$$), '42501');
select zz_eq('a signed-in user cannot build a payload', zz_try($$select public.azal_email_reservation_payload(gen_random_uuid(), 'x')$$), '42501');
reset role;

\echo ===== the sender claims, sends, records
set role service_role;
create temp table c1 as select * from public.azal_reservation_email_claim(10);
reset role;
select zz_eq('claim returns the two new rows (never the backlog)', (select string_agg(event_type, ',' order by event_type) from c1), 'RESERVATION_CONFIRMED,RESERVATION_NOTICE');
select zz_eq('payload carries what the template reads', (select (payload->>'code') || '|' || (payload->>'guest_name') || '|' || (payload->>'party_size') || '|' || (payload->>'branch_name') || '|' || (payload->>'guest_phone') || '|' || ((payload->>'starts_at')::timestamptz = zz_t(19,0))::text || '|' || (payload ? 'now')::text from c1 where event_type = 'RESERVATION_CONFIRMED'),
  (:'r1'::jsonb->>'code') || '|Sara A.|4|Ottawa|+13435550101|true|true');
select zz_eq('claimed rows are leased (sending, attempt 1)', (select string_agg(distinct status || ':' || attempts, ',') from public.reservation_outbox where id in (select id from c1)), 'sending:1');
set role service_role;
select zz_eq('a second claim inside the lease gets nothing', (select count(*)::text from public.azal_reservation_email_claim(10)), '0');
select zz_eq('record ok', public.azal_reservation_email_result((select id from c1 where event_type = 'RESERVATION_CONFIRMED'), true, 'msg_1', null), 'sent');
select zz_eq('recording twice is refused (not_held)', public.azal_reservation_email_result((select id from c1 where event_type = 'RESERVATION_CONFIRMED'), true, 'msg_1', null), 'not_held');
select zz_eq('record a failure', public.azal_reservation_email_result((select id from c1 where event_type = 'RESERVATION_NOTICE'), false, null, 'resend_500'), 'failed');
select zz_eq('unknown row', public.azal_reservation_email_result(-1, true, null, null), 'not_found');
reset role;
select zz_eq('sent row has its time and provider id', (select status || ':' || (sent_at is not null)::text || ':' || provider_message_id from public.reservation_outbox where id = (select id from c1 where event_type = 'RESERVATION_CONFIRMED')), 'sent:true:msg_1');
select zz_eq('failed row waits about 2 minutes before a retry', (select status || ':' || last_error || ':' || (available_at between now() + interval '110 seconds' and now() + interval '130 seconds')::text from public.reservation_outbox where id = (select id from c1 where event_type = 'RESERVATION_NOTICE')), 'failed:resend_500:true');
update public.reservation_outbox set available_at = now() - interval '1 second' where id = (select id from c1 where event_type = 'RESERVATION_NOTICE');
set role service_role;
select zz_eq('after the wait the failed row is claimed again (attempt 2)', (select event_type || ':' || attempts from public.azal_reservation_email_claim(10)), 'RESERVATION_NOTICE:2');
reset role;

\echo ===== a guest cancels: the cancellation is emailed once
set role anon;
select zz_eq('guest cancels', (public.cancel_reservation(:'r1'::jsonb->>'code', 'sara@example.invalid')->>'status'), 'cancelled');
reset role;
set role service_role;
select zz_eq('the cancellation is claimed', (select string_agg(event_type || ':' || to_email || ':' || (payload->>'status'), ',') from public.azal_reservation_email_claim(10)), 'RESERVATION_CANCELLED:sara@example.invalid:cancelled');
reset role;

\echo ===== reminders
select zz_direct('RMDA2345', now() + interval '2 hours', now() - interval '2 days') as rem_ok \gset
select zz_direct('RMDB2345', now() + interval '2 hours', now() - interval '1 hour') as rem_late_booker \gset
select zz_direct('RMDC2345', now() + interval '5 hours', now() - interval '2 days') as rem_too_early \gset
select zz_direct('RMDD2345', now() + interval '2 hours', now() - interval '2 days', 'cancelled') as rem_cancelled \gset
select zz_direct('RMDE2345', now() + interval '20 minutes', now() - interval '2 days') as rem_too_close \gset
set role service_role;
create temp table c2 as select * from public.azal_reservation_email_claim(50);
reset role;
select zz_eq('a reminder goes only to the confirmed booking made well ahead, 30 min to 3 h out', (select string_agg(payload->>'code', ',') from c2 where event_type = 'RESERVATION_REMINDER'), 'RMDA2345');
select zz_eq('reminder is addressed to the guest and knows "now"', (select to_email || ':' || (payload ? 'now')::text from c2 where event_type = 'RESERVATION_REMINDER'), 'rmda2345@example.invalid:true');
update public.reservation_outbox set status = 'queued', available_at = now() - interval '1 second' where kind = 'guest_reminder';
set role service_role;
select zz_eq('the reminder is never queued twice', (select count(*)::text from public.azal_reservation_email_claim(50) where event_type = 'RESERVATION_REMINDER'), '1');
reset role;
select zz_eq('one reminder row per booking', (select count(*)::text from public.reservation_outbox where kind = 'guest_reminder'), '1');
-- the booking is cancelled before its queued reminder goes out: the reminder is dropped
update public.reservation_outbox set status = 'queued', available_at = now() - interval '1 second' where kind = 'guest_reminder';
update public.reservations set status = 'cancelled' where id = :'rem_ok';
set role service_role;
select zz_eq('a reminder for a cancelled booking is not sent', (select count(*)::text from public.azal_reservation_email_claim(50) where event_type = 'RESERVATION_REMINDER'), '0');
reset role;
select zz_eq('...it is skipped as stale', (select status || ':' || last_error from public.reservation_outbox where kind = 'guest_reminder'), 'skipped:stale');

\echo ===== nothing about a table that has already started
select zz_direct('RMDF2345', now() - interval '10 minutes', now() - interval '2 days') as started \gset
insert into public.reservation_outbox (reservation_id, kind, to_email) values (:'started', 'guest_confirmation', 'rmdf2345@example.invalid');
set role service_role;
select zz_eq('a confirmation for a started table is not claimed', (select count(*)::text from public.azal_reservation_email_claim(50) where payload->>'code' = 'RMDF2345'), '0');
reset role;
select zz_eq('...it is skipped as stale', (select status || ':' || last_error from public.reservation_outbox where reservation_id = :'started'), 'skipped:stale');

\echo ===== the order sender is unchanged
set role service_role;
select zz_eq('order claim still works beside it', zz_try($$select * from public.azal_email_claim(10)$$), 'ok');
reset role;
select zz_eq('search_path is pinned on the new functions', (select count(*)::text from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname in ('azal_reservation_email_claim','azal_reservation_email_result','azal_email_reservation_payload') and array_to_string(p.proconfig, ',') like '%search_path=""%'), '3');
