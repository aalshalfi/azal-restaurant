-- AZAL 0031: the customer follows the order live, member or guest (Claude, 2026-11-30).
-- Apply after 0030 (needs 0029 removal helpers, 0030 auto-Ready core). Idempotent. Production needs the owner's word.
--
-- Owner, 2026-11-30 16:07 Toronto (LIVE-CHAT): «لازم يكون tracking للطلب عشان يعرف التفاصيل — خاصه إذا كان مش مسجل»
-- and «يعني بعد الطلب ما يتم يظهر له تتبع». Concept approved 2026-11-30 16:45 Toronto:
-- docs/design-concepts/2026-11-30-tracking-mobile.png and -desktop.png. The confirmation after paying is the
-- tracking view; a guest comes back to it through a link (order.html?o=<order>&t=<secret>).
--
-- Data: orders.track_token, a random 64-hex secret made the first time a link is asked for. It opens that one
-- order's tracking view and nothing else. It is not hashed (unlike the removal secret) because the same link must
-- be shown again ("Copy link"); only the order's owner, its branch staff and management can read the row.
--
-- Who may view: the member who owns the order; whoever holds the tracking link or the removal link; a guest who
-- names the order's email (the tab they ordered from). The removal choice (0029) accepts the same people, so the
-- choice card can sit inside the tracking view whichever link opened it.
--
-- azal_order_track() settles before it reads: an expired removal question (0029) and a passed ready time (0030),
-- so the customer sees the same state the kitchen sees. Optional columns are read through to_jsonb() so the
-- function also runs on production, where 0021-0023 (tip, options) are not applied.

begin;

alter table public.orders add column if not exists track_token text;
comment on column public.orders.track_token is
  'Secret of the customer''s tracking link (order.html?o=&t=). Made on first request by azal_order_track_link().';

create or replace function public.azal_order_may_view(v_o public.orders, p_secret text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $fn$
  select coalesce(
         (v_o.user_id is not null and auth.uid() is not null and v_o.user_id = auth.uid())
      or (p_secret is not null and pg_catalog.length(p_secret) >= 32 and v_o.track_token is not null and v_o.track_token = p_secret)
      or (p_secret is not null and pg_catalog.length(p_secret) >= 32 and v_o.removal_token_hash is not null
          and v_o.removal_token_hash = pg_catalog.encode(pg_catalog.sha256(pg_catalog.convert_to(p_secret, 'UTF8')), 'hex'))
      or (p_secret is not null and v_o.user_id is null and v_o.guest_email is not null
          and pg_catalog.lower(pg_catalog.btrim(p_secret)) = v_o.guest_email), false);
$fn$;
revoke all on function public.azal_order_may_view(public.orders, text) from public, anon, authenticated;

-- 0029's check now also takes the tracking link, so the choice card works inside the tracking view.
-- It also closes a hole in 0029's version: for a member's order with nobody signed in, its first clause was
-- NULL (auth.uid() is null), the whole OR was NULL, and "not NULL" let the caller through. The coalesce above
-- makes every unknown a refusal; pinned in tests/sql/order-tracking-behaviour.sql.
create or replace function public.azal_removal_may_answer(v_o public.orders, p_secret text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $fn$
  select public.azal_order_may_view(v_o, p_secret);
$fn$;
revoke all on function public.azal_removal_may_answer(public.orders, text) from public, anon, authenticated;

-- The link to keep: the same secret every time it is asked for.
create or replace function public.azal_order_track_link(p_order uuid, p_secret text default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  v_o public.orders;
begin
  select * into v_o from public.orders where id = p_order for update;
  if not found or not public.azal_order_may_view(v_o, p_secret) then raise exception 'order_not_found'; end if;
  if v_o.track_token is null then
    update public.orders set track_token = pg_catalog.replace(pg_catalog.gen_random_uuid()::text || pg_catalog.gen_random_uuid()::text, '-', '')
     where id = p_order returning * into v_o;
  end if;
  return pg_catalog.jsonb_build_object('order_id', v_o.id, 'path', 'order.html?o=' || v_o.id || '&t=' || v_o.track_token);
end;
$fn$;
revoke all on function public.azal_order_track_link(uuid, text) from public;
grant execute on function public.azal_order_track_link(uuid, text) to anon, authenticated;

-- What the tracking view shows.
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
      'missing', ij->>'missing_at' is not null, 'removed', ij->>'removed_at' is not null)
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
