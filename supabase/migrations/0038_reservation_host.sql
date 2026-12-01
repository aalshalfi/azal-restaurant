-- AZAL 0038: the Management "Bookings" screen (Claude, 2026-12-01). Apply after 0005, 0015 and 0037. Idempotent.
-- Owner-approved concept: /mnt/project-files/reservations-design/2026-12-01-reservations-{mobile,desktop}.png (11:03 Toronto).
-- Staging freely; production only on the owner's word.
--
--   * azal_host_bookings(branch, view): one call for the screen. 'today' (the branch's local day), 'upcoming' (the next
--     30 days) or 'history' (the last 60 days). Returns the booking lines, the closed days ahead, the booking
--     settings (read only), and for 'today': tables, guests, the busiest half hour and its seats, seated, no-shows,
--     cancelled. Branch staff, the branch's manager, and admins.
--   * azal_host_close_day / azal_host_reopen_day: a day closed for online booking (reservation_closures). Admin or
--     the branch's manager. Closing never cancels a booking already made: it returns how many stand on that day so
--     the host can call them.
--   * staff_set_reservation_status (0005) now also lets the branch's manager seat, finish and mark no-shows.
-- Guest data is shown only to the people who seat the guests; nothing here is anonymous.

begin;

do $pre$
begin
  if to_regclass('public.reservations') is null or to_regprocedure('public.azal_manager_can_access(text)') is null
     or to_regprocedure('public.azal_reservation_email_claim(integer)') is null then
    raise exception '0038 needs 0005, 0015 and 0037 first';
  end if;
end $pre$;

create or replace function public.azal_host_can_see(p_branch text)
returns boolean language sql stable security definer set search_path = '' as $fn$
  select public.azal_staff_can_access(p_branch) or public.azal_manager_can_access(p_branch);
$fn$;
revoke all on function public.azal_host_can_see(text) from public, anon, authenticated;

create or replace function public.azal_host_bookings(p_branch text, p_view text default 'today')
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $fn$
declare
  v_b public.branches; v_s public.reservation_settings; v_today date; v_from timestamptz; v_to timestamptz;
  v_rows jsonb; v_summary jsonb := null; v_t timestamptz; v_taken integer; v_best integer := 0; v_best_at timestamptz;
begin
  if p_view not in ('today', 'upcoming', 'history') then raise exception 'invalid'; end if;
  select * into v_b from public.branches where slug = p_branch;
  if v_b.slug is null or not public.azal_host_can_see(p_branch) then raise exception 'not_allowed'; end if;
  select * into v_s from public.reservation_settings where branch_slug = p_branch;
  v_today := (pg_catalog.now() at time zone v_b.timezone)::date;
  if p_view = 'today' then
    v_from := v_today::timestamp at time zone v_b.timezone; v_to := (v_today + 1)::timestamp at time zone v_b.timezone;
  elsif p_view = 'upcoming' then
    v_from := (v_today + 1)::timestamp at time zone v_b.timezone; v_to := (v_today + 31)::timestamp at time zone v_b.timezone;
  else
    v_from := (v_today - 60)::timestamp at time zone v_b.timezone; v_to := v_today::timestamp at time zone v_b.timezone;
  end if;

  select coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
           'id', r.id, 'code', r.code, 'name', r.guest_name, 'phone', r.guest_phone, 'party', r.party_size,
           'starts_at', r.starts_at, 'status', r.status, 'created_at', r.created_at)
           order by r.starts_at, r.created_at), '[]'::jsonb)
    into v_rows
    from (select * from public.reservations x
           where x.branch_slug = p_branch and x.starts_at >= v_from and x.starts_at < v_to
           order by x.starts_at limit 400) r;
  -- History reads newest first.
  if p_view = 'history' then
    select coalesce(pg_catalog.jsonb_agg(e order by (e->>'starts_at')::timestamptz desc), '[]'::jsonb) into v_rows
      from pg_catalog.jsonb_array_elements(v_rows) e;
  end if;

  if p_view = 'today' then
    -- The busiest half hour today: the most seats held by confirmed or seated tables at one tick.
    v_t := v_from;
    while v_t < v_to loop
      select coalesce(sum(r.party_size), 0) into v_taken from public.reservations r
       where r.branch_slug = p_branch and r.status in ('confirmed', 'seated') and r.starts_at <= v_t and r.ends_at > v_t;
      if v_taken > v_best then v_best := v_taken; v_best_at := v_t; end if;
      v_t := v_t + pg_catalog.make_interval(mins => coalesce(v_s.step_minutes, 30));
    end loop;
    select pg_catalog.jsonb_build_object(
             'tables', count(*) filter (where r.status in ('confirmed', 'seated', 'completed')),
             'guests', coalesce(sum(r.party_size) filter (where r.status in ('confirmed', 'seated', 'completed')), 0),
             'seated', count(*) filter (where r.status in ('seated', 'completed')),
             'no_show', count(*) filter (where r.status = 'no_show'),
             'cancelled', count(*) filter (where r.status = 'cancelled'),
             'busiest_at', v_best_at, 'busiest_seats', v_best)
      into v_summary
      from public.reservations r
     where r.branch_slug = p_branch and r.starts_at >= v_from and r.starts_at < v_to;
  end if;

  return pg_catalog.jsonb_build_object(
    'branch', p_branch, 'branch_name', v_b.name_en, 'timezone', v_b.timezone, 'today', v_today, 'view', p_view,
    'bookings', v_rows, 'summary', v_summary,
    'closures', coalesce((select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('day', c.closed_on, 'reason', c.reason) order by c.closed_on)
                            from public.reservation_closures c where c.branch_slug = p_branch and c.closed_on >= v_today), '[]'::jsonb),
    'settings', case when v_s.branch_slug is null then null else pg_catalog.jsonb_build_object(
      'seats', v_s.seats, 'dwell_minutes', v_s.dwell_minutes, 'step_minutes', v_s.step_minutes, 'max_party', v_s.max_party,
      'min_lead_minutes', v_s.min_lead_minutes, 'window_days', v_s.window_days, 'booking_enabled', v_s.booking_enabled) end,
    'can_close', public.azal_is_admin() or public.azal_manager_can_access(p_branch));
