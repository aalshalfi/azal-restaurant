-- 0023_options_and_stripe_test.sql — dish options and extras priced on the server, and Stripe Checkout
-- in TEST MODE for pickup orders (Claude, 2026-11-29).
--
-- 1. Options. The schema has carried option groups, options, per-branch option prices and
--    order_item_options since 0001, but place_order took item + quantity only, so a guest could not
--    choose a size or add toppings. place_order v5 (same signature as v4, so no PostgREST ambiguity)
--    accepts an optional "options" list on each cart line, checks every choice against the dish's own
--    groups (required, min, max, per-option quantity, active, offered at this branch), and prices the
--    line from the database only. The browser never states a price.
--
--    Money model: order_items.unit_price_cents is the price of ONE dish as configured (base price +
--    every option delta), so line_total = quantity x unit and the subtotal, tax, tip, reports and points
--    keep their meaning unchanged. order_item_options rows describe ONE unit of that dish:
--    quantity = how many of that option per dish (Extra Sahawiq x 2), line_delta = quantity x delta.
--
-- 2. Stripe Checkout, test mode only. payments_mode gains a third value, 'stripe_test'. In that mode
--    the fake-card pay_order_test is refused (it requires 'test'), and payment happens on Stripe's own
--    hosted page: no card number ever touches this site or this database. Two Edge Functions do the
--    talking (supabase/functions/stripe-checkout and stripe-webhook); the database side is here:
--      azal_payments_mode()            public: which flow the page should show
--      azal_stripe_begin()             the caller (member or guest) asks to pay one of their orders
--      azal_stripe_session_record()    service role only: the Checkout Session created for an order
--      azal_stripe_mark_paid()         service role only: a verified webhook says the session was paid
--    A payment is accepted only when the session is the one recorded for the order, the amount and
--    currency are exactly the order's, and the event is a test-mode event. Each Stripe event id is
--    recorded once (payment_events is unique on provider + event id), so a retried webhook is a no-op.
--    Live mode stays forbidden until the owner authorises it on his own account (owner-readiness C).
--
-- 3. Living with 0022's one-way production latch (PR #127, applied first). 0022 latches the database
--    for good when payments_mode becomes anything but off/test, or when any provider other than azal-test
--    writes a payment event. Stripe TEST mode is neither: its sessions are cs_test_ only, its events are
--    accepted only with livemode=false, and no real money moves. Left alone, switching staging to
--    'stripe_test' would latch staging permanently and turn its fake-card tests off for good. So 0023
--    teaches the latch that 'stripe_test' is test, and in return Stripe test mode obeys the latch:
--    azal_stripe_test_allowed() refuses on a latched database, on one tagged azal.environment=production,
--    and once a real provider has written a payment event, exactly like 0022's rule for tok_test_ok.
--    A future live Stripe provider (any other provider name, or payments_mode 'live') still latches.
--
-- Order (owner, 2026-11-29): 0022_test_payments_guard first, then this file. Staging first; production
-- only on the owner's explicit word, as a separate step.
--
-- Idempotent: safe to apply twice. Requires 0021 (place_order v4, tip, azal_receipt) and 0022's guard.

begin;

-- ---------- preflight ----------
do $azal_0023_preflight$
begin
  if to_regprocedure('public.place_order(text, jsonb, timestamptz, text, text, text, text, integer, text, integer, integer)') is null then
    raise exception '0023 needs 0021 applied first: place_order v4 (with the tip) is missing';
  end if;
  if to_regprocedure('public.azal_receipt(uuid, text)') is null then
    raise exception '0023 needs 0021 applied first: azal_receipt() is missing';
  end if;
  if to_regclass('public.menu_item_option_groups') is null or to_regclass('public.order_item_options') is null then
    raise exception '0023 needs the 0001 baseline option tables';
  end if;
  if to_regprocedure('public.azal_test_payments_allowed()') is null or to_regclass('public.azal_payments_lock') is null then
    raise exception '0023 needs 0022_test_payments_guard applied first (the production latch)';
  end if;
