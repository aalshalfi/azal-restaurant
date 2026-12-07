-- AZAL 0046: kitchen print jobs, step S1 of PRINT-APP-1 / Request #52 (Claude, 2026-12-07 Toronto).
-- Owner-approved concept: docs/design-concepts/2026-12-06-print-app-{tabletA,tabletB,phone}.png (approved
-- 2026-12-06 21:57 Toronto). Apply after 0045. Idempotent. Staging freely; production only on the owner's word.
--
-- What this gives the kitchen (no printer or app needed to test it):
--   * print_jobs: ONE 'order' ticket per order, created by a trigger in the same transaction that moves the order out
--     of 'placed' (accept, or prepare straight from placed). The unique key (order, kind, reprint_no) makes a retried
--     or repeated accept create nothing. Reprints are new rows (kind 'reprint', number 1, 2, ...).
--   * States: queued -> claimed (one station, short lease) -> sent -> printed | unconfirmed; failed_before_send goes
--     back to queued (nothing came out, so printing again cannot duplicate). A claimed job whose lease runs out goes
--     back to the queue; a SENT job whose lease runs out becomes 'unconfirmed' and is never printed again by itself:
--     the kitchen answers "did it come out? yes / reprint". Jobs for an order that was cancelled or handed over before
--     printing, and jobs older than 12 hours, are closed without printing (no flood of old tickets when the app opens).
--   * print_stations: the Android app (S2) registers itself as a named station of a branch and reports its printer's
--     status every few seconds. The answer tells it how many paid orders still wait for acceptance, so the app's own
--     service can keep the new-order sound ringing (owner, 2026-12-06 21:56) without the web page.
--   * The ticket is built when a station claims the job (azal_print_ticket), from the order as it is then, so no copy
--     of the guest's phone is stored in the print tables and the promised ready time set just after accept is on it.
--   * Print state never touches order state. Nothing here changes orders, payments or points.
-- Who may do what (role from user_roles, never from email text):
--   kitchen of the branch (azal_kitchen_can_access): register a station, heartbeat, claim, report results;
--   anyone who works the branch's service (staff, its manager, Admin; azal_service_can_access): read the print board,
--   ask for a reprint, answer "it printed". Tables are not readable or writable directly by any client role.

begin;

do $pre$
begin
  if to_regprocedure('public.azal_kitchen_can_access(text)') is null
     or to_regprocedure('public.azal_service_can_access(text)') is null then
    raise exception '0046 needs 0027 and 0044 first';
  end if;
end $pre$;

create table if not exists public.print_stations (
  id uuid primary key default gen_random_uuid(),
  branch_slug text not null references public.branches(slug) on delete restrict,
  name text not null check (char_length(name) between 1 and 60),
  printer_status text not null default 'unknown'
    check (printer_status in ('ready','offline','paper_out','cover_open','error','unknown')),
  printer_label text check (printer_label is null or char_length(printer_label) <= 80),
  last_seen_at timestamptz not null default now(),
  created_by uuid not null,
  created_at timestamptz not null default now(),
  constraint print_stations_branch_name unique (branch_slug, name)
);
alter table public.print_stations enable row level security;
revoke all on table public.print_stations from public, anon, authenticated;

create table if not exists public.print_jobs (
  id bigint generated always as identity primary key,
  order_id uuid not null references public.orders(id) on delete restrict,
  branch_slug text not null references public.branches(slug) on delete restrict,
  kind text not null check (kind in ('order','reprint')),
  reprint_no integer not null default 0 check (reprint_no >= 0),
  state text not null default 'queued'
    check (state in ('queued','claimed','sent','printed','unconfirmed','reprinted','skipped')),
  reason text check (reason is null or char_length(reason) <= 120),
  station_id uuid references public.print_stations(id) on delete set null,
  lease_until timestamptz,
  attempts integer not null default 0 check (attempts >= 0),
  requested_by uuid,
  confirmed_by uuid,
  created_at timestamptz not null default now(),
  claimed_at timestamptz,
  sent_at timestamptz,
  printed_at timestamptz,
  updated_at timestamptz not null default now(),
  constraint print_jobs_one_per_order unique (order_id, kind, reprint_no),
  constraint print_jobs_kind_number check ((kind = 'order' and reprint_no = 0) or (kind = 'reprint' and reprint_no >= 1))
);
create index if not exists print_jobs_branch_queue_idx on public.print_jobs (branch_slug, created_at, id) where state in ('queued','claimed','sent');
create index if not exists print_jobs_branch_recent_idx on public.print_jobs (branch_slug, created_at desc);
alter table public.print_jobs enable row level security;
revoke all on table public.print_jobs from public, anon, authenticated;

