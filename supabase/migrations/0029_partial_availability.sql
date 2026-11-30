-- AZAL 0029: when part of an order is unavailable, the customer decides (Claude, 2026-11-30).
-- Apply after 0028 (needs 0009 outbox, 0015 audit, 0025 refund effects, 0027 ready_by). Idempotent.
-- Production needs the owner's word.
--
-- Owner, 2026-11-30 (LIVE-CHAT 13:35-13:37), concept approved 15:17 (docs/design-concepts/2026-11-30-partial-availability.png):
-- when some items of a paid order cannot be made, the kitchen does not reject the whole order. It marks the
-- missing items; the customer sees them and the refund on their order page and chooses: continue without them
-- (those items are refunded, the kitchen goes ahead) or cancel the whole order (full refund). With no answer in
-- 10 minutes the order is cancelled and fully refunded. An email alerts the customer and links to the page.
--
-- Data:
--   orders.removal_state       null | pending | accepted | refused | expired
--   orders.removal_deadline    when the customer's 10 minutes end
--   orders.removal_refund_cents  what the customer gets back if they continue (tax included)
--   orders.removal_prep_minutes  the ready time the kitchen chose; it starts when the customer continues
--   orders.removal_token_hash  sha256 of the secret in the email link (a guest has no account)
--   order_items.removed_at     set on the items taken out when the customer continues
--   order_items.missing_at     set on the items the kitchen marked as missing (the kitchen card names them while it waits)
-- When the customer continues, the order's subtotal, tax and total become what they receive, so points,
-- receipts and reports settle on it; the difference is refunded (test money at once; a real provider's
-- refund is recorded for management, as with any refund today). No row is deleted.

begin;

alter table public.orders
  add column if not exists removal_state text,
  add column if not exists removal_deadline timestamptz,
  add column if not exists removal_refund_cents integer,
  add column if not exists removal_prep_minutes integer,
  add column if not exists removal_token_hash text;
do $c$ begin
  alter table public.orders add constraint orders_removal_state_check
    check (removal_state is null or removal_state in ('pending', 'accepted', 'refused', 'expired'));
exception when duplicate_object then null; end $c$;
alter table public.order_items add column if not exists removed_at timestamptz;
alter table public.order_items add column if not exists missing_at timestamptz;

-- The outbox may now hold the customer alert too (still blocked until a sender exists).
alter table public.order_outbox drop constraint if exists order_outbox_event_type_check;
alter table public.order_outbox add constraint order_outbox_event_type_check
  check (event_type in ('NEW_ORDER', 'REMOVAL_PROPOSED'));

-- While the customer decides, the kitchen cannot move the order forward (it can still reject or cancel it).
create or replace function public.azal_hold_while_customer_decides()
returns trigger
language plpgsql
security definer
set search_path = ''
as $fn$
begin
  if old.removal_state = 'pending' and new.removal_state = 'pending'
     and new.fulfilment_status in ('accepted', 'preparing', 'ready', 'handed_over') then
    raise exception 'awaiting_customer' using errcode = 'P0001';
  end if;
  return new;
end;
$fn$;
revoke all on function public.azal_hold_while_customer_decides() from public, anon, authenticated;
drop trigger if exists orders_hold_while_customer_decides on public.orders;
create trigger orders_hold_while_customer_decides
  before update of fulfilment_status on public.orders
  for each row execute function public.azal_hold_while_customer_decides();

-- Cancel the whole order and refund it in full (customer refused, or no answer in time).
create or replace function public.azal_removal_cancel(p_order uuid, p_state text)
returns void
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  v_o public.orders;
  v_reason text;
