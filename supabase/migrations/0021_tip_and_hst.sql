-- 0021_tip_and_hst.sql — T-30 (owner, 2026-11-29 14:07, binding)
--
-- Two things the law and the owner ask for, both decided on the server:
--
--   1. The tip. The browser may only say WHICH tip was chosen; the amount is computed here, as a
--      percentage of the food actually charged (the subtotal less any points discount), added AFTER
--      the tax, and never taxed. Ontario charges no HST on a voluntary gratuity, so the taxable
--      amount is the food alone. A new CHECK pins that: tax_cents must equal the HST of the food,
--      which no tip can change. A tip is capped at the food charged, and a tip that changes mid-retry
--      changes the request hash, so a second tap can never replay an order at the first tip.
--
--   2. The HST registration number. A receipt for a taxable supply in Canada must carry the
--      supplier's GST/HST registration number. It lives on the branch, empty until the owner
--      supplies it, in the canonical 123456789RT0001 shape only — never a guessed or placeholder
--      number. azal_receipt() hands the whole receipt, number included, to the page that prints it.
--
-- Money is integer CAD cents throughout. Half-up to the cent, as 0004 does.
-- Idempotent: safe to apply twice. Requires 0019 (order_code, place_order v3) and 0006 (totals).

begin;

-- ---------- preflight ----------
do $azal_0021_preflight$
declare v_bad bigint;
begin
  if not exists (select 1 from pg_catalog.pg_proc p join pg_catalog.pg_namespace n on n.oid = p.pronamespace
                 where n.nspname = 'public' and p.proname = 'place_order') then
    raise exception '0021 needs 0004..0019 applied first: public.place_order() is missing';
  end if;
  if not exists (select 1 from pg_catalog.pg_attribute
                 where attrelid = 'public.orders'::regclass and attname = 'order_code' and not attisdropped) then
    raise exception '0021 must be applied after 0019: orders.order_code is missing';
  end if;
  if not exists (select 1 from pg_catalog.pg_attribute
                 where attrelid = 'public.orders'::regclass and attname = 'discount_cents' and not attisdropped) then
    raise exception '0021 must be applied after 0006: orders.discount_cents is missing';
  end if;
  -- Every existing order must already pay HST on the food alone, or the new CHECK below would fail with
  -- a constraint error that names nothing. Say which rows, and stop.
  select pg_catalog.count(*) into v_bad from public.orders o
   where o.tax_cents <> (((o.subtotal_cents - o.discount_cents)::bigint * o.tax_rate_bps + 5000) / 10000)::integer;
  if v_bad > 0 then
    raise exception '0021 stopped: % existing order(s) have a tax_cents that is not the HST of (subtotal - discount). Reconcile those orders before applying.', v_bad;
  end if;
end
$azal_0021_preflight$;

-- ---------- the tip on the order ----------
alter table public.orders add column if not exists tip_cents integer not null default 0;
alter table public.orders add column if not exists tip_bps integer not null default 0;

comment on column public.orders.tip_cents is
  'Voluntary gratuity in cents, computed on the server from the food charged. Never taxed; part of total_cents.';
comment on column public.orders.tip_bps is
  'The rate the guest chose, in basis points (1500 = 15%), or 0 for no tip or a custom amount.';

-- A receipt must print the dish in the language the guest read it in. The order snapshot carried only
-- English and French, so an Arabic receipt had nothing to print. Older rows keep an empty string and
-- the page falls back to the English snapshot for those.
alter table public.order_items add column if not exists item_name_ar_snapshot text not null default '';

-- 0006 owns the totals check; replace it so the tip is part of the total and nothing else changes.
do $azal_0021_total$ begin
  alter table public.orders drop constraint if exists order_total_consistent;
  alter table public.orders add constraint order_total_consistent check (
    discount_cents >= 0 and redeemed_points >= 0 and discount_cents <= subtotal_cents
    and (discount_cents = 0) = (redeemed_points = 0)
    and tip_cents >= 0 and tip_bps >= 0 and tip_bps <= 10000
    and tip_cents <= subtotal_cents - discount_cents
    and total_cents = subtotal_cents - discount_cents + tax_cents + tip_cents);