-- The ticket, printer-neutral, built from the order as it is now (approved single-sheet concept, 2026-12-05).
-- Internal: reached only through azal_print_claim. No card details are stored anywhere, so none are printed.
create or replace function public.azal_print_ticket(p_order uuid)
returns jsonb language sql stable security definer set search_path = '' as $fn$
  select pg_catalog.jsonb_build_object(
    'order_id', o.id, 'order_code', o.order_code, 'branch', o.branch_slug,
    'branch_name_en', b.name_en, 'branch_name_fr', b.name_fr, 'city', b.city, 'timezone', b.timezone,
    'placed_at', o.placed_at,
    'accepted_at', (select pg_catalog.min(e.created_at) from public.order_events e where e.order_id = o.id and e.to_status in ('accepted','preparing')),
    'ready_by', o.ready_by, 'pickup_slot', o.pickup_slot, 'asap', o.asap,
    'customer_note', o.customer_note, 'contact_phone', o.contact_phone, 'member', o.user_id is not null,
    'subtotal_cents', o.subtotal_cents, 'discount_cents', o.discount_cents, 'tax_rate_bps', o.tax_rate_bps,
    'tax_cents', o.tax_cents, 'tip_cents', o.tip_cents, 'total_cents', o.total_cents, 'payment_status', o.payment_status,
    'points_on_pickup', case when o.user_id is not null then ((o.subtotal_cents - o.discount_cents) * 10) / 100 else 0 end,
    'items', coalesce((
      select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
        'quantity', i.quantity, 'name_en', i.item_name_en_snapshot, 'name_fr', i.item_name_fr_snapshot,
        'name_ar', i.item_name_ar_snapshot, 'line_total_cents', i.line_total_cents,
        'options', coalesce((
          select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
            'quantity', p.quantity, 'group_en', p.group_name_en_snapshot, 'name_en', p.option_name_en_snapshot,
            'name_fr', p.option_name_fr_snapshot, 'name_ar', p.option_name_ar_snapshot) order by p.id)
            from public.order_item_options p where p.order_item_id = i.id), '[]'::jsonb))
        order by i.id)
        from public.order_items i where i.order_id = o.id and i.removed_at is null), '[]'::jsonb))
    from public.orders o join public.branches b on b.slug = o.branch_slug
   where o.id = p_order;
$fn$;
revoke all on function public.azal_print_ticket(uuid) from public, anon, authenticated;

-- The one ticket per order, in the transaction that takes the order out of 'placed'.
create or replace function public.azal_print_on_accept()
returns trigger language plpgsql security definer set search_path = '' as $fn$
begin
  if old.fulfilment_status = 'placed' and new.fulfilment_status in ('accepted','preparing','ready') and new.payment_status = 'paid' then
    insert into public.print_jobs (order_id, branch_slug, kind, reprint_no, requested_by)
    values (new.id, new.branch_slug, 'order', 0, auth.uid())
    on conflict (order_id, kind, reprint_no) do nothing;
  end if;
  return null;
end;
$fn$;
revoke all on function public.azal_print_on_accept() from public, anon, authenticated;
drop trigger if exists orders_print_on_accept on public.orders;
create trigger orders_print_on_accept
  after update of fulfilment_status on public.orders
  for each row execute function public.azal_print_on_accept();