end
$azal_0023_preflight$;

-- ---------- 0022's latch: Stripe test mode is test, and obeys the latch ----------
-- Real money means any provider other than the two test ones.
create index if not exists payment_events_live_provider_idx on public.payment_events (id)
  where provider not in ('azal-test', 'stripe_test');

create or replace function public.azal_test_payments_allowed()
returns boolean
language sql
stable
security definer
set search_path = ''
as $azal_allowed$
  select coalesce((select value from public.app_settings where key = 'payments_mode'), 'off') = 'test'
     and not coalesce((select locked from public.azal_payments_lock where id), true)   -- a missing row counts as locked
     and coalesce(pg_catalog.current_setting('azal.environment', true), '') <> 'production'
     and not exists (select 1 from public.payment_events where provider not in ('azal-test', 'stripe_test'));
$azal_allowed$;

-- The same four conditions, for Stripe's hosted test page.
create or replace function public.azal_stripe_test_allowed()
returns boolean
language sql
stable
security definer
set search_path = ''
as $azal_stripe_allowed$
  select coalesce((select value from public.app_settings where key = 'payments_mode'), 'off') = 'stripe_test'
     and not coalesce((select locked from public.azal_payments_lock where id), true)
     and coalesce(pg_catalog.current_setting('azal.environment', true), '') <> 'production'
     and not exists (select 1 from public.payment_events where provider not in ('azal-test', 'stripe_test'));
$azal_stripe_allowed$;

create or replace function public.azal_latch_on_real_provider()
returns trigger
language plpgsql
security definer
set search_path = ''
as $azal_latch_provider$
begin
  if new.provider not in ('azal-test', 'stripe_test') then
    perform public.azal_latch_production('real_provider_event:' || new.provider);
  end if;
  return new;
end;
$azal_latch_provider$;

create or replace function public.azal_latch_on_live_mode()
returns trigger
language plpgsql
security definer
set search_path = ''
as $azal_latch_mode$
begin
  if new.key = 'payments_mode' and new.value not in ('off', 'test', 'stripe_test') then
    perform public.azal_latch_production('payments_mode:' || new.value);
  end if;
  return new;
end;
$azal_latch_mode$;

revoke all on function public.azal_test_payments_allowed() from public, anon, authenticated;
revoke all on function public.azal_stripe_test_allowed() from public, anon, authenticated;
revoke all on function public.azal_latch_on_real_provider() from public, anon, authenticated;
revoke all on function public.azal_latch_on_live_mode() from public, anon, authenticated;

-- ---------- option tables: a third language and a per-option quantity ----------
alter table public.menu_item_option_groups add column if not exists name_ar text not null default '';
alter table public.menu_item_options add column if not exists name_ar text not null default '';
-- How many of one option a single dish may carry (Extra Sahawiq: up to 10). Most options are 1.
alter table public.menu_item_options add column if not exists max_quantity integer not null default 1;
do $c$ begin
  alter table public.menu_item_options add constraint option_max_quantity_range check (max_quantity between 1 and 20);
exception when duplicate_object then null; end $c$;
create index if not exists menu_item_option_groups_item_idx on public.menu_item_option_groups (menu_item_id);
create index if not exists menu_item_options_group_idx on public.menu_item_options (group_id);

-- The order keeps what was chosen even if the option is later renamed or retired.
alter table public.order_item_options add column if not exists option_id uuid references public.menu_item_options(id) on delete set null;
alter table public.order_item_options add column if not exists option_name_ar_snapshot text not null default '';
alter table public.order_item_options add column if not exists group_name_en_snapshot text not null default '';
create index if not exists order_item_options_item_idx on public.order_item_options (order_item_id);
comment on table public.order_item_options is
  'Options chosen for ONE unit of the order line. order_items.unit_price_cents already includes them.';

