-- AZAL 0030: an order moves itself to Ready at the time the kitchen promised (Claude, 2026-11-30).
-- Apply after 0029 (needs 0027 ready_by, 0029 removal_state). Idempotent. Production needs the owner's word.
--
-- Owner, 2026-11-30 16:12 Toronto (LIVE-CHAT): «يفضل ينقل اتو خاصه إذا تم تحديد وقت متوقع» and «لأنه إذا جهز بدري
-- بسوى جاهز يدوي». When the kitchen accepted an order with a ready time (orders.ready_by), the order moves from
-- Accepted/Cooking to Ready by itself when that time arrives. Marking Ready earlier by hand stays; Hand over
-- stays manual. No ready time, no automatic move.
--
-- Route: settle on read, like 0029's removal settler. The kitchen screen calls azal_kitchen_settle_ready()
-- on every refresh (20 s), so an order turns Ready within one refresh of its time while the screen is open.
-- azal_settle_auto_ready() is the shared, ungranted core, so a later customer page can settle its own order.
-- Each move is recorded in order_events as 'auto_ready' with no actor and the promised time.

begin;

create or replace function public.azal_settle_auto_ready(p_branch_slug text default null, p_order uuid default null)
returns integer
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  r record;
  n integer := 0;
begin
  for r in
    select id, fulfilment_status, ready_by from public.orders
     where (p_branch_slug is null or branch_slug = p_branch_slug)
       and (p_order is null or id = p_order)
       and fulfilment_status in ('accepted', 'preparing')
       and payment_status = 'paid'
       and ready_by is not null and ready_by <= pg_catalog.now()
       and removal_state is distinct from 'pending'
     for update skip locked
  loop
    update public.orders set fulfilment_status = 'ready', updated_at = pg_catalog.now() where id = r.id;
    insert into public.order_events (order_id, actor_user_id, event_type, from_status, to_status, details)
    values (r.id, null, 'auto_ready', r.fulfilment_status, 'ready', pg_catalog.jsonb_build_object('ready_by', r.ready_by));
    n := n + 1;
  end loop;
  return n;
end;
$fn$;
revoke all on function public.azal_settle_auto_ready(text, uuid) from public, anon, authenticated;

-- The kitchen screen's call: its own branch only.
create or replace function public.azal_kitchen_settle_ready(p_branch_slug text)
returns integer
language plpgsql
security definer
set search_path = ''
as $fn$
begin
  if not public.azal_service_can_access(p_branch_slug) then raise exception 'not_allowed'; end if;
  return public.azal_settle_auto_ready(p_branch_slug, null);
end;
$fn$;
revoke all on function public.azal_kitchen_settle_ready(text) from public, anon;
grant execute on function public.azal_kitchen_settle_ready(text) to authenticated;

commit;
