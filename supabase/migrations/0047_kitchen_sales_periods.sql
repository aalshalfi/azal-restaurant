-- AZAL 0047: the kitchen's Sales section: today, this week and this month (Claude, 2026-12-07 Toronto).
-- Owner's words (2026-12-07): «يحتاج مبيعات نهاية اليوم» and «الأسبوع الشهر لازم تكون حتي لو قسم لوحده».
-- Owner-approved concept: docs/design-concepts/2026-12-07-kitchen-pro.png (panel 4). Apply after 0046. Idempotent.
-- Staging freely; production only on the owner's word.
--
-- azal_staff_sales(branch, period) for period 'today' | 'week' | 'month' (Toronto calendar; the week starts on
-- Monday; each period runs from its start to now). Same money rule as azal_staff_today_summary (0017): orders PAID
-- in the window, net sales = collected (handed over) totals minus their refunds. Totals only: no customer, phone,
-- email or order code leaves this function. It also gives the same span one period earlier (same weekday last week
-- for 'today'; last week / last month up to the same point) so the screen can show the change, a breakdown by hour
-- ('today') or by day, and the five most collected items. Staff of that branch only, exactly like the today summary.
-- Nothing here changes any row.
begin;

create or replace function public.azal_staff_sales(p_branch_slug text, p_period text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $fn$
declare
  tz constant text := 'America/Toronto';
  v_now timestamptz := pg_catalog.now();
  v_local timestamp := v_now at time zone 'America/Toronto';
  v_start date;
  v_from timestamptz;
  v_prev_from timestamptz;
  v_prev_until timestamptz;
  v_shift interval;
  v_result jsonb;
begin
  if auth.uid() is null or not exists (
    select 1 from public.user_roles r
    join public.staff_branch_access a on a.user_id=r.user_id
    where r.user_id=auth.uid() and r.role='staff' and a.branch_slug=p_branch_slug
  ) then raise exception 'not_staff' using errcode='42501'; end if;
  if p_period is null or p_period not in ('today','week','month') then raise exception 'invalid_period' using errcode='22023'; end if;

  v_start := case p_period
    when 'today' then v_local::date
    when 'week' then pg_catalog.date_trunc('week', v_local)::date
    else pg_catalog.date_trunc('month', v_local)::date end;
  v_shift := case p_period when 'month' then interval '1 month' else interval '7 days' end;
  v_from := v_start::timestamp at time zone tz;
  v_prev_from := (v_start::timestamp - v_shift) at time zone tz;
  v_prev_until := (v_local - v_shift) at time zone tz;

  with refunds as (
    select pe.order_id, sum(pe.amount_cents)::bigint as refund_cents
    from public.payment_events pe where pe.event_type='refund_succeeded' group by pe.order_id
  ), cur as (
    select o.id, o.fulfilment_status, o.paid_at,
           case when o.fulfilment_status='handed_over' then o.total_cents - coalesce(r.refund_cents,0) else 0 end as net
    from public.orders o left join refunds r on r.order_id=o.id
    where o.branch_slug=p_branch_slug and o.paid_at >= v_from and o.paid_at < v_now and o.payment_status in ('paid','refunded')
  ), prev as (
    select case when o.fulfilment_status='handed_over' then o.total_cents - coalesce(r.refund_cents,0) else 0 end as net,
           o.fulfilment_status
    from public.orders o left join refunds r on r.order_id=o.id
    where o.branch_slug=p_branch_slug and o.paid_at >= v_prev_from and o.paid_at < v_prev_until and o.payment_status in ('paid','refunded')
  ), buckets as (
    select case when p_period='today' then pg_catalog.date_part('hour', c.paid_at at time zone tz)::int
                else (c.paid_at at time zone tz)::date - v_start end as k,
           count(*) as orders, coalesce(sum(c.net),0)::bigint as net
    from cur c group by 1
  ), tops as (
    select i.item_name_en_snapshot as en, i.item_name_fr_snapshot as fr, sum(i.quantity)::bigint as qty
    from cur c join public.order_items i on i.order_id=c.id
    where c.fulfilment_status='handed_over' and i.removed_at is null
    group by 1,2 order by 3 desc, 1 limit 5
  )
  select jsonb_build_object(
    'branch_slug', p_branch_slug, 'period', p_period, 'from_date', v_start, 'local_date', v_local::date,
    'order_count', (select count(*) from cur),
    'collected_count', (select count(*) from cur where fulfilment_status='handed_over'),
    'cancelled_count', (select count(*) from cur where fulfilment_status='cancelled'),
    'net_collected_cents', (select coalesce(sum(net),0) from cur),
    'avg_ticket_cents', (select case when count(*) filter (where fulfilment_status='handed_over') > 0
                           then pg_catalog.round(sum(net)::numeric / count(*) filter (where fulfilment_status='handed_over'))::bigint end from cur),
    'prev_net_collected_cents', (select coalesce(sum(net),0) from prev),
    'prev_collected_count', (select count(*) from prev where fulfilment_status='handed_over'),
    'bucket', case when p_period='today' then 'hour' else 'day' end,
    'buckets', coalesce((select jsonb_agg(jsonb_build_object('k', k, 'orders', orders, 'net_cents', net) order by k) from buckets), '[]'::jsonb),
    'top_items', coalesce((select jsonb_agg(jsonb_build_object('en', en, 'fr', fr, 'qty', qty) order by qty desc, en) from tops), '[]'::jsonb)
  ) into v_result;
  return v_result;
end;
$fn$;
revoke all on function public.azal_staff_sales(text, text) from public, anon, authenticated;
grant execute on function public.azal_staff_sales(text, text) to authenticated;

commit;
