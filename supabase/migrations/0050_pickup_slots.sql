-- AZAL 0050: one rule for pickup times, and the checkout's list comes from the server (Claude, 2026-12-08;
-- launch plan P1-2, diagnosis PR #192). Apply after 0040 (it re-creates 0040's place_order). Idempotent
-- (create or replace). Staging first; production only on the owner's word.
--
-- The defect: the checkout built its pickup list from a constant in script.js (11:00 to 21:00 every day), while
-- place_order checks public.branch_hours per weekday. On Saturday and Sunday (opening 12:00) the page offered
-- 11:30, 11:45, 12:00 and 12:15 and the server refused them as 'closed'; on Saturday it never offered 21:00 to 21:45.
--
-- The fix, in one place:
--   * azal_pickup_window(branch, day): the first and last pickup instants of a day's opening hours
--     (opening + 20 min preparation; closing - 15 min). place_order and pickup_plan both read it.
--   * place_order: 0040's function word for word, except the hours loop reads azal_pickup_window.
--     Same arguments, same checks, same error codes, same grants.
--   * pickup_plan(branch): what the checkout may offer now: ASAP (only while open), today's later times, or,
--     when today is over, tomorrow's. Every time listed passes place_order's own checks at the moment of the call
--     (15-minute grid, not too soon, inside a window). Read-only; anon and members may call it.
--     Times that fall after midnight in an overnight window are not listed (the page shows one day per list).

begin;