-- Lazy housekeeping for one branch: expired leases, stale or pointless jobs. Called by every print RPC.
create or replace function public.azal_print_settle(p_branch text)
returns void language plpgsql security definer set search_path = '' as $fn$
begin
  -- A claim whose lease ran out never sent anything: back to the queue.
  update public.print_jobs set state = 'queued', station_id = null, lease_until = null, updated_at = pg_catalog.now()
   where branch_slug = p_branch and state = 'claimed' and lease_until < pg_catalog.now();
  -- Bytes may have gone out: never print again by itself; the kitchen decides.
  update public.print_jobs set state = 'unconfirmed', reason = 'no_result', lease_until = null, updated_at = pg_catalog.now()
   where branch_slug = p_branch and state = 'sent' and lease_until < pg_catalog.now();
  -- Not printed yet and no longer useful: the order closed, or the ticket is older than 12 hours.
  update public.print_jobs j set state = 'skipped', updated_at = pg_catalog.now(),
         reason = case when o.fulfilment_status = 'cancelled' then 'order_cancelled'
                       when o.fulfilment_status = 'handed_over' then 'order_handed_over' else 'too_old' end
    from public.orders o
   where o.id = j.order_id and j.branch_slug = p_branch and j.state = 'queued'
     and (o.fulfilment_status in ('cancelled','handed_over') or j.created_at < pg_catalog.now() - interval '12 hours');
end;
$fn$;
revoke all on function public.azal_print_settle(text) from public, anon, authenticated;

-- The app registers (or finds again) its station by name. Returns the station id it keeps.
create or replace function public.azal_print_station_register(p_branch text, p_name text)
returns jsonb language plpgsql security definer set search_path = '' as $fn$
declare v_name text; v_id uuid;
begin
  if not public.azal_kitchen_can_access(p_branch) then raise exception 'not_allowed'; end if;
  v_name := pg_catalog.btrim(coalesce(p_name, ''));
  if v_name = '' or pg_catalog.char_length(v_name) > 60 then raise exception 'invalid_name'; end if;
  insert into public.print_stations (branch_slug, name, created_by) values (p_branch, v_name, auth.uid())
  on conflict (branch_slug, name) do update set last_seen_at = pg_catalog.now()
  returning id into v_id;
  return pg_catalog.jsonb_build_object('station_id', v_id, 'branch', p_branch, 'name', v_name);
end;
$fn$;
revoke all on function public.azal_print_station_register(text, text) from public, anon;
grant execute on function public.azal_print_station_register(text, text) to authenticated;

-- Every few seconds: the printer's status in, and back what the app needs to ring and to print.
create or replace function public.azal_print_heartbeat(p_station uuid, p_status text, p_printer text default null)
returns jsonb language plpgsql security definer set search_path = '' as $fn$
declare v_s public.print_stations;
begin
  select * into v_s from public.print_stations where id = p_station;
  if not found or not public.azal_kitchen_can_access(v_s.branch_slug) then raise exception 'not_allowed'; end if;
  if p_status is null or p_status not in ('ready','offline','paper_out','cover_open','error','unknown') then raise exception 'invalid_status'; end if;
  if p_printer is not null and pg_catalog.char_length(p_printer) > 80 then raise exception 'invalid_printer'; end if;
  update public.print_stations set printer_status = p_status, printer_label = coalesce(p_printer, printer_label),
         last_seen_at = pg_catalog.now() where id = p_station;
  perform public.azal_print_settle(v_s.branch_slug);
  return pg_catalog.jsonb_build_object(
    'new_orders', (select pg_catalog.count(*) from public.orders o where o.branch_slug = v_s.branch_slug
                     and o.payment_status = 'paid' and o.fulfilment_status = 'placed'),
    'jobs_waiting', (select pg_catalog.count(*) from public.print_jobs j where j.branch_slug = v_s.branch_slug and j.state = 'queued'),
    'server_time', pg_catalog.now());
end;
$fn$;
revoke all on function public.azal_print_heartbeat(uuid, text, text) from public, anon;
grant execute on function public.azal_print_heartbeat(uuid, text, text) to authenticated;