end;
$fn$;
revoke all on function public.azal_host_bookings(text, text) from public, anon;
grant execute on function public.azal_host_bookings(text, text) to authenticated;

create or replace function public.azal_host_close_day(p_branch text, p_day date, p_reason text default null)
returns jsonb language plpgsql security definer set search_path = '' as $fn$
declare v_b public.branches; v_n integer;
begin
  select * into v_b from public.branches where slug = p_branch;
  if v_b.slug is null or not (public.azal_is_admin() or public.azal_manager_can_access(p_branch)) then raise exception 'not_allowed'; end if;
  if p_day is null or p_day < (pg_catalog.now() at time zone v_b.timezone)::date then raise exception 'invalid_day'; end if;
  if p_reason is not null and char_length(p_reason) > 200 then raise exception 'invalid'; end if;
  insert into public.reservation_closures (branch_slug, closed_on, reason) values (p_branch, p_day, nullif(pg_catalog.btrim(p_reason), ''))
  on conflict (branch_slug, closed_on) do update set reason = excluded.reason;
  select count(*) into v_n from public.reservations r
   where r.branch_slug = p_branch and r.status = 'confirmed' and (r.starts_at at time zone v_b.timezone)::date = p_day;
  return pg_catalog.jsonb_build_object('day', p_day, 'closed', true, 'bookings_on_day', v_n);
end;
$fn$;
revoke all on function public.azal_host_close_day(text, date, text) from public, anon;
grant execute on function public.azal_host_close_day(text, date, text) to authenticated;

create or replace function public.azal_host_reopen_day(p_branch text, p_day date)
returns jsonb language plpgsql security definer set search_path = '' as $fn$
begin
  if not exists (select 1 from public.branches where slug = p_branch) or not (public.azal_is_admin() or public.azal_manager_can_access(p_branch)) then
    raise exception 'not_allowed';
  end if;
  delete from public.reservation_closures where branch_slug = p_branch and closed_on = p_day;
  return pg_catalog.jsonb_build_object('day', p_day, 'closed', false);
end;
$fn$;
revoke all on function public.azal_host_reopen_day(text, date) from public, anon;
grant execute on function public.azal_host_reopen_day(text, date) to authenticated;

-- 0005's host-stand function, unchanged except that the branch's manager may use it too.
create or replace function public.staff_set_reservation_status(p_reservation uuid, p_status text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_r public.reservations; v_ok boolean;
begin
  select * into v_r from public.reservations where id = p_reservation for update;
  if v_r.id is null or not public.azal_host_can_see(v_r.branch_slug) then raise exception 'not_found'; end if;
  v_ok := case
    when v_r.status = 'confirmed' and p_status in ('seated','cancelled') then true
    when v_r.status = 'confirmed' and p_status = 'no_show' then now() >= v_r.starts_at + interval '15 minutes'
    when v_r.status = 'seated' and p_status = 'completed' then true
    else false end;
  if not v_ok then raise exception 'bad_transition'; end if;
  update public.reservations set status = p_status, updated_at = now() where id = v_r.id;
  insert into public.reservation_events (reservation_id, from_status, to_status, actor) values (v_r.id, v_r.status, p_status, auth.uid());
  if p_status = 'cancelled' then
    insert into public.reservation_outbox (reservation_id, kind, to_email) values (v_r.id, 'guest_cancellation', v_r.guest_email)
    on conflict (reservation_id, kind) do nothing;
  end if;
  return pg_catalog.jsonb_build_object('reservation_id', v_r.id, 'status', p_status);
end;
$$;
revoke all on function public.staff_set_reservation_status(uuid, text) from public, anon;
grant execute on function public.staff_set_reservation_status(uuid, text) to authenticated;

commit;