exception when duplicate_object then null; end $azal_0021_total$;

-- The legal invariant, pinned in the database and not only in the function: the HST is the HST of the
-- food charged. No tip, however it was computed or hand-written, can enter the taxable amount.
do $azal_0021_tax$ begin
  alter table public.orders add constraint order_tax_excludes_tip check (
    tax_cents = (((subtotal_cents - discount_cents)::bigint * tax_rate_bps + 5000) / 10000)::integer);
exception when duplicate_object then null; end $azal_0021_tax$;

-- ---------- which tips the owner offers ----------
-- Rates in basis points, server-side. The owner can change this row without touching code; the page
-- reads the same list through azal_tip_options(), so the two can never drift apart.
insert into public.app_settings (key, value) values ('tip_rates_bps', '0,1000,1500,1800,2000')
  on conflict (key) do nothing;

create or replace function public.azal_tip_rates()
returns integer[]
language sql stable security definer set search_path = ''
as $azal_tip_rates$
  select coalesce((
    select pg_catalog.array_agg(distinct q.r order by q.r) from (
      select pg_catalog.btrim(u.t)::integer as r
      from public.app_settings s
      cross join pg_catalog.unnest(pg_catalog.string_to_array(s.value, ',')) u(t)
      where s.key = 'tip_rates_bps' and pg_catalog.btrim(u.t) ~ '^[0-9]{1,5}$'
    ) q where q.r between 0 and 10000
  ), array[0, 1000, 1500, 1800, 2000])
$azal_tip_rates$;

create or replace function public.azal_tip_cents(p_food integer, p_bps integer)
returns integer
language sql immutable
set search_path = ''
as $azal_tip_cents$
  -- Half-up to the cent, bigint so a large order cannot overflow, and never negative.
  select case when coalesce(p_food, 0) <= 0 or coalesce(p_bps, 0) <= 0 then 0
              else ((p_food::bigint * p_bps + 5000) / 10000)::integer end
$azal_tip_cents$;

create or replace function public.azal_tip_options()
returns jsonb
language sql stable security definer set search_path = ''
as $azal_tip_options$
  -- What the page may offer. The amounts are still computed by place_order, never by the browser.
  select pg_catalog.jsonb_build_object('rates_bps', pg_catalog.to_jsonb(public.azal_tip_rates()))
$azal_tip_options$;

revoke all on function public.azal_tip_rates() from public;
revoke all on function public.azal_tip_cents(integer, integer) from public;
revoke all on function public.azal_tip_options() from public;
grant execute on function public.azal_tip_options() to anon, authenticated;

-- ---------- the establishment, as a receipt must state it ----------
-- Every one of these starts empty. An empty field prints nothing and the receipt says the number is
-- pending, so a receipt can never carry an invented address or a made-up registration number.
alter table public.branches add column if not exists name_ar text not null default '';
alter table public.branches add column if not exists hst_number text not null default '';
alter table public.branches add column if not exists address_line text not null default '';
alter table public.branches add column if not exists postal_code text not null default '';
alter table public.branches add column if not exists public_phone text not null default '';

comment on column public.branches.hst_number is
  'CRA GST/HST registration number in canonical form, 123456789RT0001, or empty until the owner supplies it.';

do $azal_0021_hst$ begin
  alter table public.branches add constraint branch_hst_number_shape check (
    hst_number = '' or hst_number ~ '^[0-9]{9}RT[0-9]{4}$');
exception when duplicate_object then null; end $azal_0021_hst$;
do $azal_0021_addr$ begin
  alter table public.branches add constraint branch_receipt_fields_length check (
    pg_catalog.char_length(name_ar) <= 120 and pg_catalog.char_length(address_line) <= 200
    and pg_catalog.char_length(postal_code) <= 12 and pg_catalog.char_length(public_phone) <= 24);
