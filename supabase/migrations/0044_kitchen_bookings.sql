-- AZAL 0044: bookings move into the Kitchen; Management keeps a report (Claude, 2026-12-07; Request #44, Decision 17).
-- Owner-approved concept: docs/design-concepts/2026-12-07-k44-bookings-{mobile,desktop}.png (approved 2026-12-06 20:42 Toronto).
-- Apply after 0038 and 0043. Idempotent. Staging freely; production only on the owner's word.
--
--   * azal_kitchen_can_access(branch): a kitchen (staff) account with access to that branch. Admin and manager are
--     NOT kitchen: the role comes from user_roles only, never from email text.
--   * azal_host_can_see now means the kitchen only, so azal_host_bookings and staff_set_reservation_status refuse an
--     Admin or manager token at the API (not only in the screens).
--   * azal_host_bookings: views 'today', 'tomorrow', 'week' (the next 7 days from today), 'upcoming', 'history'. The
--     phone is no longer in the list: only its last four digits. Each line carries its status changes.
--   * azal_booking_phone(reservation): the whole number, for the kitchen of that branch, and every call is logged in
--     booking_phone_reveals (who, when).
--   * staff_set_reservation_status(reservation, status, reason): a cancel needs a reason (1-200 characters), kept on
--     the status change. The two-argument form is replaced (it could cancel without a reason).
--   * azal_bookings_report(branch, from, to): Admin only. Counts per day: bookings, guests, seated, no-shows,
--     cancelled. No names, phones, emails or codes. At most 92 days.
-- Closing a day (azal_host_close_day / reopen) stays with Admin: it is a booking-hours setting, not a booking action.

begin;

do $pre$
begin
  if to_regprocedure('public.azal_host_bookings(text,text)') is null or to_regprocedure('public.azal_branch_pause_info(text)') is null then
    raise exception '0044 needs 0038 and 0043 first';
  end if;
end $pre$;

create or replace function public.azal_kitchen_can_access(p_branch text)
returns boolean language sql stable security definer set search_path = '' as $fn$
  select auth.uid() is not null and exists (
    select 1 from public.user_roles r join public.staff_branch_access a on a.user_id = r.user_id
     where r.user_id = auth.uid() and r.role = 'staff' and a.branch_slug = p_branch);
$fn$;
revoke all on function public.azal_kitchen_can_access(text) from public, anon, authenticated;

create or replace function public.azal_host_can_see(p_branch text)
returns boolean language sql stable security definer set search_path = '' as $fn$
  select public.azal_kitchen_can_access(p_branch);
$fn$;
revoke all on function public.azal_host_can_see(text) from public, anon, authenticated;

alter table public.reservation_events add column if not exists reason text;
do $c$ begin
  if not exists (select 1 from pg_constraint where conname = 'reservation_events_reason_len') then
    alter table public.reservation_events add constraint reservation_events_reason_len check (reason is null or char_length(reason) between 1 and 200);
  end if;
end $c$;

create table if not exists public.booking_phone_reveals (
  id bigint generated always as identity primary key,
  reservation_id uuid not null references public.reservations(id) on delete restrict,
  actor uuid not null,
  at timestamptz not null default now()
);
alter table public.booking_phone_reveals enable row level security;
revoke all on table public.booking_phone_reveals from public, anon, authenticated;

create or replace function public.azal_host_bookings(p_branch text, p_view text default 'today')
returns jsonb language plpgsql stable security definer set search_path = '' as $fn$
declare
  v_b public.branches; v_today date; v_from timestamptz; v_to timestamptz; v_rows jsonb; v_summary jsonb;
begin
  if p_view not in ('today', 'tomorrow', 'week', 'upcoming', 'history') then raise exception 'invalid'; end if;
  select * into v_b from public.branches where slug = p_branch;
  if v_b.slug is null or not public.azal_host_can_see(p_branch) then raise exception 'not_allowed'; end if;
  v_today := (pg_catalog.now() at time zone v_b.timezone)::date;
  v_from := case p_view when 'tomorrow' then v_today + 1 when 'upcoming' then v_today + 1 when 'history' then v_today - 60 else v_today end
            ::timestamp at time zone v_b.timezone;
  v_to := case p_view when 'today' then v_today + 1 when 'tomorrow' then v_today + 2 when 'week' then v_today + 7
                       when 'upcoming' then v_today + 31 else v_today end::timestamp at time zone v_b.timezone;

  select coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
           'id', r.id, 'code', r.code, 'name', r.guest_name, 'phone_last4', pg_catalog.right(r.guest_phone, 4),
           'party', r.party_size, 'starts_at', r.starts_at, 'status', r.status, 'created_at', r.created_at,
           'events', coalesce((select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('to', e.to_status, 'at', e.at, 'reason', e.reason) order by e.at)
                                 from public.reservation_events e where e.reservation_id = r.id), '[]'::jsonb))
           order by r.starts_at, r.created_at), '[]'::jsonb)
    into v_rows
    from (select * from public.reservations x
           where x.branch_slug = p_branch and x.starts_at >= v_from and x.starts_at < v_to
           order by x.starts_at limit 400) r;
  if p_view = 'history' then
    select coalesce(pg_catalog.jsonb_agg(e order by (e->>'starts_at')::timestamptz desc), '[]'::jsonb) into v_rows
      from pg_catalog.jsonb_array_elements(v_rows) e;
  end if;

  select pg_catalog.jsonb_build_object(
           'bookings', count(*) filter (where r.status <> 'cancelled'),
           'guests', coalesce(sum(r.party_size) filter (where r.status in ('confirmed', 'seated', 'completed')), 0),
           'seated', count(*) filter (where r.status in ('seated', 'completed')),
           'late', count(*) filter (where r.status = 'confirmed' and r.starts_at < pg_catalog.now()),
           'no_show', count(*) filter (where r.status = 'no_show'),
           'cancelled', count(*) filter (where r.status = 'cancelled'))
    into v_summary
    from public.reservations r
   where r.branch_slug = p_branch and r.starts_at >= v_from and r.starts_at < v_to;

  return pg_catalog.jsonb_build_object('branch', p_branch, 'branch_name', v_b.name_en, 'timezone', v_b.timezone,
    'today', v_today, 'view', p_view, 'now', pg_catalog.now(), 'bookings', v_rows, 'summary', v_summary);
