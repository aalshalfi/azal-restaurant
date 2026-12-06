-- AZAL 0042: the guest's tracking page can show THIS order's points (Claude, 2026-12-03, #48 / Owner Decision 29).
-- Apply after 0039. Idempotent (create or replace). Staging first; production needs the owner's word.
--
-- Decision 29: every paid guest order's private tracking page shows the same card, "Collect points from this order",
-- with only this order's server-confirmed points, or "points pending" without a number until they exist (guest points
-- are written when the order is handed over, 0004). This re-creates azal_order_track() exactly as 0039 left it and adds
-- one key, "guest_points": null for a member's order, an unpaid or cancelled order; otherwise {state, points} with
-- state pending (no claim row yet, points null), ready (claim waiting), claimed, or expired. It reads only the order's
-- own claim row: no account lookup, so nothing about whether the email is registered can leak through this page.
-- Same arguments, same access check (azal_order_may_view: owner, staff, or the order's secret link), same grants.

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
    'tip_cents', coalesce((v_j->>'tip_cents')::integer, 0), 'total_cents', v_o.total_cents,
    -- 0042: this order's own points, for the guest's "Collect points from this order" card (Owner Decision 29).
    -- Members' orders: null (their points go straight to their account). Never reads any account or the balance.
    'guest_points', case
      when v_o.user_id is not null then null
      when v_o.payment_status <> 'paid' or v_o.fulfilment_status = 'cancelled' then null
      else coalesce(
        (select pg_catalog.jsonb_build_object(
           'state', case when c.status = 'claimed' then 'claimed' when c.expires_at <= pg_catalog.now() then 'expired' else 'ready' end,
           'points', c.points)
         from public.points_claims c where c.order_id = v_o.id),
        pg_catalog.jsonb_build_object('state', 'pending', 'points', null))
    end);
end;
$fn$;
revoke all on function public.azal_order_track(uuid, text) from public;
grant execute on function public.azal_order_track(uuid, text) to anon, authenticated;

commit;