-- ---------- the Checkout Session that belongs to an order ----------
create table if not exists public.payment_sessions (
  id bigint generated always as identity primary key,
  order_id uuid not null references public.orders(id) on delete restrict,
  provider text not null check (provider = 'stripe_test'),
  session_id text not null unique check (session_id ~ '^cs_test_[A-Za-z0-9_]{1,200}$'),
  amount_cents integer not null check (amount_cents > 0),
  currency char(3) not null default 'CAD' check (currency = 'CAD'),
  created_at timestamptz not null default now()
);
create index if not exists payment_sessions_order_idx on public.payment_sessions (order_id);
alter table public.payment_sessions enable row level security;
revoke all on table public.payment_sessions from anon, authenticated;

-- ---------- which payment flow the page shows ----------
create or replace function public.azal_payments_mode()
returns jsonb
language sql stable security definer set search_path = ''
as $azal_payments_mode$
  select pg_catalog.jsonb_build_object('mode',
    -- What the guest will actually get: a mode the latch refuses is shown as off.
    case when public.azal_test_payments_allowed() then 'test'
         when public.azal_stripe_test_allowed() then 'stripe_test'
         else 'off' end)
$azal_payments_mode$;
revoke all on function public.azal_payments_mode() from public;
grant execute on function public.azal_payments_mode() to anon, authenticated;

