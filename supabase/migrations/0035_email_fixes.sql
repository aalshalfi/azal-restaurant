-- AZAL 0035: two email fixes from Muse's staging trial of #13 (Claude, 2026-12-01). Apply after 0033. Idempotent.
-- Staging freely; production with 0033, on the owner's word.
--
-- 1. The restaurant's NEW_ORDER alert could never be sent: 0009 writes its own payload (no six-digit order code,
--    no customer, no ASAP flag), so every row failed with render_order_code_required. Every NEW_ORDER row now
--    carries the same payload as the customer emails (azal_email_order_payload). Rows that already failed for
--    that reason in the last 6 hours are rebuilt and queued again; older ones stay failed (an alert hours late
--    helps nobody).
-- 2. The "kitchen accepted" email said "ready by soon": the kitchen sets its promised time a moment AFTER Accept
--    (azal_kitchen_set_ready_by, its own call). The accepted email now waits 45 seconds for that time, and is
--    rebuilt whenever the time is set or changed before it goes out. With no promised time it falls back to the
--    checkout estimate; a scheduled order always shows its own slot (and the day, when it is not today).

begin;

do $pre$
begin
  if to_regprocedure('public.azal_email_claim(integer)') is null then raise exception '0035 needs 0033 first'; end if;
end $pre$;

create or replace function public.azal_email_order_payload(p_order uuid, p_event text)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $fn$
  select pg_catalog.jsonb_build_object(
    'event_type', p_event,
    'order_id', o.id,
    'order_code', o.order_code,
    'branch_name', b.name_en,
    'customer_name', coalesce(o.guest_name, ''),
    'customer_phone', coalesce(pg_catalog.to_jsonb(o)->>'contact_phone', ''),
    'customer_note', coalesce(o.customer_note, ''),
    'asap', coalesce((pg_catalog.to_jsonb(o)->>'asap')::boolean, o.scheduled_for is null),
    'placed_at', o.placed_at,
    'pickup_at', coalesce(o.scheduled_for, o.pickup_slot),
    -- The time the customer can come. A scheduled order: its own slot (never a time computed from the moment the
    -- kitchen tapped Accept). Otherwise the kitchen's promised time, or the estimate given at checkout.
    'ready_by', case when coalesce((pg_catalog.to_jsonb(o)->>'asap')::boolean, o.scheduled_for is null) = false and o.scheduled_for is not null
                     then pg_catalog.to_jsonb(o.scheduled_for)
                     else coalesce(nullif(pg_catalog.to_jsonb(o)->'ready_by', 'null'::jsonb),
                                   pg_catalog.to_jsonb(coalesce(o.scheduled_for, o.pickup_slot))) end,
    'scheduled', (coalesce((pg_catalog.to_jsonb(o)->>'asap')::boolean, o.scheduled_for is null) = false and o.scheduled_for is not null),
    'items', coalesce((
      select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
        'name', oi.item_name_en_snapshot,
        'quantity', oi.quantity,
        'options', coalesce((select pg_catalog.jsonb_agg(oo.option_name_en_snapshot
                              || case when oo.quantity > 1 then ' ×' || oo.quantity else '' end order by oo.id)
                             from public.order_item_options oo where oo.order_item_id = oi.id), '[]'::jsonb),
        'line_total_cents', oi.line_total_cents) order by oi.id)
      from public.order_items oi
      where oi.order_id = o.id and (pg_catalog.to_jsonb(oi)->>'removed_at') is null), '[]'::jsonb),
    'subtotal_cents', o.subtotal_cents,
    'discount_cents', coalesce(nullif(pg_catalog.to_jsonb(o)->>'discount_cents', '')::integer, 0),
    'tax_cents', o.tax_cents,
    'tip_cents', coalesce(nullif(pg_catalog.to_jsonb(o)->>'tip_cents', '')::integer, 0),
    'total_cents', o.total_cents,
    'reason', coalesce(o.cancel_reason, o.rejection_reason, ''),
    'refund_cents', coalesce((select sum(pe.amount_cents)::integer from public.payment_events pe
                               where pe.order_id = o.id and pe.event_type = 'refund_succeeded'), 0),
    'track_path', case when o.track_token is null then 'order.html'
                       else 'order.html?o=' || o.id || '&t=' || o.track_token end)
  from public.orders o join public.branches b on b.slug = o.branch_slug
  where o.id = p_order;
$fn$;
revoke all on function public.azal_email_order_payload(uuid, text) from public, anon, authenticated;

create or replace function public.azal_outbox_queue_on_insert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $fn$
begin
  -- Every alert to the restaurant carries the full payload (0009's own lacks the order code).
  if new.event_type = 'NEW_ORDER' then
    new.payload := coalesce(public.azal_email_order_payload(new.order_id, 'NEW_ORDER'), new.payload);
  end if;
  if new.status = 'blocked' and new.last_error = 'sender_disabled' and new.to_email is not null then
    new.status := 'queued';
    new.last_error := null;
  end if;
  -- Give the kitchen a moment to set its promised time (it is set right after Accept).
  if new.event_type = 'ORDER_ACCEPTED' and new.status = 'queued'
     and (select o.ready_by from public.orders o where o.id = new.order_id) is null then
    new.available_at := pg_catalog.now() + interval '45 seconds';
  end if;
  return new;
end;
$fn$;
revoke all on function public.azal_outbox_queue_on_insert() from public, anon, authenticated;

-- The promised time set or moved before the accepted email went out: the email says the new time.
create or replace function public.azal_email_refresh_ready_by()
returns trigger
language plpgsql
security definer
set search_path = ''
as $fn$
begin
  if new.ready_by is distinct from old.ready_by then
    update public.order_outbox
       set payload = public.azal_email_order_payload(new.id, 'ORDER_ACCEPTED')
     where order_id = new.id and event_type = 'ORDER_ACCEPTED' and status in ('queued', 'failed');
  end if;
  return new;
end;
$fn$;
revoke all on function public.azal_email_refresh_ready_by() from public, anon, authenticated;
drop trigger if exists orders_email_refresh_ready_by on public.orders;
create trigger orders_email_refresh_ready_by after update of ready_by on public.orders
  for each row execute function public.azal_email_refresh_ready_by();

-- Repair the alerts that failed for the missing code (recent ones only).
update public.order_outbox
   set payload = public.azal_email_order_payload(order_id, 'NEW_ORDER'), status = 'queued', attempts = 0,
       available_at = pg_catalog.now(), last_error = null
 where event_type = 'NEW_ORDER' and status in ('failed', 'queued', 'sending')
   and last_error like 'render_order_code_required%' and created_at > pg_catalog.now() - interval '6 hours';

commit;
