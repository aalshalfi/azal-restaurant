-- Fixture for member-number-behaviour.sql: two members who registered BEFORE 0013 is applied.
-- "early" registers first but has the larger uuid, so the backfill must follow registration time, not id.
-- Two statements (two transactions), so the two profiles get different created_at values.
insert into auth.users(id,email,raw_user_meta_data) values ('00000000-0000-0000-0000-0000000000c2','early@example.invalid','{}');
select pg_sleep(0.01);
insert into auth.users(id,email,raw_user_meta_data) values ('00000000-0000-0000-0000-0000000000c1','late@example.invalid','{}');