-- ---------- place_order v5: options and extras, priced here ----------
-- p_items: [{"menu_item_id":"<uuid>","quantity":1..20,"options":[{"option_id":"<uuid>","quantity":1..20}, ...]}]
-- "options" may be absent, null or empty. A line without options hashes exactly as it did in v4.
-- New stable error codes: invalid_options (shape), option_unavailable (not this dish's, retired, or not
-- offered at this branch), options_required (a required group or a group minimum is not met),
-- options_too_many (a group maximum or an option's own maximum is exceeded).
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
  v_priced jsonb := '[]'::jsonb;
  v_subtotal bigint := 0; v_tax integer; v_order_id uuid; v_item_id uuid;
  v_note text := nullif(pg_catalog.btrim(coalesce(p_note, '')), '');
  r record; g record; ln jsonb;
  v_unit bigint; v_opts jsonb; v_bad integer;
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
  if v_redeem <> 0 then
    if v_uid is null then raise exception 'redeem_members_only'; end if;
    v_discount := public.azal_redeem_cents(v_redeem);
    if v_discount is null then raise exception 'invalid_redeem'; end if;
  end if;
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
  -- Options shape: absent, JSON null, or an array of at most 20 {option_id, quantity?} objects.
  if exists (
    select 1 from pg_catalog.jsonb_array_elements(p_items) e
    where e ? 'options' and pg_catalog.jsonb_typeof(e->'options') <> 'null'
      and (pg_catalog.jsonb_typeof(e->'options') <> 'array' or pg_catalog.jsonb_array_length(e->'options') > 20
           or exists (select 1 from pg_catalog.jsonb_array_elements(e->'options') x
                      where pg_catalog.jsonb_typeof(x) <> 'object'
                         or pg_catalog.jsonb_typeof(x->'option_id') is distinct from 'string'
                         or (x->>'option_id') !~ '^[0-9a-fA-F-]{36}$'
                         or (x ? 'quantity' and (pg_catalog.jsonb_typeof(x->'quantity') is distinct from 'number'
                              or (x->>'quantity') !~ '^[0-9]+$' or (x->>'quantity')::integer not between 1 and 20))))
  ) then raise exception 'invalid_options'; end if;

  -- One canonical line per (dish, exact option set): the same dish with the same options merges; the
  -- same dish with different options stays two lines. Options inside a line are merged and sorted, so
  -- the order the browser listed them in never changes the hash. A line with no options has no "o" key,
  -- which keeps a v4 cart's hash unchanged.
  select pg_catalog.jsonb_agg(case when s.o is null then pg_catalog.jsonb_build_object('id', s.id, 'q', s.q)
                                   else pg_catalog.jsonb_build_object('id', s.id, 'q', s.q, 'o', s.o) end
                              order by s.id, coalesce(s.o::text, ''))
    into v_lines
    from (
      select t.id, t.o, pg_catalog.sum(t.q)::integer as q
      from (
        select (e->>'menu_item_id')::uuid as id, (e->>'quantity')::integer as q,
          (select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('id', z.oid, 'n', z.n) order by z.oid)
             from (select (x->>'option_id')::uuid as oid, pg_catalog.sum(coalesce((x->>'quantity')::integer, 1))::integer as n
                   from pg_catalog.jsonb_array_elements(case when pg_catalog.jsonb_typeof(e->'options') = 'array' then e->'options' else '[]'::jsonb end) x
                   group by 1) z) as o
        from pg_catalog.jsonb_array_elements(p_items) e
      ) t
      group by t.id, t.o
    ) s;
  if pg_catalog.jsonb_array_length(v_lines) > 30 then raise exception 'invalid_items'; end if;
  -- At most 20 of one dish per order, however its options split it (the v4 limit, kept).
  if exists (select 1 from pg_catalog.jsonb_array_elements(v_lines) l group by l->>'id' having pg_catalog.sum((l->>'q')::integer) > 20) then
    raise exception 'invalid_items';
  end if;

  if p_pickup_at is not null and pg_catalog.date_part('epoch', p_pickup_at)::bigint % (c_step * 60) <> 0 then
    raise exception 'invalid_pickup_time';
  end if;

  v_hash := pg_catalog.encode(pg_catalog.sha256(pg_catalog.convert_to(
    p_branch || '|' || v_lines::text || '|' || coalesce(p_pickup_at::text, 'asap') || '|' || coalesce(v_note, '') || '|' || coalesce(v_gname, '') || case when v_redeem <> 0 then '|redeem:' || v_redeem else '' end
    || case when nullif(pg_catalog.btrim(coalesce(p_guest_phone, '')), '') is not null then '|phone:' || v_phone else '' end
    || case when v_tip_bps <> 0 then '|tipbps:' || v_tip_bps else '' end
    || case when v_tip_custom <> 0 then '|tipcents:' || v_tip_custom else '' end, 'UTF8')), 'hex');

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

  if v_redeem <> 0 and public.azal_points_balance(v_uid) < v_redeem then raise exception 'points_insufficient'; end if;

  if v_uid is null and (select pg_catalog.count(*) from public.orders
      where user_id is null and guest_email = v_gemail and payment_status = 'unpaid' and placed_at > v_now - interval '15 minutes') >= 5 then
    raise exception 'rate_limited';
  end if;

  select * into v_branch from public.branches where slug = p_branch and active;
  if not found then raise exception 'branch_closed_or_unknown'; end if;

  if p_pickup_at is null then
    v_ready := pg_catalog.to_timestamp(pg_catalog.ceil(pg_catalog.date_part('epoch', v_now + c_prep) / 300) * 300);
  else
    if p_pickup_at < v_now + c_prep - interval '1 minute' then raise exception 'too_soon'; end if;
    v_ready := p_pickup_at;
  end if;
  v_local := v_ready at time zone v_branch.timezone;
  v_found := false;
  foreach v_day in array array[v_local::date - 1, v_local::date] loop
    select * into v_hours from public.branch_hours where branch_slug = p_branch and weekday = pg_catalog.date_part('dow', v_day)::smallint;
    continue when not found or v_hours.closed;
    v_open  := (v_day + v_hours.opens_local) at time zone v_branch.timezone;
    v_close := (v_day + v_hours.closes_local) at time zone v_branch.timezone;
    if v_close <= v_open then v_close := v_close + interval '1 day'; end if;
    v_first := v_open + c_prep;
    v_last := v_close - c_last_before_close;
    if p_pickup_at is null and v_day = v_local::date and v_ready < v_first then v_ready := v_first; end if;
    if v_ready >= v_first and v_ready <= v_last then v_found := true; exit; end if;
  end loop;
  if not v_found then raise exception 'closed'; end if;
  v_slot := pg_catalog.to_timestamp(pg_catalog.ceil(pg_catalog.date_part('epoch', v_ready) / (c_step * 60)) * (c_step * 60));
  if v_slot > v_last then v_slot := pg_catalog.to_timestamp(pg_catalog.floor(pg_catalog.date_part('epoch', v_last) / (c_step * 60)) * (c_step * 60)); end if;

  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext('slot|' || p_branch || '|' || v_slot::text));
  select pg_catalog.count(*) into v_count from public.orders
   where branch_slug = p_branch and pickup_slot = v_slot and fulfilment_status <> 'cancelled'
     and (payment_status = 'paid' or placed_at > v_now - interval '15 minutes');
  if v_count >= c_slot_cap then raise exception 'slot_full'; end if;

  -- Server prices only: the dish at this branch, plus each chosen option at this branch.
  for ln in select l from pg_catalog.jsonb_array_elements(v_lines) l loop
    select mi.id, mi.name_en, mi.name_fr, coalesce(mi.name_ar, '') as name_ar, bmi.price_cents, (bmi.available and mi.active) as ok
      into r
      from public.menu_items mi
      join public.branch_menu_items bmi on bmi.branch_slug = p_branch and bmi.menu_item_id = mi.id
     where mi.id = (ln->>'id')::uuid;
    if not found or r.ok is not true then raise exception 'item_unavailable'; end if;
    v_opts := coalesce(ln->'o', '[]'::jsonb);

    -- Every chosen option must belong to THIS dish, be active, be offered at this branch, and stay
    -- within its own per-dish maximum.
    select pg_catalog.count(*) into v_bad
      from pg_catalog.jsonb_array_elements(v_opts) c
      left join public.menu_item_options o on o.id = (c->>'id')::uuid and o.active
      left join public.menu_item_option_groups gr on gr.id = o.group_id and gr.menu_item_id = r.id
      left join public.branch_option_prices bp on bp.branch_slug = p_branch and bp.option_id = o.id
     where gr.id is null or bp.option_id is null;
    if v_bad > 0 then raise exception 'option_unavailable'; end if;
    if exists (select 1 from pg_catalog.jsonb_array_elements(v_opts) c join public.menu_item_options o on o.id = (c->>'id')::uuid
               where (c->>'n')::integer > o.max_quantity) then raise exception 'options_too_many'; end if;

    -- Each of the dish's groups: a required group needs a choice, and the count stays within min..max.
    for g in
      select gr.id, gr.required, gr.min_select, gr.max_select,
             coalesce((select pg_catalog.sum((c->>'n')::integer) from pg_catalog.jsonb_array_elements(v_opts) c
                        join public.menu_item_options o on o.id = (c->>'id')::uuid where o.group_id = gr.id), 0)::integer as chosen
        from public.menu_item_option_groups gr where gr.menu_item_id = r.id
    loop
      if g.chosen < greatest(g.min_select, case when g.required then 1 else 0 end) then raise exception 'options_required'; end if;
      if g.chosen > g.max_select then raise exception 'options_too_many'; end if;
    end loop;

    select r.price_cents + coalesce(pg_catalog.sum((c->>'n')::bigint * bp.price_delta_cents), 0)
      into v_unit
      from pg_catalog.jsonb_array_elements(v_opts) c
      join public.branch_option_prices bp on bp.branch_slug = p_branch and bp.option_id = (c->>'id')::uuid;
    if v_unit < 0 or v_unit > 2000000 then raise exception 'option_unavailable'; end if;
    v_subtotal := v_subtotal + (ln->>'q')::integer * v_unit;
    v_priced := v_priced || pg_catalog.jsonb_build_array(pg_catalog.jsonb_build_object(
      'id', r.id, 'q', (ln->>'q')::integer, 'unit', v_unit, 'en', r.name_en, 'fr', r.name_fr, 'ar', r.name_ar, 'o', v_opts));
  end loop;
  if v_subtotal > 2000000000 then raise exception 'invalid_items'; end if;
  if v_discount > v_subtotal then raise exception 'redeem_exceeds_order'; end if;
  v_food := v_subtotal::integer - v_discount;
  v_tax := ((v_food::bigint * v_branch.tax_rate_bps + 5000) / 10000)::integer;
  if v_tip_bps <> 0 then v_tip := public.azal_tip_cents(v_food, v_tip_bps); else v_tip := v_tip_custom; end if;
  if v_tip > v_food then raise exception 'tip_exceeds_order'; end if;

  insert into public.orders (branch_slug, user_id, guest_name, guest_email, idempotency_key, request_hash, scheduled_for, pickup_slot,
    subtotal_cents, discount_cents, redeemed_points, tax_rate_bps, tax_cents, tip_cents, tip_bps, total_cents, customer_note, contact_phone)
  values (p_branch, v_uid, v_gname, v_gemail, p_idempotency_key, v_hash, v_ready, v_slot,
    v_subtotal::integer, v_discount, v_redeem, v_branch.tax_rate_bps, v_tax, v_tip, v_tip_bps, v_subtotal::integer - v_discount + v_tax + v_tip, v_note, v_phone)
  returning id into v_order_id;

  for ln in select l from pg_catalog.jsonb_array_elements(v_priced) l loop
    insert into public.order_items (order_id, menu_item_id, item_name_en_snapshot, item_name_fr_snapshot, item_name_ar_snapshot, quantity, unit_price_cents, line_total_cents)
    values (v_order_id, (ln->>'id')::uuid, ln->>'en', ln->>'fr', ln->>'ar', (ln->>'q')::integer, (ln->>'unit')::integer, (ln->>'q')::integer * (ln->>'unit')::integer)
    returning id into v_item_id;
    insert into public.order_item_options (order_item_id, option_id, option_name_en_snapshot, option_name_fr_snapshot, option_name_ar_snapshot,
      group_name_en_snapshot, quantity, unit_delta_cents, line_delta_cents)
    select v_item_id, o.id, o.name_en, o.name_fr, coalesce(o.name_ar, ''), gr.name_en, (c->>'n')::integer, bp.price_delta_cents,
           (c->>'n')::integer * bp.price_delta_cents
      from pg_catalog.jsonb_array_elements(ln->'o') c
      join public.menu_item_options o on o.id = (c->>'id')::uuid
      join public.menu_item_option_groups gr on gr.id = o.group_id
      join public.branch_option_prices bp on bp.branch_slug = p_branch and bp.option_id = o.id
     order by gr.sort_order, o.sort_order;
  end loop;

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

