-- STAGING ONLY (Claude, 2026-12-07): clear old test orders off the staging kitchen screen (owner's request).
-- Run by the "Staging migrations" workflow, action clear-queue, which refuses the production project first.
-- Orders placed in the last 3 minutes stay (the owner's live print test). Every other open order is closed:
-- a paid one is marked handed over (no customer email for that step), and one the guards refuse (scheduled
-- slot not open, customer still deciding) or an unpaid one is cancelled. Their waiting print jobs are skipped.
-- Payments, refunds, the payment lock and every other table stay as they are. Output: order codes and counts only.
\set ON_ERROR_STOP 1
begin;
select 'before' as what, fulfilment_status, count(*) from public.orders
 where fulfilment_status in ('placed','accepted','preparing','ready') group by 2 order by 2;
do $c$
declare r record; v_hand int := 0; v_cancel int := 0;
begin
  for r in select id, order_code, payment_status from public.orders
            where fulfilment_status in ('placed','accepted','preparing','ready')
              and placed_at < now() - interval '3 minutes'
            order by placed_at
  loop
    begin
      if r.payment_status <> 'paid' then raise exception 'unpaid'; end if;
      update public.orders set fulfilment_status = 'handed_over', handed_over_at = now() where id = r.id;
      v_hand := v_hand + 1;
    exception when others then
      update public.orders set fulfilment_status = 'cancelled' where id = r.id;
      v_cancel := v_cancel + 1;
    end;
  end loop;
  raise notice 'closed: handed_over=%, cancelled=%', v_hand, v_cancel;
end $c$;
update public.print_jobs j set state = 'skipped', reason = 'cleared_test_order', lease_until = null, updated_at = now()
  from public.orders o
 where o.id = j.order_id and o.fulfilment_status in ('handed_over','cancelled')
   and j.state in ('queued','claimed','sent','unconfirmed');
select 'after' as what, fulfilment_status, count(*) from public.orders
 where fulfilment_status in ('placed','accepted','preparing','ready') group by 2 order by 2;
select 'kept (last 3 min)' as what, order_code, fulfilment_status from public.orders
 where fulfilment_status in ('placed','accepted','preparing','ready');
commit;
