-- AZAL 0019: a persisted, unique, six-digit numeric order code (T-24) (Claude). Apply after 0001-0017. Idempotent. Lead only.
--  * orders.order_code integer: UNIQUE, CHECK 100000..999999 (always six digits, no leading zero), never derived from the id.
--  * BEFORE INSERT trigger assigns a random unused code (up to 20 draws; any caller-supplied value is ignored).
--  * Guard trigger: the code never changes once given (not even by the service role).
--  * Backfill: existing orders get a code in (placed_at, id) order; only rows still NULL are touched.
--  * place_order (0010 definition) returns order_code in both return paths: the ONLY two added lines, marked below.
--  * azal_manager_branch_orders (0015 definition) returns order_code: the only change.
--  * Apply BEFORE deploying the front end that reads order_code.
begin;

do $azal_0019_preflight$
begin
  if to_regprocedure('public.place_order(text, jsonb, timestamptz, text, text, text, text, integer, text)') is null then
    raise exception '0019 requires 0010 (place_order with p_guest_phone)';
  end if;
end;
$azal_0019_preflight$;

alter table public.orders add column if not exists order_code integer;

create or replace function public.azal_draw_order_code()
returns integer language plpgsql set search_path = public as $azal_draw$
declare v_code integer; v_try integer := 0;
begin
  loop
    v_try := v_try + 1;
    v_code := 100000 + floor(random() * 900000)::integer;
    exit when not exists (select 1 from public.orders where order_code = v_code);
    if v_try >= 20 then raise exception 'order_code_space_exhausted'; end if;
  end loop;
  return v_code;
end
$azal_draw$;

create or replace function public.azal_assign_order_code()
returns trigger language plpgsql set search_path = public as $azal_assign$
begin
  new.order_code := public.azal_draw_order_code();
  return new;
end
$azal_assign$;

create or replace function public.azal_keep_order_code()
returns trigger language plpgsql set search_path = public as $azal_keep$
begin
  if new.order_code is distinct from old.order_code then
    raise exception 'order_code_immutable' using errcode = '42501';
  end if;
  return new;
end
$azal_keep$;
revoke all on function public.azal_draw_order_code(), public.azal_assign_order_code(), public.azal_keep_order_code()
  from public, anon, authenticated;

-- Backfill before the guard exists, one row at a time in placed order.
do $azal_0019_backfill$
declare r record;
begin
  for r in select id from public.orders where order_code is null order by placed_at, id loop
    update public.orders set order_code = public.azal_draw_order_code() where id = r.id;
  end loop;
end;
$azal_0019_backfill$;

alter table public.orders alter column order_code set not null;
do $c$ begin
  alter table public.orders add constraint orders_order_code_six_digits check (order_code between 100000 and 999999);
exception when duplicate_object then null; end $c$;
do $c$ begin
  alter table public.orders add constraint orders_order_code_unique unique (order_code);
exception when duplicate_object or duplicate_table then null; end $c$;

drop trigger if exists orders_assign_order_code on public.orders;
create trigger orders_assign_order_code before insert on public.orders
  for each row execute function public.azal_assign_order_code();
drop trigger if exists orders_keep_order_code on public.orders;
create trigger orders_keep_order_code before update of order_code on public.orders
  for each row execute function public.azal_keep_order_code();

