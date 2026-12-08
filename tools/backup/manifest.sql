-- AZAL backup manifest (#31): read-only counts and control totals, printed as one JSON object.
-- Runs in a READ ONLY transaction. No row content, no emails, no secrets: only counts and sums.
-- Tables that do not exist in a project are reported as null, so one file serves staging and production.
begin transaction read only;
with
tbl as (
  select n.nspname as s, c.relname as t
  from pg_class c join pg_namespace n on n.oid = c.relnamespace
  where c.relkind in ('r','p') and n.nspname in ('public','auth','storage','supabase_migrations')
),
counts as (
  select s || '.' || t as name,
    (xpath('/row/c/text()', query_to_xml(format('select count(*) as c from %I.%I', s, t), false, true, '')))[1]::text::bigint as n
  from tbl
),
reg as (select to_regclass('public.orders') o, to_regclass('public.points_ledger') l,
               to_regclass('public.refund_requests') r, to_regclass('storage.objects') so)
select jsonb_pretty(jsonb_build_object(
  'server_version', current_setting('server_version'),
  'captured_at_utc', to_char(clock_timestamp() at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'),
  'table_rows', (select jsonb_object_agg(name, n order by name) from counts),
  'orders', case when (select o from reg) is null then null else
    (xpath('/row/j/text()', query_to_xml($q$
      select coalesce(jsonb_object_agg(payment_status, jsonb_build_object('count', c, 'total_cents', t)), '{}'::jsonb) as j
      from (select payment_status, count(*) c, sum(total_cents) t from public.orders group by 1) x$q$, false, true, '')))[1]::text::jsonb end,
  'points_ledger', case when (select l from reg) is null then null else
    (xpath('/row/j/text()', query_to_xml($q$
      select jsonb_build_object(
        'rows', (select count(*) from public.points_ledger),
        'by_type', (select coalesce(jsonb_object_agg(entry_type, jsonb_build_object('count', c, 'sum', s)), '{}'::jsonb)
                    from (select entry_type, count(*) c, sum(delta_points) s from public.points_ledger group by 1) x),
        'members_with_entries', (select count(distinct user_id) from public.points_ledger),
        'sum_of_member_balances', (select coalesce(sum(delta_points), 0) from public.points_ledger),
        'members_negative_balance', (select count(*) from (select user_id from public.points_ledger group by 1 having sum(delta_points) < 0) n)
      ) as j$q$, false, true, '')))[1]::text::jsonb end,
  'refund_requests', case when (select r from reg) is null then null else
    (xpath('/row/j/text()', query_to_xml($q$
      select coalesce(jsonb_object_agg(status, c), '{}'::jsonb) as j
      from (select status, count(*) c from public.refund_requests group by 1) x$q$, false, true, '')))[1]::text::jsonb end,
  'storage_objects_by_bucket', case when (select so from reg) is null then null else
    (xpath('/row/j/text()', query_to_xml($q$
      select coalesce(jsonb_object_agg(bucket_id, c), '{}'::jsonb) as j
      from (select bucket_id, count(*) c from storage.objects group by 1) x$q$, false, true, '')))[1]::text::jsonb end
));
commit;