begin
  select * into v_o from public.orders where id = p_order for update;
  if v_o.removal_state is distinct from 'pending' or v_o.fulfilment_status <> 'placed' then return; end if;
  v_reason := case when p_state = 'refused' then 'The customer chose to cancel: part of the order was unavailable.'
                   else 'No answer within 10 minutes: part of the order was unavailable.' end;
  update public.orders set removal_state = p_state, fulfilment_status = 'cancelled', cancel_reason = v_reason,
         updated_at = pg_catalog.now() where id = p_order;
  insert into public.order_events (order_id, actor_user_id, event_type, from_status, to_status, details)
  values (p_order, auth.uid(), 'removal_' || p_state, 'placed', 'cancelled', pg_catalog.jsonb_build_object('reason', v_reason));
  -- Test money is refunded at once; a real provider's refund stays for management (refund_requires_provider).
  begin
    perform public.azal_admin_refund_effects(p_order, v_reason);
  exception when others then
    insert into public.order_events (order_id, actor_user_id, event_type, from_status, to_status, details)
    values (p_order, auth.uid(), 'refund_due', 'cancelled', 'cancelled', pg_catalog.jsonb_build_object('amount_cents', v_o.total_cents, 'why', sqlerrm));
  end;
end;
$fn$;
revoke all on function public.azal_removal_cancel(uuid, text) from public, anon, authenticated;

-- Settle any proposal whose 10 minutes have passed. Called by every read and answer, and by the kitchen screen.
create or replace function public.azal_removal_settle(p_order uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $fn$
begin
  if exists (select 1 from public.orders where id = p_order and removal_state = 'pending' and removal_deadline <= pg_catalog.now()) then
    perform public.azal_removal_cancel(p_order, 'expired');
  end if;
end;
$fn$;
revoke all on function public.azal_removal_settle(uuid) from public, anon, authenticated;

create or replace function public.azal_kitchen_settle_removals(p_branch_slug text)
returns integer
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  r record;
  n integer := 0;
begin
  if not public.azal_service_can_access(p_branch_slug) then raise exception 'not_allowed'; end if;
  for r in select id from public.orders where branch_slug = p_branch_slug and removal_state = 'pending'
                                           and removal_deadline <= pg_catalog.now() loop
    perform public.azal_removal_cancel(r.id, 'expired'); n := n + 1;
  end loop;
  return n;
end;
$fn$;
revoke all on function public.azal_kitchen_settle_removals(text) from public, anon;
grant execute on function public.azal_kitchen_settle_removals(text) to authenticated;

-- The kitchen marks the items it cannot make. Returns the refund the customer would get.
create or replace function public.azal_kitchen_propose_removal(p_order uuid, p_item_ids uuid[], p_prep_minutes integer default 20)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  v_o public.orders;
  v_removed bigint;
  v_all integer;
  v_hit integer;
  v_sub integer;
  v_tax integer;
  v_tip integer;
  v_refund integer;
  v_token text;
  v_email text;
  v_items jsonb;
begin
  select * into v_o from public.orders where id = p_order for update;
  if not found then raise exception 'order_not_found'; end if;
  if not public.azal_service_can_access(v_o.branch_slug) then raise exception 'not_allowed'; end if;
  if v_o.fulfilment_status <> 'placed' then raise exception 'already_accepted'; end if;
  if v_o.payment_status <> 'paid' then raise exception 'unpaid_order'; end if;
  if v_o.removal_state is not null then raise exception 'already_proposed'; end if;
  if p_prep_minutes is null or p_prep_minutes < 1 or p_prep_minutes > 240 then raise exception 'invalid_minutes'; end if;

  select count(*) into v_all from public.order_items where order_id = p_order;
  select count(*), coalesce(sum(line_total_cents), 0) into v_hit, v_removed
    from public.order_items where order_id = p_order and id = any(coalesce(p_item_ids, '{}'));
  if v_hit = 0 or v_hit <> (select count(distinct u) from pg_catalog.unnest(p_item_ids) u) then
    raise exception 'invalid_items';
  end if;
  if v_hit = v_all then raise exception 'nothing_left'; end if;   -- every item missing: that is a rejection

  v_sub := v_o.subtotal_cents - v_removed::integer;
  if v_o.discount_cents > v_sub then raise exception 'discount_exceeds_remaining'; end if;
  v_tip := coalesce(nullif(pg_catalog.to_jsonb(v_o)->>'tip_cents', '')::integer, 0);
  if v_tip > v_sub - v_o.discount_cents then raise exception 'tip_exceeds_remaining'; end if;
  v_tax := (((v_sub - v_o.discount_cents)::bigint * v_o.tax_rate_bps + 5000) / 10000)::integer;   -- same rounding as place_order
  v_refund := v_o.total_cents - (v_sub - v_o.discount_cents + v_tax + v_tip);

  v_token := pg_catalog.replace(pg_catalog.gen_random_uuid()::text || pg_catalog.gen_random_uuid()::text, '-', '');
  update public.orders set removal_state = 'pending', removal_deadline = pg_catalog.now() + interval '10 minutes',
         removal_refund_cents = v_refund, removal_prep_minutes = p_prep_minutes,
         removal_token_hash = pg_catalog.encode(pg_catalog.sha256(pg_catalog.convert_to(v_token, 'UTF8')), 'hex'),
         updated_at = pg_catalog.now()
   where id = p_order;
  update public.order_items set missing_at = pg_catalog.now() where order_id = p_order and id = any(p_item_ids);
  -- The proposed items are marked and remembered on the event; they are taken out only if the customer continues.
  select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('id', id, 'name_en', item_name_en_snapshot, 'name_fr', item_name_fr_snapshot,
           'quantity', quantity, 'line_total_cents', line_total_cents) order by id)
    into v_items from public.order_items where order_id = p_order and id = any(p_item_ids);
  insert into public.order_events (order_id, actor_user_id, event_type, from_status, to_status, details)
  values (p_order, auth.uid(), 'removal_proposed', 'placed', 'placed',
          pg_catalog.jsonb_build_object('items', v_items, 'refund_cents', v_refund, 'prep_minutes', p_prep_minutes));

  v_email := coalesce(v_o.guest_email, (select u.email from auth.users u where u.id = v_o.user_id));
  insert into public.order_outbox (order_id, event_type, to_email, payload, status, last_error)
  values (p_order, 'REMOVAL_PROPOSED', v_email,
          pg_catalog.jsonb_build_object('event_type', 'REMOVAL_PROPOSED', 'order_id', p_order, 'order_code', v_o.order_code,
            'name', coalesce(v_o.guest_name, ''), 'items', v_items, 'refund_cents', v_refund,
            'deadline', pg_catalog.now() + interval '10 minutes', 'order_path', 'order.html?o=' || p_order || '&t=' || v_token),
          'blocked', case when v_email is null then 'recipient_not_configured' else 'sender_disabled' end)
  on conflict (order_id, event_type) do nothing;

  return pg_catalog.jsonb_build_object('order_id', p_order, 'refund_cents', v_refund,
                                       'deadline', pg_catalog.now() + interval '10 minutes');