-- ---------- the receipt states the options ----------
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
  if not v_may then raise exception 'not_found'; end if;

  select * into v_b from public.branches where slug = v_o.branch_slug;
  select coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
      'name_en', i.item_name_en_snapshot, 'name_fr', i.item_name_fr_snapshot, 'name_ar', i.item_name_ar_snapshot,
      'quantity', i.quantity, 'unit_price_cents', i.unit_price_cents, 'line_total_cents', i.line_total_cents,
      'options', coalesce((select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
          'name_en', x.option_name_en_snapshot, 'name_fr', x.option_name_fr_snapshot, 'name_ar', x.option_name_ar_snapshot,
          'quantity', x.quantity, 'unit_delta_cents', x.unit_delta_cents) order by x.id)
        from public.order_item_options x where x.order_item_id = i.id), '[]'::jsonb))
      order by i.item_name_en_snapshot, i.id), '[]'::jsonb)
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

-- ---------- Stripe (test mode): 1. the guest asks to pay ----------
-- Called by the stripe-checkout Edge Function WITH THE CALLER'S OWN TOKEN, so auth.uid() is the caller.
-- A member pays their own order; a guest names the email the order was placed with. Returns what the
-- Checkout Session must charge, taken from the order row and nothing else.
create or replace function public.azal_stripe_begin(p_order uuid, p_guest_email text default null)
returns jsonb
language plpgsql stable security definer set search_path = ''
as $azal_stripe_begin$
declare
  v_uid uuid := auth.uid();
  v_o public.orders;
  v_b public.branches;
