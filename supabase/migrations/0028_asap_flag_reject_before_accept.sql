-- AZAL 0028: the kitchen sees ASAP orders in its Queue, and can reject an order only before accepting it (Claude, 2026-11-30).
-- Apply after 0027 (needs 0012 for kitchen reject). Idempotent. Production needs the owner's word.
--
-- Two defects from the owner's live kitchen test (LIVE-CHAT, Muse 13:33 and 13:34, 2026-11-30):
--
--   1. ASAP orders landed under "Scheduled". place_order stores the promised ready time in scheduled_for for
--      every order, so nothing stored said whether the customer chose a time. The kitchen screen showed every
--      order whose scheduled_for was still ahead as Scheduled, ASAP ones included. This adds orders.asap, set
--      from the 'placed' order event that place_order already writes (details.asap), and back-fills past orders
--      from the same events. place_order itself is not touched.
--   2. Reject stayed on the card after Accept. Owner's rule: once the kitchen has accepted, it has committed to
--      the order; Reject exists only while the order is new (placed). After that, Management's cancel flow
--      (reason + refund) is the way out. staff_update_order(reject) now refuses with 'already_accepted'.
--
-- No row is deleted; no existing column changes.

begin;

alter table public.orders add column if not exists asap boolean;
comment on column public.orders.asap is
  'True when the customer asked for "as soon as possible", false when they chose a time. Null for orders the events do not cover.';

-- Copy the flag from the 'placed' event onto its order.
create or replace function public.azal_order_asap_from_event()
returns trigger
language plpgsql
security definer
set search_path = ''
as $fn$
begin
  if new.event_type = 'placed' and new.details ? 'asap' then
    update public.orders set asap = (new.details ->> 'asap')::boolean where id = new.order_id and asap is null;
  end if;
  return new;
end;
$fn$;
revoke all on function public.azal_order_asap_from_event() from public, anon, authenticated;
drop trigger if exists order_events_set_asap on public.order_events;
create trigger order_events_set_asap
  after insert on public.order_events
  for each row execute function public.azal_order_asap_from_event();

-- Back-fill past orders.
update public.orders o set asap = (e.details ->> 'asap')::boolean
  from public.order_events e
 where e.order_id = o.id and e.event_type = 'placed' and e.details ? 'asap' and o.asap is null;

-- Kitchen reject: only while the order is new. Same body as 0012, plus the 'already_accepted' guard.
create or replace function public.staff_update_order(p_order uuid, p_action text, p_reason text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $reject$
declare
  v_o public.orders;
  v_reason text;
begin
  if p_action is distinct from 'reject' then raise exception 'bad_transition'; end if;
  select * into v_o from public.orders where id = p_order for update;
  if not found then raise exception 'order_not_found'; end if;
  if not public.azal_staff_can_access(v_o.branch_slug) then raise exception 'not_staff'; end if;
  if v_o.fulfilment_status in ('handed_over', 'cancelled') then raise exception 'order_closed'; end if;
  if v_o.fulfilment_status <> 'placed' then raise exception 'already_accepted'; end if;
  if v_o.payment_status <> 'paid' then raise exception 'unpaid_order'; end if;
  v_reason := pg_catalog.btrim(p_reason, U&'\0009\000A\000B\000C\000D\0020\0085\00A0\1680\2000\2001\2002\2003\2004\2005\2006\2007\2008\2009\200A\2028\2029\202F\205F\3000\FEFF');
  if v_reason is null or v_reason = '' then raise exception 'reason_required'; end if;
  if pg_catalog.char_length(v_reason) > 500 then raise exception 'reason_too_long'; end if;

  update public.orders set fulfilment_status = 'cancelled', rejection_reason = v_reason,
    updated_at = pg_catalog.now() where id = p_order;
  insert into public.order_events (order_id, actor_user_id, event_type, from_status, to_status, details)
  values (p_order, auth.uid(), 'reject', v_o.fulfilment_status, 'cancelled',
    pg_catalog.jsonb_build_object('reason', v_reason));
  if v_o.redeemed_points > 0 then
    insert into public.points_ledger (user_id, order_id, event_key, entry_type, delta_points, reason)
    values (v_o.user_id, v_o.id, 'redeem_refund:' || v_o.id, 'redeem_refund', v_o.redeemed_points, 'Order ' || v_o.id || ' rejected: points returned')
    on conflict do nothing;
  end if;
  return pg_catalog.jsonb_build_object('order_id', p_order, 'fulfilment_status', 'cancelled', 'payment_status', v_o.payment_status);
end;
$reject$;
revoke all on function public.staff_update_order(uuid, text, text) from public, anon;
grant execute on function public.staff_update_order(uuid, text, text) to authenticated;

commit;