end;
$fn$;
revoke all on function public.azal_kitchen_propose_removal(uuid, uuid[], integer) from public, anon;
grant execute on function public.azal_kitchen_propose_removal(uuid, uuid[], integer) to authenticated;

-- Who may see and answer: the member who owns the order, or whoever holds the secret from the email link
-- (or, for a guest in the tab they ordered from, the order's own guest email).
create or replace function public.azal_removal_may_answer(v_o public.orders, p_secret text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $fn$
  select (v_o.user_id is not null and v_o.user_id = auth.uid())
      or (p_secret is not null and pg_catalog.length(p_secret) >= 32 and v_o.removal_token_hash is not null
          and v_o.removal_token_hash = pg_catalog.encode(pg_catalog.sha256(pg_catalog.convert_to(p_secret, 'UTF8')), 'hex'))
      or (p_secret is not null and v_o.guest_email is not null and pg_catalog.lower(pg_catalog.btrim(p_secret)) = v_o.guest_email);
$fn$;
revoke all on function public.azal_removal_may_answer(public.orders, text) from public, anon, authenticated;

create or replace function public.azal_order_removal(p_order uuid, p_secret text default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  v_o public.orders;
  v_ev jsonb;
begin
  perform public.azal_removal_settle(p_order);
  select * into v_o from public.orders where id = p_order;
  if not found or not public.azal_removal_may_answer(v_o, p_secret) then raise exception 'order_not_found'; end if;
  select details into v_ev from public.order_events where order_id = p_order and event_type = 'removal_proposed' order by id desc limit 1;
  return pg_catalog.jsonb_build_object('order_id', v_o.id, 'order_code', v_o.order_code, 'state', v_o.removal_state,
    'deadline', v_o.removal_deadline, 'refund_cents', v_o.removal_refund_cents,
    'total_cents', v_o.total_cents, 'new_total_cents', v_o.total_cents - coalesce(case when v_o.removal_state = 'pending' then v_o.removal_refund_cents end, 0),
    'prep_minutes', v_o.removal_prep_minutes, 'fulfilment_status', v_o.fulfilment_status, 'ready_by', v_o.ready_by,
    'items', coalesce(v_ev->'items', '[]'::jsonb));
end;
$fn$;
revoke all on function public.azal_order_removal(uuid, text) from public;
grant execute on function public.azal_order_removal(uuid, text) to anon, authenticated;

create or replace function public.azal_order_removal_answer(p_order uuid, p_continue boolean, p_secret text default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  v_o public.orders;
  v_ids uuid[];
  v_removed integer;
  v_sub integer;
  v_tax integer;
  v_tip integer;
  v_provider text;
begin
  perform public.azal_removal_settle(p_order);
  select * into v_o from public.orders where id = p_order for update;
  if not found or not public.azal_removal_may_answer(v_o, p_secret) then raise exception 'order_not_found'; end if;
  if v_o.removal_state is distinct from 'pending' then raise exception 'already_answered'; end if;
  if v_o.fulfilment_status <> 'placed' then raise exception 'order_closed'; end if;
  if p_continue is null then raise exception 'choose'; end if;

  if not p_continue then
    perform public.azal_removal_cancel(p_order, 'refused');
    return public.azal_order_removal(p_order, p_secret);
  end if;

  select pg_catalog.array_agg((x->>'id')::uuid) into v_ids
    from public.order_events e, pg_catalog.jsonb_array_elements(e.details->'items') x
   where e.id = (select max(id) from public.order_events where order_id = p_order and event_type = 'removal_proposed');
  update public.order_items set removed_at = pg_catalog.now() where order_id = p_order and id = any(v_ids) and removed_at is null;
  select coalesce(sum(line_total_cents), 0) into v_removed from public.order_items where order_id = p_order and id = any(v_ids);
  v_sub := v_o.subtotal_cents - v_removed;
  v_tip := coalesce(nullif(pg_catalog.to_jsonb(v_o)->>'tip_cents', '')::integer, 0);
  v_tax := (((v_sub - v_o.discount_cents)::bigint * v_o.tax_rate_bps + 5000) / 10000)::integer;

  -- The order now is what the customer receives: points, receipt and reports settle on it.
  update public.orders set subtotal_cents = v_sub, tax_cents = v_tax, total_cents = v_sub - v_o.discount_cents + v_tax + v_tip,
         removal_state = 'accepted', fulfilment_status = 'accepted',
         ready_by = pg_catalog.now() + pg_catalog.make_interval(mins => coalesce(v_o.removal_prep_minutes, 20)),
         updated_at = pg_catalog.now()
   where id = p_order;
  insert into public.order_events (order_id, actor_user_id, event_type, from_status, to_status, details)
  values (p_order, auth.uid(), 'removal_accepted', 'placed', 'accepted',
          pg_catalog.jsonb_build_object('refund_cents', v_o.removal_refund_cents, 'items', v_ids));

  -- Refund the difference: test money at once; a real provider's refund is left for management.
  select pe.provider into v_provider from public.payment_events pe
   where pe.order_id = p_order and pe.event_type = 'payment_succeeded' order by pe.id desc limit 1;
  if coalesce(v_provider, 'azal-test') = 'azal-test' then
    insert into public.payment_events (order_id, provider, provider_event_id, event_type, amount_cents)
    values (p_order, 'azal-test', 'test_partial_refund_' || p_order, 'partial_refund_succeeded', v_o.removal_refund_cents)
    on conflict (provider, provider_event_id) do nothing;
  else
    insert into public.order_events (order_id, actor_user_id, event_type, from_status, to_status, details)
    values (p_order, auth.uid(), 'refund_due', 'accepted', 'accepted', pg_catalog.jsonb_build_object('amount_cents', v_o.removal_refund_cents, 'partial', true));
  end if;
  return public.azal_order_removal(p_order, p_secret);
end;
$fn$;
revoke all on function public.azal_order_removal_answer(uuid, boolean, text) from public;
grant execute on function public.azal_order_removal_answer(uuid, boolean, text) to anon, authenticated;

commit;