begin
  if not public.azal_stripe_test_allowed() then
    raise exception 'payments_not_in_stripe_test_mode';
  end if;
  if p_order is null then raise exception 'order_not_found'; end if;
  if v_uid is not null then
    select * into v_o from public.orders where id = p_order and user_id = v_uid;
  else
    select * into v_o from public.orders where id = p_order and user_id is null
      and guest_email = pg_catalog.lower(pg_catalog.btrim(coalesce(p_guest_email, '')));
  end if;
  if not found then raise exception 'order_not_found'; end if;
  if v_o.payment_status = 'paid' then raise exception 'already_paid'; end if;
  if v_o.fulfilment_status = 'cancelled' or v_o.payment_status <> 'unpaid' then raise exception 'order_closed'; end if;
  if v_o.placed_at < pg_catalog.now() - interval '15 minutes' then raise exception 'payment_window_expired'; end if;
  if v_o.total_cents < 50 then raise exception 'amount_too_small'; end if;   -- Stripe's CAD minimum
  if v_o.redeemed_points > 0 and public.azal_points_balance(v_o.user_id) < v_o.redeemed_points then raise exception 'points_insufficient'; end if;
  select * into v_b from public.branches where slug = v_o.branch_slug;
  return pg_catalog.jsonb_build_object('order_id', v_o.id, 'order_code', v_o.order_code, 'total_cents', v_o.total_cents,
    'currency', pg_catalog.lower(v_o.currency), 'branch_name', v_b.name_en,
    'items', (select pg_catalog.count(*) from public.order_items i where i.order_id = v_o.id),
    'placed_at', v_o.placed_at);
