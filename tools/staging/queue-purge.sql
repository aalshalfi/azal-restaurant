-- STAGING ONLY. Removes the November test-paid orders (azal-test, plus one refunded Stripe TEST order) stuck in the kitchen queue (#53, owner decision 2026-12-06 21:02 Toronto).
-- The admin "Cancel and refund" path refuses them by design (0022 latch: the azal-test stub is off once a real-provider
-- payment exists), so they are deleted with everything that hangs from them, in one transaction.
-- Run with -v do_commit=false (scan: everything runs, then rolls back) or -v do_commit=true (purge).
-- Prints counts and order codes only: no names, emails or phones.
\set ON_ERROR_STOP on
begin;
create temp table q_target on commit drop as
  select o.id from public.orders o
  where o.fulfilment_status in ('placed', 'ready')
    and exists (select 1 from public.payment_events e where e.order_id = o.id)
    and not exists (select 1 from public.payment_events e where e.order_id = o.id and e.provider not in ('azal-test', 'stripe_test'))
    -- a Stripe TEST order goes only once it is fully refunded (397336: paid and refunded in test mode, left in the queue)
    and (o.payment_status = 'refunded' or not exists (select 1 from public.payment_events e where e.order_id = o.id and e.provider = 'stripe_test'));

select fulfilment_status, payment_status, count(*) as orders from public.orders group by 1, 2 order by 1, 2;
-- Queue orders the script will NOT touch, with why (codes and payment providers only).
select o.order_code, o.fulfilment_status, o.payment_status, o.placed_at::date as placed,
       (select string_agg(e.provider || ':' || e.event_type, ', ' order by e.id) from public.payment_events e where e.order_id = o.id) as payment_events
from public.orders o
where o.fulfilment_status in ('placed', 'ready') and o.id not in (select id from q_target);

do $q$
declare
  exp_orders int := 47;   -- 43 placed + 4 ready (Muse, 2026-12-06 21:0x Toronto): 46 azal-test + 1 refunded Stripe TEST order
  n int; s jsonb := '{}'; r record;
  before_other int := (select count(*) from public.orders where id not in (select id from q_target));
begin
  if (select count(*) from q_target) <> exp_orders then
    raise exception 'stop: % test-paid orders in placed/ready, expected %', (select count(*) from q_target), exp_orders; end if;
  if exists (select 1 from public.orders where fulfilment_status in ('placed','ready') and id not in (select id from q_target)) then
    raise exception 'stop: a placed/ready order has a live payment or an unrefunded Stripe test payment; not touching it'; end if;
  -- Any child table this script does not know about must hold no rows for the targets.
  for r in
    select c.conrelid::regclass::text as child, a.attname as col
    from pg_constraint c join pg_attribute a on a.attrelid = c.conrelid and a.attnum = c.conkey[1]
    where c.contype = 'f' and c.confrelid = 'public.orders'::regclass
      and c.conrelid::regclass::text not in ('order_events','order_items','order_outbox','payment_events','payment_sessions',
                                             'points_claims','points_ledger','refund_requests')
  loop
    execute format('select count(*) from %s where %I in (select id from q_target)', r.child, r.col) into n;
    if n > 0 then raise exception 'stop: unknown child table % holds % rows for these orders', r.child, n; end if;
  end loop;
  if exists (select 1 from public.payment_settlements ps join public.payment_events e on e.id = ps.payment_event_id
             where e.order_id in (select id from q_target)) then raise exception 'stop: an order is in a settlement'; end if;

  if to_regclass('public.refund_requests') is not null then
    execute 'delete from public.refund_requests where order_id in (select id from q_target)'; get diagnostics n = row_count; s := s || jsonb_build_object('refund_requests', n);
  end if;
  delete from public.payment_sessions where order_id in (select id from q_target); get diagnostics n = row_count; s := s || jsonb_build_object('payment_sessions', n);
  delete from public.payment_events   where order_id in (select id from q_target); get diagnostics n = row_count; s := s || jsonb_build_object('payment_events', n);
  delete from public.points_claims    where order_id in (select id from q_target); get diagnostics n = row_count; s := s || jsonb_build_object('points_claims', n);
  delete from public.points_ledger    where order_id in (select id from q_target); get diagnostics n = row_count; s := s || jsonb_build_object('points_ledger', n);
  delete from public.order_outbox     where order_id in (select id from q_target); get diagnostics n = row_count; s := s || jsonb_build_object('order_outbox', n);
  delete from public.order_events     where order_id in (select id from q_target); get diagnostics n = row_count; s := s || jsonb_build_object('order_events', n);
  delete from public.order_item_options where order_item_id in (select id from public.order_items where order_id in (select id from q_target)); get diagnostics n = row_count; s := s || jsonb_build_object('order_item_options', n);
  delete from public.order_items      where order_id in (select id from q_target); get diagnostics n = row_count; s := s || jsonb_build_object('order_items', n);
  delete from public.orders           where id in (select id from q_target); get diagnostics n = row_count; s := s || jsonb_build_object('orders', n);

  if (s->>'orders')::int <> exp_orders then raise exception 'stop: deleted % orders, expected %', s->>'orders', exp_orders; end if;
  if exists (select 1 from public.orders where fulfilment_status in ('placed','ready')) then raise exception 'stop: queue not empty'; end if;
  if (select count(*) from public.orders) <> before_other then raise exception 'stop: other orders changed'; end if;
  if exists (select user_id from public.points_ledger group by user_id having sum(delta_points) < 0) then raise exception 'stop: a negative points balance'; end if;
  insert into public.admin_audit_log (actor_user_id, action, target_type, target_id, reason, metadata)
  values ((select id from auth.users where lower(email) = 'info@azalrestaurant.com'), 'staging_queue_purged', 'database', 'staging',
          'Owner decision #53: remove the November azal-test orders the admin cancel path refuses by design', s);
  raise notice 'deleted: %', s;
end $q$;

select fulfilment_status, payment_status, count(*) as orders from public.orders group by 1, 2 order by 1, 2;
\if :do_commit
commit;
\echo 'COMMITTED'
\else
rollback;
\echo 'SCAN ONLY: rolled back, nothing changed'
\endif