create or replace function public.azal_pickup_window(p_branch text, p_day date)
returns table(first_at timestamptz, last_at timestamptz, opens_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $azal_pickup_window$
  select (p_day + h.opens_local) at time zone b.timezone + interval '20 minutes',
         case when (p_day + h.closes_local) at time zone b.timezone <= (p_day + h.opens_local) at time zone b.timezone
              then (p_day + h.closes_local) at time zone b.timezone + interval '1 day'
              else (p_day + h.closes_local) at time zone b.timezone end - interval '15 minutes',
         (p_day + h.opens_local) at time zone b.timezone
    from public.branches b
    join public.branch_hours h on h.branch_slug = b.slug
   where b.slug = p_branch and b.active
     and h.weekday = pg_catalog.date_part('dow', p_day)::smallint
     and not h.closed;
$azal_pickup_window$;
revoke all on function public.azal_pickup_window(text, date) from public, anon, authenticated;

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
  v_uid uuid := auth.uid();
  v_gname text := nullif(pg_catalog.btrim(coalesce(p_guest_name, '')), '');
  v_gemail text := pg_catalog.lower(nullif(pg_catalog.btrim(coalesce(p_guest_email, '')), ''));
  v_branch public.branches;
  v_hash text;
  v_existing public.orders;
  v_now timestamptz := pg_catalog.now();
  v_local timestamp;
  v_first timestamptz; v_last timestamptz;
  v_ready timestamptz; v_slot timestamptz;
  v_day date; v_found boolean;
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
    -- 0050: the day's window comes from the one shared rule (also used by pickup_plan, so the list never drifts).
    select w.first_at, w.last_at into v_first, v_last from public.azal_pickup_window(p_branch, v_day) w;
    continue when v_first is null;
    if p_pickup_at is null and v_day = v_local::date and v_ready < v_first then v_ready := v_first; end if;
    if v_ready >= v_first and v_ready <= v_last then v_found := true; exit; end if;
  end loop;
  if not v_found then raise exception 'closed'; end if;
  v_slot := pg_catalog.to_timestamp(pg_catalog.ceil(pg_catalog.date_part('epoch', v_ready) / (c_step * 60)) * (c_step * 60));
  if v_slot > v_last then v_slot := pg_catalog.to_timestamp(pg_catalog.floor(pg_catalog.date_part('epoch', v_last) / (c_step * 60)) * (c_step * 60)); end if;

  -- 0040: no cap per pickup slot (owner, 2026-12-01 12:05 Toronto: «بدون عدد محدد»). The kitchen paces itself
  -- with Pause and the ready time it sets on Accept.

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

-- The plan at a given instant. Internal: tests call it with a fixed clock; the public door below uses now().
create or replace function public.azal_pickup_plan_at(p_branch text, p_now timestamptz)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $azal_pickup_plan_at$
declare
  -- The same three numbers place_order uses (prep 20 min, 15-minute grid, ASAP on a 5-minute grid).
  c_prep constant interval := interval '20 minutes';
  c_step constant integer := 15;
  v_branch public.branches;
  v_tz text;
  v_today date;
  v_asap timestamptz := pg_catalog.to_timestamp(pg_catalog.ceil(pg_catalog.date_part('epoch', p_now + c_prep) / 300) * 300);
  v_asap_ok boolean := false;
  v_day date; v_use date := null;
  v_slots integer[];
  v_opens timestamptz;
  v_mins integer;
  g timestamptz;
begin
  select * into v_branch from public.branches where slug = p_branch and active;
  if not found then raise exception 'branch_closed_or_unknown'; end if;
  v_tz := v_branch.timezone;
  v_today := (p_now at time zone v_tz)::date;

  -- ASAP is offered only while a window is open (open <= now) and the ready time fits before its last pickup.
  -- (place_order would also accept ASAP before opening by moving it to the first time; the page lists that time instead.)
  select true into v_asap_ok
    from (select * from public.azal_pickup_window(p_branch, v_today - 1)
          union all select * from public.azal_pickup_window(p_branch, v_today)) w
   where w.opens_at <= p_now and v_asap <= w.last_at
   limit 1;
  v_asap_ok := coalesce(v_asap_ok, false) and (v_asap at time zone v_tz)::date = v_today;

  foreach v_day in array array[v_today, v_today + 1] loop
    v_slots := '{}';
    -- Every 15-minute instant of that local day that place_order would accept right now.
    for g in
      select s from pg_catalog.generate_series((v_day::timestamp) at time zone v_tz,
                                               ((v_day + 1)::timestamp) at time zone v_tz - interval '1 second',
                                               interval '15 minutes') s
    loop
      continue when pg_catalog.date_part('epoch', g)::bigint % (c_step * 60) <> 0;   -- place_order: invalid_pickup_time
      continue when g < p_now + c_prep - interval '1 minute';                         -- place_order: too_soon
      continue when v_day = v_today and v_asap_ok and g <= v_asap;                    -- later than ASAP only
      continue when not exists (                                                       -- place_order: closed
        select 1 from (select * from public.azal_pickup_window(p_branch, (g at time zone v_tz)::date - 1)
                       union all select * from public.azal_pickup_window(p_branch, (g at time zone v_tz)::date)) w
         where g >= w.first_at and g <= w.last_at);
      v_mins := (pg_catalog.date_part('hour', g at time zone v_tz) * 60 + pg_catalog.date_part('minute', g at time zone v_tz))::integer;
      v_slots := v_slots || v_mins;
    end loop;
    if v_day = v_today and (v_asap_ok or pg_catalog.cardinality(v_slots) > 0) then v_use := v_day; exit; end if;
    if v_day = v_today + 1 and pg_catalog.cardinality(v_slots) > 0 then v_use := v_day; end if;
  end loop;

  if v_use is null then
    return pg_catalog.jsonb_build_object('status', 'closed', 'day', null, 'date', null, 'asap', null,
      'slots', '[]'::jsonb, 'opens', null, 'tz', v_tz);
  end if;

  select min(w.opens_at) into v_opens from public.azal_pickup_window(p_branch, v_use) w;
  return pg_catalog.jsonb_build_object(
    -- before_open only before today's first opening; after it (ASAP too late, later times still free) it is 'open'.
    'status', case when v_use = v_today + 1 then 'closed_today' when v_asap_ok or p_now >= v_opens then 'open' else 'before_open' end,
    'day', case when v_use = v_today then 'today' else 'tomorrow' end,
    'date', pg_catalog.to_char(v_use, 'YYYY-MM-DD'),
    'asap', case when v_use = v_today and v_asap_ok
                 then (pg_catalog.date_part('hour', v_asap at time zone v_tz) * 60 + pg_catalog.date_part('minute', v_asap at time zone v_tz))::integer end,
    'slots', pg_catalog.to_jsonb(v_slots),
    'opens', case when v_opens is not null
                  then (pg_catalog.date_part('hour', v_opens at time zone v_tz) * 60 + pg_catalog.date_part('minute', v_opens at time zone v_tz))::integer end,
    'tz', v_tz);
end;
$azal_pickup_plan_at$;
revoke all on function public.azal_pickup_plan_at(text, timestamptz) from public, anon, authenticated;

-- The public door: the plan right now. Read-only, no personal data; the same facts the menu page already shows.
create or replace function public.pickup_plan(p_branch text default 'ottawa')
returns jsonb
language sql
stable
security definer
set search_path = ''
as $pickup_plan$
  select public.azal_pickup_plan_at(p_branch, pg_catalog.now());
$pickup_plan$;
revoke all on function public.pickup_plan(text) from public;
grant execute on function public.pickup_plan(text) to anon, authenticated;

commit;