end;
$fn$;
revoke all on function public.azal_host_bookings(text, text) from public, anon;
grant execute on function public.azal_host_bookings(text, text) to authenticated;

create or replace function public.azal_booking_phone(p_reservation uuid)
returns jsonb language plpgsql security definer set search_path = '' as $fn$
declare v_r public.reservations;
begin
  select * into v_r from public.reservations where id = p_reservation;
  if v_r.id is null or not public.azal_host_can_see(v_r.branch_slug) then raise exception 'not_found'; end if;
  insert into public.booking_phone_reveals (reservation_id, actor) values (v_r.id, auth.uid());
  return pg_catalog.jsonb_build_object('reservation_id', v_r.id, 'phone', v_r.guest_phone, 'shown_at', pg_catalog.now());
end;
$fn$;
revoke all on function public.azal_booking_phone(uuid) from public, anon;
grant execute on function public.azal_booking_phone(uuid) to authenticated;

drop function if exists public.staff_set_reservation_status(uuid, text);
create or replace function public.staff_set_reservation_status(p_reservation uuid, p_status text, p_reason text default null)
returns jsonb language plpgsql security definer set search_path = '' as $fn$
declare v_r public.reservations; v_ok boolean; v_reason text := nullif(pg_catalog.btrim(coalesce(p_reason, '')), '');
begin
  select * into v_r from public.reservations where id = p_reservation for update;
  if v_r.id is null or not public.azal_host_can_see(v_r.branch_slug) then raise exception 'not_found'; end if;
  if p_status = 'cancelled' and (v_reason is null or char_length(v_reason) > 200) then raise exception 'reason_required'; end if;
  if v_reason is not null and char_length(v_reason) > 200 then raise exception 'invalid'; end if;
  v_ok := case
    when v_r.status = 'confirmed' and p_status in ('seated', 'cancelled') then true
    when v_r.status = 'confirmed' and p_status = 'no_show' then pg_catalog.now() >= v_r.starts_at + interval '15 minutes'
    when v_r.status = 'seated' and p_status = 'completed' then true
    else false end;
  if not v_ok then raise exception 'bad_transition'; end if;
  update public.reservations set status = p_status, updated_at = pg_catalog.now() where id = v_r.id;
  insert into public.reservation_events (reservation_id, from_status, to_status, actor, reason)
  values (v_r.id, v_r.status, p_status, auth.uid(), case when p_status = 'cancelled' then v_reason end);
  if p_status = 'cancelled' then
    insert into public.reservation_outbox (reservation_id, kind, to_email) values (v_r.id, 'guest_cancellation', v_r.guest_email)
    on conflict (reservation_id, kind) do nothing;
  end if;
  return pg_catalog.jsonb_build_object('reservation_id', v_r.id, 'status', p_status);