exception when duplicate_object then null; end $azal_0021_addr$;

-- An Admin sets the number; the audit log records who and when. Written as a function so the value is
-- canonicalised once (spaces and case) and refused if it is not a registration number at all.
create or replace function public.azal_set_branch_receipt_info(
  p_branch text, p_hst_number text default null, p_address_line text default null,
  p_postal_code text default null, p_public_phone text default null, p_name_ar text default null)
returns jsonb
language plpgsql security definer set search_path = ''
as $azal_set_receipt$
declare
  v_uid uuid := auth.uid();
  v_hst text;
  v_b public.branches;
begin
  if v_uid is null or not public.azal_is_admin() then raise exception 'not_admin' using errcode = '42501'; end if;
  select * into v_b from public.branches where slug = p_branch;
  if not found then raise exception 'unknown_branch'; end if;
  if p_hst_number is not null then
    v_hst := pg_catalog.upper(pg_catalog.regexp_replace(p_hst_number, '[\s-]', '', 'g'));
    if v_hst <> '' and v_hst !~ '^[0-9]{9}RT[0-9]{4}$' then raise exception 'invalid_hst_number'; end if;
  end if;
  update public.branches set
    hst_number = coalesce(v_hst, hst_number),
    address_line = coalesce(pg_catalog.btrim(p_address_line), address_line),
    postal_code = coalesce(pg_catalog.upper(pg_catalog.btrim(p_postal_code)), postal_code),
    public_phone = coalesce(pg_catalog.btrim(p_public_phone), public_phone),
    name_ar = coalesce(pg_catalog.btrim(p_name_ar), name_ar)
   where slug = p_branch
   returning * into v_b;
  insert into public.admin_audit_log (actor_user_id, action, target_type, target_id, branch_slug, metadata)
  values (v_uid, 'branch_receipt_info_set', 'branch', p_branch, p_branch,
    pg_catalog.jsonb_build_object('hst_number_set', p_hst_number is not null, 'hst_number', v_b.hst_number,
      'address_set', p_address_line is not null, 'postal_set', p_postal_code is not null,
      'phone_set', p_public_phone is not null, 'name_ar_set', p_name_ar is not null));
  return pg_catalog.jsonb_build_object('slug', v_b.slug, 'hst_number', v_b.hst_number,
    'address_line', v_b.address_line, 'postal_code', v_b.postal_code, 'public_phone', v_b.public_phone,
    'name_ar', v_b.name_ar);
end
$azal_set_receipt$;

revoke all on function public.azal_set_branch_receipt_info(text, text, text, text, text, text) from public, anon;
grant execute on function public.azal_set_branch_receipt_info(text, text, text, text, text, text) to authenticated;

-- ---------- the receipt ----------
-- One call gives the page everything a receipt must state, from the database only. A member reads their
-- own order; a guest reads theirs by naming the email the order was placed with (the order id alone is
-- not enough, and the email is never echoed back). Staff and Admins read any order of a branch they hold.
create or replace function public.azal_receipt(p_order uuid, p_guest_email text default null)
returns jsonb
language plpgsql stable security definer set search_path = ''
as $azal_receipt$
declare
  v_uid uuid := auth.uid();
  v_o public.orders;
  v_b public.branches;
  v_email text := pg_catalog.lower(nullif(pg_catalog.btrim(coalesce(p_guest_email, '')), ''));
  v_may boolean := false;
  v_lines jsonb;