create or replace function public.place_order(
  p_branch text, p_items jsonb, p_pickup_at timestamptz, p_note text, p_idempotency_key text,
  p_guest_name text default null, p_guest_email text default null, p_redeem_points integer default 0,
  p_guest_phone text default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $azal_place_order$
declare
  c_prep constant interval := interval '20 minutes';
  c_step constant integer := 15;
  c_slot_cap constant integer := 6;
  c_last_before_close constant interval := interval '15 minutes';
  v_uid uuid := auth.uid();
  v_gname text := nullif(pg_catalog.btrim(coalesce(p_guest_name, '')), '');
  v_gemail text := pg_catalog.lower(nullif(pg_catalog.btrim(coalesce(p_guest_email, '')), ''));
  v_branch public.branches;
  v_hash text;
  v_existing public.orders;
  v_now timestamptz := pg_catalog.now();
  v_local timestamp;
  v_hours public.branch_hours;
  v_open timestamptz; v_close timestamptz; v_first timestamptz; v_last timestamptz;
  v_ready timestamptz; v_slot timestamptz;
  v_day date; v_found boolean;
  v_count integer;
  v_lines jsonb;
  v_subtotal integer := 0; v_tax integer; v_order_id uuid;
  v_note text := nullif(pg_catalog.btrim(coalesce(p_note, '')), '');
  r record;
  v_redeem integer := coalesce(p_redeem_points, 0);
  v_phone text;
  v_discount integer := 0;
begin
  -- Who is ordering.
  if v_uid is not null then
    if v_gname is not null or v_gemail is not null then raise exception 'invalid_guest'; end if;
    if not exists (select 1 from public.profiles where id = v_uid) then raise exception 'no_profile'; end if;
  else
    if v_gname is null or v_gemail is null or pg_catalog.char_length(v_gname) > 80 or pg_catalog.char_length(v_gemail) > 254
       or v_gemail !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then raise exception 'invalid_guest'; end if;
  end if;
  -- T-02 / F-OWN-16 (owner: the kitchen must be able to call): a guest gives a valid mobile; a member may give one for
  -- this order, otherwise the profile mobile (0008) is used. Same rule as profiles: azal_phone(), refused, never cleaned.
  if nullif(pg_catalog.btrim(coalesce(p_guest_phone, '')), '') is not null then
    v_phone := public.azal_phone(p_guest_phone);
    if v_phone is null then raise exception 'invalid_phone'; end if;
  elsif v_uid is null then
    raise exception 'phone_required';
  else
    select p.phone into v_phone from public.profiles p where p.id = v_uid;
  end if;
  if p_idempotency_key is null or pg_catalog.char_length(p_idempotency_key) not between 16 and 128 then raise exception 'invalid_items'; end if;
  if v_note is not null and pg_catalog.char_length(v_note) > 500 then raise exception 'note_too_long'; end if;
  -- Points: members only, and only an exact reward tier from app_settings.redeem_tiers (server price, never the client's).
  if v_redeem <> 0 then
    if v_uid is null then raise exception 'redeem_members_only'; end if;
    v_discount := public.azal_redeem_cents(v_redeem);
    if v_discount is null then raise exception 'invalid_redeem'; end if;
  end if;

  -- Strict cart validation before any aggregation (SQL NULL, JSON null, missing/null fields, wrong types).
  if p_items is null or pg_catalog.jsonb_typeof(p_items) <> 'array' or pg_catalog.jsonb_array_length(p_items) not between 1 and 30 then
    raise exception 'invalid_items';
  end if;
  if exists (
    select 1 from pg_catalog.jsonb_array_elements(p_items) e
    where pg_catalog.jsonb_typeof(e) <> 'object'
       or pg_catalog.jsonb_typeof(e->'menu_item_id') is distinct from 'string'
       or (e->>'menu_item_id') !~ '^[0-9a-fA-F-]{36}$'
       or pg_catalog.jsonb_typeof(e->'quantity') is distinct from 'number'
       or (e->>'quantity') !~ '^[0-9]+$'
       or (e->>'quantity')::integer not between 1 and 20
  ) then raise exception 'invalid_items'; end if;
  select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('id', id, 'q', q) order by id) into v_lines from (
    select (e->>'menu_item_id')::uuid as id, pg_catalog.sum((e->>'quantity')::integer)::integer as q
    from pg_catalog.jsonb_array_elements(p_items) e group by 1) s;
  if exists (select 1 from pg_catalog.jsonb_array_elements(v_lines) l where (l->>'q')::integer > 20) then raise exception 'invalid_items'; end if;

  if p_pickup_at is not null and pg_catalog.date_part('epoch', p_pickup_at)::bigint % (c_step * 60) <> 0 then
    raise exception 'invalid_pickup_time';
  end if;

  v_hash := pg_catalog.encode(pg_catalog.sha256(pg_catalog.convert_to(
    p_branch || '|' || v_lines::text || '|' || coalesce(p_pickup_at::text, 'asap') || '|' || coalesce(v_note, '') || '|' || coalesce(v_gname, '') || case when v_redeem <> 0 then '|redeem:' || v_redeem else '' end
    || case when nullif(pg_catalog.btrim(coalesce(p_guest_phone, '')), '') is not null then '|phone:' || v_phone else '' end, 'UTF8')), 'hex');

  -- Idempotency, serialised per (owner, key): concurrent retries wait here and then replay.
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext('order-key|' || coalesce(v_uid::text, v_gemail) || '|' || p_idempotency_key));
  if v_uid is not null then
    select * into v_existing from public.orders where user_id = v_uid and idempotency_key = p_idempotency_key;
  else
    select * into v_existing from public.orders where user_id is null and guest_email = v_gemail and idempotency_key = p_idempotency_key;
  end if;
  if found then
    if v_existing.request_hash <> v_hash then raise exception 'idempotency_conflict'; end if;
    return pg_catalog.jsonb_build_object('order_id', v_existing.id, 'pickup_at', v_existing.scheduled_for, 'slot', v_existing.pickup_slot,
      'subtotal_cents', v_existing.subtotal_cents, 'discount_cents', v_existing.discount_cents, 'redeemed_points', v_existing.redeemed_points,
      'tax_cents', v_existing.tax_cents, 'total_cents', v_existing.total_cents,
      'status', v_existing.fulfilment_status, 'payment_status', v_existing.payment_status, 'replayed', true,
      'order_code', v_existing.order_code);
  end if;

  -- Balance check only for a NEW order (a replay of a paid order must not fail because its own points were spent).
  if v_redeem <> 0 and public.azal_points_balance(v_uid) < v_redeem then raise exception 'points_insufficient'; end if;

  -- Light abuse guard for guests: at most 5 unpaid orders per email in 15 minutes.
  if v_uid is null and (select pg_catalog.count(*) from public.orders
      where user_id is null and guest_email = v_gemail and payment_status = 'unpaid' and placed_at > v_now - interval '15 minutes') >= 5 then
    raise exception 'rate_limited';
  end if;

  select * into v_branch from public.branches where slug = p_branch and active;
  if not found then raise exception 'branch_closed_or_unknown'; end if;

  -- Pickup time in the branch's local time.
  if p_pickup_at is null then
    v_ready := pg_catalog.to_timestamp(pg_catalog.ceil(pg_catalog.date_part('epoch', v_now + c_prep) / 300) * 300);
  else
    if p_pickup_at < v_now + c_prep - interval '1 minute' then raise exception 'too_soon'; end if;
    v_ready := p_pickup_at;
  end if;
  -- Opening window: a time after midnight may belong to the PREVIOUS day's overnight window (e.g. 18:00-02:00),
  -- so check yesterday's window first, then today's.
  v_local := v_ready at time zone v_branch.timezone;
  v_found := false;
  foreach v_day in array array[v_local::date - 1, v_local::date] loop
    select * into v_hours from public.branch_hours where branch_slug = p_branch and weekday = pg_catalog.date_part('dow', v_day)::smallint;
    continue when not found or v_hours.closed;
    v_open  := (v_day + v_hours.opens_local) at time zone v_branch.timezone;
    v_close := (v_day + v_hours.closes_local) at time zone v_branch.timezone;
    if v_close <= v_open then v_close := v_close + interval '1 day'; end if;   -- overnight window
    v_first := v_open + c_prep;
    v_last := v_close - c_last_before_close;
    if p_pickup_at is null and v_day = v_local::date and v_ready < v_first then v_ready := v_first; end if;
    if v_ready >= v_first and v_ready <= v_last then v_found := true; exit; end if;
  end loop;
  if not v_found then raise exception 'closed'; end if;
  -- Canonical slot: explicit times are already on the grid; ASAP rounds its ready time up to the grid.
  v_slot := pg_catalog.to_timestamp(pg_catalog.ceil(pg_catalog.date_part('epoch', v_ready) / (c_step * 60)) * (c_step * 60));
  if v_slot > v_last then v_slot := pg_catalog.to_timestamp(pg_catalog.floor(pg_catalog.date_part('epoch', v_last) / (c_step * 60)) * (c_step * 60)); end if;

  -- Capacity per branch+slot; unpaid orders hold a place for 15 minutes only.
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext('slot|' || p_branch || '|' || v_slot::text));
  select pg_catalog.count(*) into v_count from public.orders
   where branch_slug = p_branch and pickup_slot = v_slot and fulfilment_status <> 'cancelled'
     and (payment_status = 'paid' or placed_at > v_now - interval '15 minutes');
  if v_count >= c_slot_cap then raise exception 'slot_full'; end if;

  -- Server prices only.
  for r in
    select (l->>'id')::uuid as id, (l->>'q')::integer as q, bmi.price_cents, (bmi.available and mi.active) as ok
    from pg_catalog.jsonb_array_elements(v_lines) l
    left join public.branch_menu_items bmi on bmi.branch_slug = p_branch and bmi.menu_item_id = (l->>'id')::uuid
    left join public.menu_items mi on mi.id = bmi.menu_item_id
  loop
    if r.ok is not true then raise exception 'item_unavailable'; end if;
    v_subtotal := v_subtotal + r.q * r.price_cents;
  end loop;
  if v_discount > v_subtotal then raise exception 'redeem_exceeds_order'; end if;
  -- HST on the price actually charged: a store-funded points reward reduces the taxable amount (NOT verified by an accountant).
  v_tax := ((v_subtotal - v_discount) * v_branch.tax_rate_bps + 5000) / 10000;   -- half-up to the cent

  insert into public.orders (branch_slug, user_id, guest_name, guest_email, idempotency_key, request_hash, scheduled_for, pickup_slot,
    subtotal_cents, discount_cents, redeemed_points, tax_rate_bps, tax_cents, total_cents, customer_note, contact_phone)
  values (p_branch, v_uid, v_gname, v_gemail, p_idempotency_key, v_hash, v_ready, v_slot,
    v_subtotal, v_discount, v_redeem, v_branch.tax_rate_bps, v_tax, v_subtotal - v_discount + v_tax, v_note, v_phone)
  returning id into v_order_id;

  insert into public.order_items (order_id, menu_item_id, item_name_en_snapshot, item_name_fr_snapshot, quantity, unit_price_cents, line_total_cents)
  select v_order_id, mi.id, mi.name_en, mi.name_fr, (l->>'q')::integer, bmi.price_cents, (l->>'q')::integer * bmi.price_cents
  from pg_catalog.jsonb_array_elements(v_lines) l
  join public.branch_menu_items bmi on bmi.branch_slug = p_branch and bmi.menu_item_id = (l->>'id')::uuid
  join public.menu_items mi on mi.id = bmi.menu_item_id;

  insert into public.order_events (order_id, actor_user_id, event_type, to_status, details)
  values (v_order_id, v_uid, 'placed', 'placed', pg_catalog.jsonb_build_object('pickup_at', v_ready, 'slot', v_slot, 'asap', p_pickup_at is null, 'guest', v_uid is null, 'redeemed_points', v_redeem));

  return pg_catalog.jsonb_build_object('order_id', v_order_id, 'pickup_at', v_ready, 'slot', v_slot, 'subtotal_cents', v_subtotal,
    'discount_cents', v_discount, 'redeemed_points', v_redeem,
    'tax_cents', v_tax, 'total_cents', v_subtotal - v_discount + v_tax, 'status', 'placed', 'payment_status', 'unpaid', 'replayed', false,
    'order_code', (select o.order_code from public.orders o where o.id = v_order_id));