end;
$fn$;
revoke all on function public.staff_set_reservation_status(uuid, text, text) from public, anon;
grant execute on function public.staff_set_reservation_status(uuid, text, text) to authenticated;

create or replace function public.azal_bookings_report(p_branch text, p_from date, p_to date)
returns jsonb language plpgsql stable security definer set search_path = '' as $fn$
declare v_b public.branches;
begin
  if not public.azal_is_admin() then raise exception 'not_allowed'; end if;
  select * into v_b from public.branches where slug = p_branch;
  if v_b.slug is null then raise exception 'not_allowed'; end if;
  if p_from is null or p_to is null or p_to < p_from or p_to - p_from > 91 then raise exception 'invalid_range'; end if;
  return pg_catalog.jsonb_build_object('branch', p_branch, 'from', p_from, 'to', p_to, 'timezone', v_b.timezone,
    'today', (pg_catalog.now() at time zone v_b.timezone)::date,
    -- Booking-hours settings stay with Management (closing a day is a schedule setting, not a booking action).
    'closures', coalesce((select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('day', c.closed_on, 'reason', c.reason) order by c.closed_on)
                            from public.reservation_closures c where c.branch_slug = p_branch and c.closed_on >= (pg_catalog.now() at time zone v_b.timezone)::date), '[]'::jsonb),
    'settings', (select pg_catalog.jsonb_build_object('seats', s.seats, 'dwell_minutes', s.dwell_minutes, 'step_minutes', s.step_minutes, 'max_party', s.max_party,
                   'min_lead_minutes', s.min_lead_minutes, 'window_days', s.window_days, 'booking_enabled', s.booking_enabled)
                   from public.reservation_settings s where s.branch_slug = p_branch),
    'days', (select coalesce(pg_catalog.jsonb_agg(pg_catalog.to_jsonb(x) order by x.day), '[]'::jsonb) from (
               select d.day,
                      count(r.id) filter (where r.status <> 'cancelled') as bookings,
                      coalesce(sum(r.party_size) filter (where r.status in ('confirmed', 'seated', 'completed')), 0) as guests,
                      count(r.id) filter (where r.status in ('seated', 'completed')) as seated,
                      count(r.id) filter (where r.status = 'no_show') as no_show,
                      count(r.id) filter (where r.status = 'cancelled') as cancelled
                 from (select g::date as day from pg_catalog.generate_series(p_from::timestamp, p_to::timestamp, interval '1 day') g) d
                 left join public.reservations r on r.branch_slug = p_branch and (r.starts_at at time zone v_b.timezone)::date = d.day
                group by d.day) x));
end;
$fn$;
revoke all on function public.azal_bookings_report(text, date, date) from public, anon;
grant execute on function public.azal_bookings_report(text, date, date) to authenticated;

commit;
