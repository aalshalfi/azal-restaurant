-- 0037 seed (Claude, 2026-12-01): a booking made BEFORE 0037 exists, so 0037's "never send the backlog" is tested.
-- Loaded between 0005 and 0037 by run-suites.sh. Synthetic data only.
insert into public.branches(slug,name_en,name_fr,city,timezone,tax_rate_bps) values ('rmtest','Ottawa','Ottawa','Ottawa','America/Toronto',1300);
insert into public.branch_hours(branch_slug,weekday,opens_local,closes_local,closed) select 'rmtest', d, '11:00','21:00', false from generate_series(0,6) d;
insert into public.reservation_settings(branch_slug, notify_email, booking_enabled) values ('rmtest','host@example.invalid', true);
select public.reserve_table('rmtest', (((now() at time zone 'America/Toronto')::date + 4) + time '13:00') at time zone 'America/Toronto',
  2, 'Old Booking', 'old@example.invalid', '3435550199', 'seed-backlog-key-0001');