begin
  if p_order is null then raise exception 'not_found'; end if;
  select * into v_o from public.orders where id = p_order;
  if not found then raise exception 'not_found'; end if;
  if v_uid is not null and v_o.user_id = v_uid then v_may := true; end if;
  if not v_may and v_email is not null and v_o.user_id is null and v_o.guest_email = v_email then v_may := true; end if;
  if not v_may and v_uid is not null and (public.azal_is_admin() or public.azal_manager_can_access(v_o.branch_slug)) then v_may := true; end if;
  if not v_may then raise exception 'not_found'; end if;   -- never says whether the order exists

  select * into v_b from public.branches where slug = v_o.branch_slug;
  select coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
      'name_en', i.item_name_en_snapshot, 'name_fr', i.item_name_fr_snapshot, 'name_ar', i.item_name_ar_snapshot,
      'quantity', i.quantity, 'unit_price_cents', i.unit_price_cents, 'line_total_cents', i.line_total_cents)
      order by i.item_name_en_snapshot), '[]'::jsonb)
    into v_lines from public.order_items i where i.order_id = v_o.id;

  return pg_catalog.jsonb_build_object(
    'order', pg_catalog.jsonb_build_object('id', v_o.id, 'order_code', v_o.order_code, 'placed_at', v_o.placed_at,
      'pickup_at', v_o.scheduled_for, 'slot', v_o.pickup_slot, 'status', v_o.fulfilment_status,
      'payment_status', v_o.payment_status, 'currency', v_o.currency, 'note', v_o.customer_note),
    'branch', pg_catalog.jsonb_build_object('slug', v_b.slug, 'name_en', v_b.name_en, 'name_fr', v_b.name_fr,
      'name_ar', v_b.name_ar, 'city', v_b.city, 'address_line', v_b.address_line, 'postal_code', v_b.postal_code,
      'public_phone', v_b.public_phone, 'hst_number', v_b.hst_number, 'hst_number_pending', v_b.hst_number = ''),
    'lines', v_lines,
    'money', pg_catalog.jsonb_build_object('subtotal_cents', v_o.subtotal_cents, 'discount_cents', v_o.discount_cents,
      'redeemed_points', v_o.redeemed_points, 'taxable_cents', v_o.subtotal_cents - v_o.discount_cents,
      'tax_rate_bps', v_o.tax_rate_bps, 'tax_cents', v_o.tax_cents, 'tax_label', 'HST',
      'tip_cents', v_o.tip_cents, 'tip_bps', v_o.tip_bps,
      'tip_base_cents', v_o.subtotal_cents - v_o.discount_cents, 'tip_taxed', false,
      'total_cents', v_o.total_cents));
end
$azal_receipt$;

revoke all on function public.azal_receipt(uuid, text) from public;
grant execute on function public.azal_receipt(uuid, text) to anon, authenticated;

-- ---------- place_order v4: the tip is the server's arithmetic ----------
-- The v3 signature is dropped first: two overloads that both accept the nine v3 argument names would make
-- every PostgREST call ambiguous, and the error would surface as a failed order rather than a bad deploy.
drop function if exists public.place_order(text, jsonb, timestamptz, text, text, text, text, integer, text);

