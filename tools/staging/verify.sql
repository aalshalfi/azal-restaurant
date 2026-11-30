-- Read-only checks of the STAGING database (run by the Staging migrations workflow, action "verify").
-- Changes nothing: one read-only transaction, rolled back.
begin read only;
select version from supabase_migrations.schema_migrations order by version desc limit 3;
select 'payments_lock' as check, locked::text as value, coalesce(reason, '') as detail from public.azal_payments_lock
union all
select 'payments_mode (setting)', coalesce((select value from public.app_settings where key = 'payments_mode'), 'unset'), ''
union all
select 'payments_mode (what the page is told)', public.azal_payments_mode()->>'mode', ''
union all
select 'environment tag', coalesce(nullif(pg_catalog.current_setting('azal.environment', true), ''), 'none'), ''
union all
select 'menu items (active)', count(*)::text, '' from public.menu_items where active
union all
select 'option groups', count(*)::text, '' from public.menu_item_option_groups
union all
select 'options', count(*)::text, '' from public.menu_item_options
union all
select 'Ottawa option prices', count(*)::text, '' from public.branch_option_prices where branch_slug = 'ottawa'
union all
select 'dishes with options', count(distinct menu_item_id)::text, '' from public.menu_item_option_groups
union all
select 'Ottawa branch (active, timezone)', coalesce((select active::text || ' ' || timezone from public.branches where slug = 'ottawa'), 'missing'), ''
union all
select 'Ottawa pickup hours (open days)', count(*)::text, coalesce(string_agg(weekday || ':' || opens_local || '-' || closes_local, ' ' order by weekday), '') from public.branch_hours where branch_slug = 'ottawa' and not closed;
-- The latest orders with their Stripe test sessions and payment events, for checking against the Stripe dashboard.
select o.order_code, o.placed_at, o.payment_status, o.total_cents,
       (select string_agg(ps.session_id, ' ' order by ps.created_at) from public.payment_sessions ps where ps.order_id = o.id) as stripe_sessions,
       (select string_agg(pe.provider || ':' || pe.amount_cents || ':' || pe.provider_event_id, ' ') from public.payment_events pe where pe.order_id = o.id) as payment_events
from public.orders o order by o.placed_at desc limit 8;
select (select count(*) from public.orders) as orders_total, (select count(*) from public.payment_sessions) as stripe_sessions_total,
       (select count(*) from public.payment_events) as payment_events_total;
rollback;
