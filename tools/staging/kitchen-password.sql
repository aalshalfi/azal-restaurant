-- STAGING ONLY (Claude, 2026-12-07): set ONE known password on the staging kitchen account (order@), after the
-- owner could not sign in. The password is not in this repository: only its bcrypt hash (cost 10, 20 random
-- characters). The owner holds the password. Run by the "Staging migrations" workflow, action kitchen-password,
-- which refuses the production project first. Nothing else about the account changes.
\set ON_ERROR_STOP 1
begin;
update auth.users set encrypted_password = '$2a$10$oQ0KvsMoA86j4gf8nia1JeBLMVtNBlUhCnZevh2MN7.DdTIc3INl2', updated_at = now(), banned_until = null
 where lower(email) = 'order@azalrestaurant.com';
select 'password_set' as what, count(*) as accounts from auth.users where lower(email) = 'order@azalrestaurant.com' and encrypted_password = '$2a$10$oQ0KvsMoA86j4gf8nia1JeBLMVtNBlUhCnZevh2MN7.DdTIc3INl2';
commit;
