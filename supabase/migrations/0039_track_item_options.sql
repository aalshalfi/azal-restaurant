-- AZAL 0039: the order page shows each dish's size and extras (Claude, 2026-12-01).
-- Apply after 0031. Idempotent (create or replace). Staging first; production needs the owner's word.
--
-- Found in the live test of 2026-12-01 (menu thread): the customer's confirmation and tracking page listed
-- "1× Chicken Mandi" without "Half" or "Sliced almonds", while the kitchen screen and the receipt showed them.
-- azal_order_track() (0031) built each line from order_items only. This re-creates it with one more key per line,
-- "options": [{name_en, name_fr, name_ar, quantity}], read from order_item_options. Columns are read through
-- to_jsonb() as 0031 does, so the function also builds where 0023's option_name_ar_snapshot is absent.
-- Nothing else changes: same arguments, same checks (azal_order_may_view), same grants.

begin;

create or replace function public.azal_order_track(p_order uuid, p_secret text default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  v_o public.orders;
  v_j jsonb;
  v_b public.branches;
  v_items jsonb;
begin
  if p_order is null then raise exception 'order_not_found'; end if;
  select * into v_o from public.orders where id = p_order;
  if not found or not public.azal_order_may_view(v_o, p_secret) then raise exception 'order_not_found'; end if;
  perform public.azal_removal_settle(p_order);
  perform public.azal_settle_auto_ready(null, p_order);
  select * into v_o from public.orders where id = p_order;
  v_j := pg_catalog.to_jsonb(v_o);
  select * into v_b from public.branches where slug = v_o.branch_slug;
  select coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
      'name_en', ij->>'item_name_en_snapshot', 'name_fr', ij->>'item_name_fr_snapshot', 'name_ar', ij->>'item_name_ar_snapshot',
      'quantity', (ij->>'quantity')::integer, 'line_total_cents', (ij->>'line_total_cents')::integer,
      'missing', ij->>'missing_at' is not null, 'removed', ij->>'removed_at' is not null,
      -- 0039: the size and extras the guest chose, as the order recorded them (the receipt and kitchen already show them).
      'options', coalesce((select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
          'name_en', xj->>'option_name_en_snapshot', 'name_fr', xj->>'option_name_fr_snapshot',
          'name_ar', coalesce(xj->>'option_name_ar_snapshot', ''), 'quantity', (xj->>'quantity')::integer)
          order by xj->>'id')
        from (select pg_catalog.to_jsonb(x) as xj from public.order_item_options x where x.order_item_id = (ij->>'id')::uuid) xs), '[]'::jsonb))
      order by ij->>'item_name_en_snapshot', ij->>'id'), '[]'::jsonb)
    into v_items from (select pg_catalog.to_jsonb(i) as ij from public.order_items i where i.order_id = p_order) s;
  return pg_catalog.jsonb_build_object(
    'order_id', v_o.id, 'order_code', v_o.order_code,
    'branch_en', v_b.name_en, 'branch_fr', v_b.name_fr,
    'status', v_o.fulfilment_status, 'payment_status', v_o.payment_status,
    'placed_at', v_o.placed_at, 'pickup_at', v_j->'scheduled_for', 'ready_by', v_o.ready_by,
    'accepted_at', (select min(created_at) from public.order_events where order_id = p_order and to_status = 'accepted'),
    'ready_at', (select max(created_at) from public.order_events where order_id = p_order and to_status = 'ready'),
    'handed_over_at', v_o.handed_over_at,
    'removal_state', v_j->'removal_state',
    'items', v_items,
    'subtotal_cents', v_o.subtotal_cents, 'discount_cents', v_o.discount_cents, 'tax_cents', v_o.tax_cents,
    'tip_cents', coalesce((v_j->>'tip_cents')::integer, 0), 'total_cents', v_o.total_cents);
end;
$fn$;
revoke all on function public.azal_order_track(uuid, text) from public;
grant execute on function public.azal_order_track(uuid, text) to anon, authenticated;

commit;