-- Take the oldest waiting ticket of the station's branch, with a 30-second lease. Null when there is none.
create or replace function public.azal_print_claim(p_station uuid)
returns jsonb language plpgsql security definer set search_path = '' as $fn$
declare v_s public.print_stations; v_j public.print_jobs;
begin
  select * into v_s from public.print_stations where id = p_station;
  if not found or not public.azal_kitchen_can_access(v_s.branch_slug) then raise exception 'not_allowed'; end if;
  update public.print_stations set last_seen_at = pg_catalog.now() where id = p_station;
  perform public.azal_print_settle(v_s.branch_slug);
  select * into v_j from public.print_jobs
   where branch_slug = v_s.branch_slug and state = 'queued'
   order by created_at, id limit 1 for update skip locked;
  if not found then return null; end if;
  update public.print_jobs set state = 'claimed', station_id = p_station, lease_until = pg_catalog.now() + interval '30 seconds',
         claimed_at = pg_catalog.now(), attempts = attempts + 1, updated_at = pg_catalog.now()
   where id = v_j.id;
  return pg_catalog.jsonb_build_object('job_id', v_j.id, 'kind', v_j.kind, 'reprint_no', v_j.reprint_no,
    'requested_at', v_j.created_at, 'ticket', public.azal_print_ticket(v_j.order_id));
end;
$fn$;
revoke all on function public.azal_print_claim(uuid) from public, anon;
grant execute on function public.azal_print_claim(uuid) to authenticated;

-- The station's report. 'sending' just before the bytes go out (from then on it is never retried by itself);
-- 'printed'; 'failed_before_send' with a reason (nothing came out: back in line, first); 'unconfirmed' (bytes went,
-- result unknown). Only the station holding the job may report on it.
create or replace function public.azal_print_report(p_job bigint, p_station uuid, p_outcome text, p_reason text default null)
returns jsonb language plpgsql security definer set search_path = '' as $fn$
declare v_j public.print_jobs; v_branch text; v_reason text;
begin
  select branch_slug into v_branch from public.print_stations where id = p_station;
  if v_branch is null or not public.azal_kitchen_can_access(v_branch) then raise exception 'not_allowed'; end if;
  select * into v_j from public.print_jobs where id = p_job for update;
  if not found or v_j.branch_slug <> v_branch then raise exception 'job_not_found'; end if;
  -- A late 'printed' from the same station still counts after its lease ran out (the ticket did come out).
  if v_j.station_id is distinct from p_station
     or not (v_j.state in ('claimed','sent') or (v_j.state = 'unconfirmed' and p_outcome = 'printed')) then
    raise exception 'not_holder';
  end if;
  v_reason := nullif(pg_catalog.left(pg_catalog.btrim(coalesce(p_reason, '')), 120), '');
  if p_outcome = 'sending' then
    if v_j.state <> 'claimed' then raise exception 'bad_transition'; end if;
    update public.print_jobs set state = 'sent', sent_at = pg_catalog.now(), lease_until = pg_catalog.now() + interval '60 seconds',
           updated_at = pg_catalog.now() where id = p_job;
  elsif p_outcome = 'printed' then
    update public.print_jobs set state = 'printed', printed_at = pg_catalog.now(), lease_until = null, reason = null,
           updated_at = pg_catalog.now() where id = p_job;
  elsif p_outcome = 'failed_before_send' then
    if v_j.state <> 'claimed' then raise exception 'bad_transition'; end if;
    update public.print_jobs set state = 'queued', station_id = null, lease_until = null, reason = coalesce(v_reason, 'not_sent'),
           updated_at = pg_catalog.now() where id = p_job;
  elsif p_outcome = 'unconfirmed' then
    if v_j.state <> 'sent' then raise exception 'bad_transition'; end if;
    update public.print_jobs set state = 'unconfirmed', lease_until = null, reason = coalesce(v_reason, 'no_result'),
           updated_at = pg_catalog.now() where id = p_job;
  else
    raise exception 'invalid_outcome';
  end if;
  return (select pg_catalog.jsonb_build_object('job_id', id, 'state', state) from public.print_jobs where id = p_job);
end;
$fn$;
revoke all on function public.azal_print_report(bigint, uuid, text, text) from public, anon;
grant execute on function public.azal_print_report(bigint, uuid, text, text) to authenticated;