end;
$azal_place_order$;

revoke all on function public.place_order(text, jsonb, timestamptz, text, text, text, text, integer, text) from public;
grant execute on function public.place_order(text, jsonb, timestamptz, text, text, text, text, integer, text) to anon, authenticated;

-- Branch managers' list (0015 definition) gains order_code: the only change.
create or replace function public.azal_manager_branch_orders(p_branch_slug text,p_limit integer default 50,p_offset integer default 0)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $fn$
declare v_rows jsonb;
begin
  if auth.uid() is null or not public.azal_manager_can_access(p_branch_slug) then raise exception 'not_manager_for_branch' using errcode='42501'; end if;
  with page as (
    select o.id,o.order_code,o.branch_slug,o.fulfilment_status,o.placed_at,o.scheduled_for,
      (select coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
        'quantity',oi.quantity,'name_en',oi.item_name_en_snapshot,'name_fr',oi.item_name_fr_snapshot
      ) order by oi.id),'[]'::jsonb) from public.order_items oi where oi.order_id=o.id) as items
    from public.orders o
    where o.branch_slug=p_branch_slug
    order by o.placed_at desc,o.id desc
    limit greatest(1,least(coalesce(p_limit,50),100))
    offset greatest(0,least(coalesce(p_offset,0),100000))
  )
  select coalesce(pg_catalog.jsonb_agg(pg_catalog.to_jsonb(page)),'[]'::jsonb) into v_rows from page;
  return v_rows;
end;
$fn$;
revoke all on function public.azal_manager_branch_orders(text,integer,integer) from public, anon, authenticated;
grant execute on function public.azal_manager_branch_orders(text,integer,integer) to authenticated;

commit;
