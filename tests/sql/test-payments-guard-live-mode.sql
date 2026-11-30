-- 0022: switching payments_mode to anything but off/test (e.g. 'live') latches the database for good.
-- Run on a FRESH db after the full chain (tests/sql/fresh-db.sh <db> full).
\set ON_ERROR_STOP 0
create or replace function public.zz_eq(name text, got text, want text) returns text language sql as $$
select case when got = want then 'PASS  ' || name else 'FAIL  ' || name || '  (got ' || coalesce(got,'NULL') || ', want ' || want || ')' end $$;
select zz_eq('fresh chain: not latched', (select locked::text from public.azal_payments_lock), 'false');
update public.app_settings set value = 'live' where key = 'payments_mode';
select zz_eq('payments_mode=live latches', (select locked::text || '|' || reason from public.azal_payments_lock), 'true|payments_mode:live');
update public.app_settings set value = 'test' where key = 'payments_mode';
select zz_eq('setting it back to test does not reopen test payments', public.azal_test_payments_allowed()::text, 'false');