-- "Did it come out? Yes": a person closes an unconfirmed ticket as printed.
create or replace function public.azal_print_confirm(p_job bigint)
returns jsonb language plpgsql security definer set search_path = '' as $fn$
declare v_j public.print_jobs;
begin
  select * into v_j from public.print_jobs where id = p_job for update;
  if not found or not public.azal_service_can_access(v_j.branch_slug) then raise exception 'job_not_found'; end if;
  if v_j.state <> 'unconfirmed' then raise exception 'bad_transition'; end if;
  update public.print_jobs set state = 'printed', printed_at = pg_catalog.now(), confirmed_by = auth.uid(), reason = 'confirmed_by_hand',
         updated_at = pg_catalog.now() where id = p_job;
  return pg_catalog.jsonb_build_object('job_id', p_job, 'state', 'printed');
end;
$fn$;
revoke all on function public.azal_print_confirm(bigint) from public, anon;
grant execute on function public.azal_print_confirm(bigint) to authenticated;

-- Reprint: one new stamped ticket. Refused while another ticket of this order is still on its way (a double tap
-- prints once). An unconfirmed ticket of the order is closed as 'reprinted'. Logged with who asked.
create or replace function public.azal_print_reprint(p_order uuid)
returns jsonb language plpgsql security definer set search_path = '' as $fn$
declare v_o public.orders; v_no integer;
begin
  select * into v_o from public.orders where id = p_order for update;
  if not found or not public.azal_service_can_access(v_o.branch_slug) then raise exception 'order_not_found'; end if;
  if v_o.payment_status not in ('paid','refunded') or v_o.fulfilment_status in ('placed','cancelled') then raise exception 'not_printable'; end if;
  perform public.azal_print_settle(v_o.branch_slug);
  if exists (select 1 from public.print_jobs where order_id = p_order and state in ('queued','claimed','sent')) then
    raise exception 'already_printing';
  end if;
  update public.print_jobs set state = 'reprinted', updated_at = pg_catalog.now() where order_id = p_order and state = 'unconfirmed';
  select coalesce(pg_catalog.max(reprint_no), 0) + 1 into v_no from public.print_jobs where order_id = p_order and kind = 'reprint';
  insert into public.print_jobs (order_id, branch_slug, kind, reprint_no, requested_by)
  values (p_order, v_o.branch_slug, 'reprint', v_no, auth.uid());
  return pg_catalog.jsonb_build_object('order_id', p_order, 'reprint_no', v_no, 'state', 'queued');
end;
$fn$;
revoke all on function public.azal_print_reprint(uuid) from public, anon;
grant execute on function public.azal_print_reprint(uuid) to authenticated;

-- What the kitchen page shows: the branch's stations and the last 24 hours of tickets (no ticket contents).
-- A station counts as connected when it reported within the last 45 seconds.
create or replace function public.azal_print_board(p_branch text)
returns jsonb language plpgsql security definer set search_path = '' as $fn$
begin
  if not public.azal_service_can_access(p_branch) then raise exception 'not_allowed'; end if;
  perform public.azal_print_settle(p_branch);
  return pg_catalog.jsonb_build_object(
    'stations', coalesce((select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
        'name', s.name, 'printer', s.printer_label,
        'status', case when s.last_seen_at < pg_catalog.now() - interval '45 seconds' then 'offline' else s.printer_status end,
        'last_seen_at', s.last_seen_at) order by s.last_seen_at desc)
      from public.print_stations s where s.branch_slug = p_branch), '[]'::jsonb),
    'jobs', coalesce((select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
        'job_id', j.id, 'order_id', j.order_id, 'kind', j.kind, 'reprint_no', j.reprint_no, 'state', j.state,
        'reason', j.reason, 'created_at', j.created_at, 'printed_at', j.printed_at,
        'position', case when j.state = 'queued' then (select pg_catalog.count(*) from public.print_jobs q
                     where q.branch_slug = p_branch and q.state = 'queued' and (q.created_at, q.id) <= (j.created_at, j.id)) end)
        order by j.created_at, j.id)
      from public.print_jobs j where j.branch_slug = p_branch and j.created_at > pg_catalog.now() - interval '24 hours'), '[]'::jsonb),
    'server_time', pg_catalog.now());
end;
$fn$;
revoke all on function public.azal_print_board(text) from public, anon;
grant execute on function public.azal_print_board(text) to authenticated;

commit;
