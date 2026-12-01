-- AZAL 0037: the table-booking emails go out (Claude, 2026-12-01). Apply after 0005 and 0033. Idempotent.
-- Staging freely; production only on the owner's word (together with 0005, which production does not have yet).
--
-- Until now reserve_table / cancel_reservation / staff_set_reservation_status (0005) wrote rows to
-- reservation_outbox that nothing ever sent. This migration gives that outbox the same life as the order outbox
-- (0033), so the existing email-sender Edge Function sends them with the existing templates:
--   guest_confirmation  -> RESERVATION_CONFIRMED  (to the guest)
--   restaurant_notice   -> RESERVATION_NOTICE     (to reservation_settings.notify_email)
--   guest_cancellation  -> RESERVATION_CANCELLED  (to the guest)
--   guest_reminder      -> RESERVATION_REMINDER   (new: to the guest, about 3 hours before the table)
-- Rules kept:
--   * the old backlog is never sent: rows that existed before this migration become 'skipped';
--   * each (reservation, kind) is emailed at most once (unique index); the sender's Idempotency-Key carries the
--     reservation id and the row id, so a crash between "sent" and "recorded" cannot send twice;
--   * nothing about a table that has already started is sent (stale), and a reminder for a booking that is no
--     longer confirmed is dropped;
--   * failures retry at 2, 4, 8, 16 minutes, then stay 'failed' and visible; only the service role touches any of it.
-- The booking itself never waits for, or is undone by, an email.

begin;

do $pre$
begin
  if to_regclass('public.reservation_outbox') is null or to_regprocedure('public.reserve_table(text,timestamptz,integer,text,text,text,text)') is null then
    raise exception '0037 needs 0005 (reservations) first';
  end if;
  if to_regprocedure('public.azal_email_claim(integer)') is null then
    raise exception '0037 needs 0033 (email sender) first';
  end if;
end $pre$;

-- ---------- the outbox learns a life cycle ----------
do $cols$
begin
  -- First run only: everything already in the outbox is history. Sent rows stay sent; unsent rows are never sent.
  if not exists (select 1 from information_schema.columns
                  where table_schema = 'public' and table_name = 'reservation_outbox' and column_name = 'status') then
    alter table public.reservation_outbox add column status text not null default 'queued';
    update public.reservation_outbox set status = case when sent_at is not null then 'sent' else 'skipped' end,
           last_error = case when sent_at is not null then last_error else 'backlog_before_sender' end;
  end if;
end $cols$;
alter table public.reservation_outbox add column if not exists available_at timestamptz not null default now();
alter table public.reservation_outbox add column if not exists provider_message_id text;
alter table public.reservation_outbox drop constraint if exists reservation_outbox_status_check;
alter table public.reservation_outbox add constraint reservation_outbox_status_check
  check (status in ('queued', 'sending', 'sent', 'failed', 'skipped'));
alter table public.reservation_outbox drop constraint if exists reservation_outbox_kind_check;
alter table public.reservation_outbox add constraint reservation_outbox_kind_check
  check (kind in ('guest_confirmation', 'restaurant_notice', 'guest_cancellation', 'guest_reminder'));
create unique index if not exists reservation_outbox_once_idx on public.reservation_outbox (reservation_id, kind);
create index if not exists reservation_outbox_due_idx on public.reservation_outbox (available_at, id)
  where status in ('queued', 'failed', 'sending');

-- ---------- what a booking email carries (the fields email-templates.mjs reads) ----------
create or replace function public.azal_email_reservation_payload(p_reservation uuid, p_event text)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $fn$
  select pg_catalog.jsonb_build_object(
    'event_type', p_event,
    'reservation_id', r.id,
    'code', r.code,
    'branch_name', b.name_en,
    'guest_name', r.guest_name,
    'guest_phone', r.guest_phone,
    'party_size', r.party_size,
    'starts_at', r.starts_at,
    'status', r.status,
    'now', pg_catalog.now())
  from public.reservations r join public.branches b on b.slug = r.branch_slug
  where r.id = p_reservation;
$fn$;
revoke all on function public.azal_email_reservation_payload(uuid, text) from public, anon, authenticated;