end
$azal_stripe_begin$;
revoke all on function public.azal_stripe_begin(uuid, text) from public;
grant execute on function public.azal_stripe_begin(uuid, text) to anon, authenticated;

-- ---------- 2. the session created for it (service role only) ----------
create or replace function public.azal_stripe_session_record(p_order uuid, p_session text, p_amount integer)
returns jsonb
language plpgsql security definer set search_path = ''
as $azal_stripe_session_record$
declare v_o public.orders;
begin
  if not public.azal_stripe_test_allowed() then
    raise exception 'payments_not_in_stripe_test_mode';
  end if;
  select * into v_o from public.orders where id = p_order;
  if not found then raise exception 'order_not_found'; end if;
  if p_amount is distinct from v_o.total_cents then raise exception 'amount_mismatch'; end if;
  if p_session is null or p_session !~ '^cs_test_[A-Za-z0-9_]{1,200}$' then raise exception 'not_a_test_session'; end if;
  insert into public.payment_sessions (order_id, provider, session_id, amount_cents)
  values (p_order, 'stripe_test', p_session, p_amount)
  on conflict (session_id) do nothing;
  if not exists (select 1 from public.payment_sessions where session_id = p_session and order_id = p_order) then
    raise exception 'session_belongs_to_another_order';
  end if;
  return pg_catalog.jsonb_build_object('order_id', p_order, 'session_id', p_session);
end
$azal_stripe_session_record$;
revoke all on function public.azal_stripe_session_record(uuid, text, integer) from public, anon, authenticated;
grant execute on function public.azal_stripe_session_record(uuid, text, integer) to service_role;