create or replace function public.place_order(
  p_branch text, p_items jsonb, p_pickup_at timestamptz, p_note text, p_idempotency_key text,
  p_guest_name text default null, p_guest_email text default null, p_redeem_points integer default 0,
  p_guest_phone text default null, p_tip_bps integer default 0, p_tip_cents integer default null)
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
  v_food integer := 0;
  v_tip integer := 0;
  v_tip_bps integer := coalesce(p_tip_bps, 0);
  v_tip_custom integer := coalesce(p_tip_cents, 0);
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
  -- T-30 (owner, 2026-11-29): the tip is the SERVER's arithmetic. The client may choose a rate the owner has
  -- turned on, or name a custom amount in cents; never both, and never the tip itself. The amount is computed
  -- below from the food actually charged, after the points discount and before any tax is involved.
  if v_tip_bps < 0 or v_tip_custom < 0 then raise exception 'invalid_tip'; end if;
  if v_tip_bps <> 0 and v_tip_custom <> 0 then raise exception 'invalid_tip'; end if;
  if v_tip_bps <> 0 and pg_catalog.array_position(public.azal_tip_rates(), v_tip_bps) is null then raise exception 'invalid_tip'; end if;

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
    || case when nullif(pg_catalog.btrim(coalesce(p_guest_phone, '')), '') is not null then '|phone:' || v_phone else '' end
    || case when v_tip_bps <> 0 then '|tipbps:' || v_tip_bps else '' end
    || case when v_tip_custom <> 0 then '|tipcents:' || v_tip_custom else '' end, 'UTF8')), 'hex');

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
      'tax_cents', v_existing.tax_cents, 'tip_cents', v_existing.tip_cents, 'tip_bps', v_existing.tip_bps,
      'tip_base_cents', v_existing.subtotal_cents - v_existing.discount_cents, 'total_cents', v_existing.total_cents,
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
  -- bigint arithmetic: integer * tax_rate_bps overflows past a ~$7,150 subtotal, which 30 lines x 20 each can reach.
  v_food := v_subtotal - v_discount;
  v_tax := ((v_food::bigint * v_branch.tax_rate_bps + 5000) / 10000)::integer;   -- half-up to the cent
  -- T-30: the tip is a percentage of the FOOD (subtotal less the points discount), added after the tax and
  -- never part of the taxable amount. Ontario charges no HST on a voluntary gratuity.
  if v_tip_bps <> 0 then v_tip := public.azal_tip_cents(v_food, v_tip_bps); else v_tip := v_tip_custom; end if;
  if v_tip > v_food then raise exception 'tip_exceeds_order'; end if;

  insert into public.orders (branch_slug, user_id, guest_name, guest_email, idempotency_key, request_hash, scheduled_for, pickup_slot,
    subtotal_cents, discount_cents, redeemed_points, tax_rate_bps, tax_cents, tip_cents, tip_bps, total_cents, customer_note, contact_phone)
  values (p_branch, v_uid, v_gname, v_gemail, p_idempotency_key, v_hash, v_ready, v_slot,
    v_subtotal, v_discount, v_redeem, v_branch.tax_rate_bps, v_tax, v_tip, v_tip_bps, v_subtotal - v_discount + v_tax + v_tip, v_note, v_phone)
  returning id into v_order_id;

  insert into public.order_items (order_id, menu_item_id, item_name_en_snapshot, item_name_fr_snapshot, item_name_ar_snapshot, quantity, unit_price_cents, line_total_cents)
  select v_order_id, mi.id, mi.name_en, mi.name_fr, coalesce(mi.name_ar, ''), (l->>'q')::integer, bmi.price_cents, (l->>'q')::integer * bmi.price_cents
  from pg_catalog.jsonb_array_elements(v_lines) l
  join public.branch_menu_items bmi on bmi.branch_slug = p_branch and bmi.menu_item_id = (l->>'id')::uuid
  join public.menu_items mi on mi.id = bmi.menu_item_id;

  insert into public.order_events (order_id, actor_user_id, event_type, to_status, details)
  values (v_order_id, v_uid, 'placed', 'placed', pg_catalog.jsonb_build_object('pickup_at', v_ready, 'slot', v_slot, 'asap', p_pickup_at is null, 'guest', v_uid is null, 'redeemed_points', v_redeem));

  return pg_catalog.jsonb_build_object('order_id', v_order_id, 'pickup_at', v_ready, 'slot', v_slot, 'subtotal_cents', v_subtotal,
    'discount_cents', v_discount, 'redeemed_points', v_redeem,
    'tax_cents', v_tax, 'tip_cents', v_tip, 'tip_bps', v_tip_bps, 'tip_base_cents', v_food,
    'total_cents', v_subtotal - v_discount + v_tax + v_tip, 'status', 'placed', 'payment_status', 'unpaid', 'replayed', false,
    'order_code', (select o.order_code from public.orders o where o.id = v_order_id));
end;
$azal_place_order$;
revoke all on function public.place_order(text, jsonb, timestamptz, text, text, text, text, integer, text, integer, integer) from public;
grant execute on function public.place_order(text, jsonb, timestamptz, text, text, text, text, integer, text, integer, integer) to anon, authenticated;

commit;
