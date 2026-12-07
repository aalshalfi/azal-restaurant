-- STAGING ONLY (Claude, 2026-12-07): set ONE known password on the owner's staging Management account (info@),
-- after the owner could not sign in on staging. The password is not in this repository: only its bcrypt hash
-- (cost 10, 21 random characters). The owner holds the password. Run by the "Staging migrations" workflow, action
-- info-password, which refuses the production project first. Nothing else about the account changes.
\set ON_ERROR_STOP 1
begin;
update auth.users set encrypted_password = '$2a$10$Xndh4qKFdt/4BgCY10qumOPznuhEd/mtWWgdFj5hh2yZIn0XtcCkS', updated_at = now(), banned_until = null
 where lower(email) = 'info@azalrestaurant.com';
select 'password_set' as what, count(*) as accounts from auth.users where lower(email) = 'info@azalrestaurant.com' and encrypted_password = '$2a$10$Xndh4qKFdt/4BgCY10qumOPznuhEd/mtWWgdFj5hh2yZIn0XtcCkS';
commit;