-- ---------- the sender's two doors (service role only), twins of 0033's ----------
-- One call: queue the reminders that are due, drop what is stale, then lease up to p_limit rows for 5 minutes.
-- A reminder goes to a confirmed booking that starts within 3 hours (and more than 30 minutes from now) and was
-- made at least 6 hours before its start: someone who booked this afternoon for tonight needs no reminder.
create or replace function public.azal_reservation_email_claim(p_limit integer default 10)
returns table (id bigint, event_type text, to_email text, payload jsonb, attempts integer)
language plpgsql
security definer
set search_path = ''
as $fn$
begin
  insert into public.reservation_outbox (reservation_id, kind, to_email)
  select r.id, 'guest_reminder', r.guest_email
    from public.reservations r
   where r.status = 'confirmed'
     and r.starts_at > pg_catalog.now() + interval '30 minutes'
     and r.starts_at <= pg_catalog.now() + interval '3 hours'
     and r.created_at <= r.starts_at - interval '6 hours'
  on conflict (reservation_id, kind) do nothing;

  update public.reservation_outbox ob set status = 'skipped', last_error = 'stale'
    from public.reservations r
   where r.id = ob.reservation_id
     and ob.status in ('queued', 'failed', 'sending') and ob.available_at <= pg_catalog.now()
     and (r.starts_at <= pg_catalog.now()
       or (ob.kind = 'guest_reminder' and r.status <> 'confirmed')
       or ob.created_at < pg_catalog.now() - interval '6 hours');

  return query
  update public.reservation_outbox ob
     set status = 'sending', attempts = ob.attempts + 1, available_at = pg_catalog.now() + interval '5 minutes'
   where ob.id in (
     select x.id from public.reservation_outbox x
      where x.status in ('queued', 'failed', 'sending') and x.available_at <= pg_catalog.now()
        and x.attempts < 5 and x.to_email is not null
      order by x.id
      limit greatest(1, least(coalesce(p_limit, 10), 50))
      for update skip locked)
  returning ob.id,
            case ob.kind when 'guest_confirmation' then 'RESERVATION_CONFIRMED'
                         when 'restaurant_notice'  then 'RESERVATION_NOTICE'
                         when 'guest_cancellation' then 'RESERVATION_CANCELLED'
                         else 'RESERVATION_REMINDER' end,
            ob.to_email,
            public.azal_email_reservation_payload(ob.reservation_id,
              case ob.kind when 'guest_confirmation' then 'RESERVATION_CONFIRMED'
                           when 'restaurant_notice'  then 'RESERVATION_NOTICE'
                           when 'guest_cancellation' then 'RESERVATION_CANCELLED'
                           else 'RESERVATION_REMINDER' end),
            ob.attempts;
end;
$fn$;
revoke all on function public.azal_reservation_email_claim(integer) from public, anon, authenticated;
grant execute on function public.azal_reservation_email_claim(integer) to service_role;

create or replace function public.azal_reservation_email_result(p_id bigint, p_ok boolean, p_provider_id text default null, p_error text default null)
returns text
language plpgsql
security definer
set search_path = ''
as $fn$
declare v public.reservation_outbox;
begin
  select * into v from public.reservation_outbox where id = p_id for update;
  if not found then return 'not_found'; end if;
  if v.status <> 'sending' then return 'not_held'; end if;
  if p_ok then
    update public.reservation_outbox set status = 'sent', sent_at = pg_catalog.now(), last_error = null,
           provider_message_id = pg_catalog.left(p_provider_id, 200)
     where id = p_id;
    return 'sent';
  end if;
  update public.reservation_outbox set status = 'failed', last_error = pg_catalog.left(coalesce(p_error, 'unknown'), 500),
         available_at = pg_catalog.now() + pg_catalog.make_interval(mins => (2 ^ least(v.attempts, 4))::integer)
   where id = p_id;
  return 'failed';
end;
$fn$;
revoke all on function public.azal_reservation_email_result(bigint, boolean, text, text) from public, anon, authenticated;
grant execute on function public.azal_reservation_email_result(bigint, boolean, text, text) to service_role;

commit;
