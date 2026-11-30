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
rollback;