-- ---------- 3. a verified webhook says it was paid (service role only) ----------
-- Outcomes (never an exception for a legitimate retry, so Stripe stops retrying):
--   paid            the order is now paid, points reward debited, kitchen can act
--   duplicate       this event id was already recorded: nothing changes
--   already_paid    a different event for an order already paid (a second session): needs a refund
--   needs_refund    money arrived for an order that was cancelled meanwhile: recorded, kitchen told
-- Exceptions are reserved for events that must never be accepted: unknown session, wrong amount or
-- currency, or payments not in stripe_test mode.
create or replace function public.azal_stripe_mark_paid(
  p_order uuid, p_session text, p_event_id text, p_amount integer, p_currency text, p_payment_intent text default null)
returns jsonb
language plpgsql security definer set search_path = ''
as $azal_stripe_mark_paid$
declare
  v_o public.orders;
  v_s public.payment_sessions;
  v_outcome text;
begin
  if not public.azal_stripe_test_allowed() then
    raise exception 'payments_not_in_stripe_test_mode';
  end if;
  if p_event_id is null or p_event_id !~ '^evt_[A-Za-z0-9_]{1,200}$' then raise exception 'invalid_event'; end if;
  select * into v_s from public.payment_sessions where session_id = p_session;
  if not found or v_s.order_id is distinct from p_order then raise exception 'unknown_session'; end if;
  select * into v_o from public.orders where id = p_order for update;
  if not found then raise exception 'order_not_found'; end if;
  if p_amount is distinct from v_o.total_cents or p_amount is distinct from v_s.amount_cents then raise exception 'amount_mismatch'; end if;
  if pg_catalog.lower(coalesce(p_currency, '')) <> pg_catalog.lower(v_o.currency) then raise exception 'currency_mismatch'; end if;

  if exists (select 1 from public.payment_events where provider = 'stripe_test' and provider_event_id = p_event_id) then
    return pg_catalog.jsonb_build_object('order_id', p_order, 'outcome', 'duplicate');
  end if;

  v_outcome := case when v_o.payment_status = 'paid' then 'already_paid'
                    when v_o.fulfilment_status = 'cancelled' or v_o.payment_status <> 'unpaid' then 'needs_refund'
                    else 'paid' end;
  insert into public.payment_events (order_id, provider, provider_event_id, event_type, amount_cents)
  values (p_order, 'stripe_test', p_event_id,
          case v_outcome when 'paid' then 'payment_succeeded' else 'payment_succeeded_needs_refund' end, p_amount);

  if v_outcome = 'paid' then
    update public.orders set payment_status = 'paid', updated_at = pg_catalog.now() where id = p_order;
    insert into public.order_events (order_id, event_type, from_status, to_status, details)
    values (p_order, 'paid', 'unpaid', 'paid', pg_catalog.jsonb_build_object('provider', 'stripe_test', 'session', p_session,
      'payment_intent', p_payment_intent, 'late', v_o.placed_at < pg_catalog.now() - interval '15 minutes'));
    if v_o.redeemed_points > 0 then
      insert into public.points_ledger (user_id, order_id, event_key, entry_type, delta_points, reason)
      values (v_o.user_id, v_o.id, 'redeem:' || v_o.id, 'redeem', -v_o.redeemed_points, 'Order ' || v_o.id || ' paid with points')
      on conflict (event_key) do nothing;
    end if;
  else
    insert into public.order_events (order_id, event_type, details)
    values (p_order, 'payment_needs_refund', pg_catalog.jsonb_build_object('provider', 'stripe_test', 'session', p_session,
      'payment_intent', p_payment_intent, 'amount_cents', p_amount, 'reason', v_outcome));
  end if;
  return pg_catalog.jsonb_build_object('order_id', p_order, 'outcome', v_outcome);
end
$azal_stripe_mark_paid$;
revoke all on function public.azal_stripe_mark_paid(uuid, text, text, integer, text, text) from public, anon, authenticated;
grant execute on function public.azal_stripe_mark_paid(uuid, text, text, integer, text, text) to service_role;

commit;
