-- STAGING ONLY (Claude, 2026-12-07): place ONE large test order (many dishes, options, a guest note) and mark it paid
-- (test only, no money), so the owner can accept it on the kitchen tablet and check the printed ticket.
-- Run by the "Staging migrations" workflow, action test-order, which refuses the production project first.
-- Guest details are fake (example.invalid). Output: the order code only.
\set ON_ERROR_STOP 1
begin;
do $t$
declare v_items jsonb := '[]'::jsonb; r record; g record; v_opts jsonb; v_n int := 0; v jsonb; v_id uuid; v_branch text;
begin
  select slug into v_branch from public.branches order by (slug = 'ottawa') desc, slug limit 1;
  for r in select mi.id from public.menu_items mi
             join public.branch_menu_items bmi on bmi.branch_slug = v_branch and bmi.menu_item_id = mi.id
            where mi.active and bmi.available order by mi.id limit 8
  loop
    v_n := v_n + 1; v_opts := '[]'::jsonb;
    for g in select gr.id, greatest(gr.min_select, case when gr.required then 1 else 0 end) as need, gr.max_select
               from public.menu_item_option_groups gr where gr.menu_item_id = r.id
    loop
      -- required groups get what they need; the first dish also gets one optional extra, to show an option line
      v_opts := v_opts || coalesce((select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('option_id', o.id))
                  from (select o.id from public.menu_item_options o
                          join public.branch_option_prices bp on bp.branch_slug = v_branch and bp.option_id = o.id
                         where o.group_id = g.id and o.active order by o.id
                         limit least(g.max_select, greatest(g.need, case when v_n = 1 then 1 else 0 end))) o), '[]'::jsonb);
    end loop;
    v_items := v_items || pg_catalog.jsonb_build_array(pg_catalog.jsonb_build_object(
      'menu_item_id', r.id, 'quantity', 1 + (v_n % 3), 'options', v_opts));
  end loop;
  perform set_config('request.jwt.claim.sub', '', true);
  v := public.place_order(v_branch, v_items, null, 'No onions please. Extra napkins and spoons for four.',
         'print-test-' || pg_catalog.md5(pg_catalog.clock_timestamp()::text), 'Print Test', 'print-test@example.invalid', 0, '(343) 999-0101');
  v_id := (v->>'order_id')::uuid;
  -- Same steps as the test-payment path (0022): a test payment event, then the paid status.
  insert into public.payment_events (order_id, provider, provider_event_id, event_type, amount_cents)
  values (v_id, 'azal-test', 'test_' || pg_catalog.gen_random_uuid(), 'payment_succeeded', (select total_cents from public.orders where id = v_id));
  update public.orders set payment_status = 'paid', updated_at = pg_catalog.now() where id = v_id;
  insert into public.order_events (order_id, actor_user_id, event_type, from_status, to_status, details)
  values (v_id, null, 'paid', 'unpaid', 'paid', pg_catalog.jsonb_build_object('provider', 'azal-test', 'note', 'print test'));
  raise notice 'test order placed and paid (test): code=% dishes=% branch=%',
    (select order_code from public.orders where id = v_id), v_n, v_branch;
end $t$;
commit;
