-- STAGING ONLY (Request #57, Claude, 2026-12-06): the kitchen sign-in order@azalrestaurant.com, shaped like
-- production's kitchen account (#50: role staff, branch access) but WITHOUT a Majlis membership (#44).
-- Safe to run again: it finds the user by email and checks the role and branch access. It sets a password only when
-- it creates the account; an existing account's password is never changed (#57, 2026-12-06).
-- The password is never in this repository. Only its bcrypt hash is here (cost 10, from a 24-character random
-- password, so the hash can't practically be reversed). The owner holds the password; to rotate it, replace the hash.
-- Run by the "Staging migrations" workflow, action kitchen-account, which refuses the production project first.
\set ON_ERROR_STOP 1
begin;
do $k$
declare
  v_email constant text := 'order@azalrestaurant.com';
  v_hash  constant text := '$2a$10$SW5g9CYXM1qyfYsEwoNx2eGTXXo42xd3fLGBY6s8oF6d7R/Z1/Y3O';
  v_id uuid;
  v_has_tokens boolean := exists (select 1 from information_schema.columns
                                   where table_schema = 'auth' and table_name = 'users' and column_name = 'confirmation_token');
  v_has_ident boolean := to_regclass('auth.identities') is not null;
begin
  if current_database() is null then raise exception 'no database'; end if;
  select id into v_id from auth.users where lower(email) = v_email;
  if v_id is null then
    v_id := gen_random_uuid();
    insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
                            raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
    values ('00000000-0000-0000-0000-000000000000', v_id, 'authenticated', 'authenticated', v_email, v_hash, now(),
            '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb, now(), now());
    raise notice 'created the kitchen user';
  else
    -- Never touch the password of an existing account (Muse, #57 09:05): the password of record is whoever set it last.
    raise notice 'kitchen user already existed: password left as it is; only role, branch access and membership are checked';
  end if;
  -- GoTrue reads these token columns as strings; NULL breaks sign-in, so they must be empty text.
  if v_has_tokens then
    execute 'update auth.users set confirmation_token = coalesce(confirmation_token, ''''),
               recovery_token = coalesce(recovery_token, ''''), email_change_token_new = coalesce(email_change_token_new, ''''),
               email_change = coalesce(email_change, '''') where id = $1' using v_id;
  end if;
  if v_has_ident and not exists (select 1 from auth.identities where user_id = v_id and provider = 'email') then
    insert into auth.identities (provider_id, user_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
    values (v_id::text, v_id, jsonb_build_object('sub', v_id::text, 'email', v_email, 'email_verified', true),
            'email', now(), now(), now());
  end if;
  insert into public.profiles (id) values (v_id) on conflict (id) do nothing;
  -- Production shape (#50): role staff and the branch; nothing else.
  delete from public.user_roles where user_id = v_id and role <> 'staff';
  insert into public.user_roles (user_id, role) values (v_id, 'staff') on conflict do nothing;
  insert into public.staff_branch_access (user_id, branch_slug)
  select v_id, b.slug from public.branches b where b.active on conflict do nothing;
  -- No Majlis membership for a staff identity (#44). The sign-up trigger made one; remove it while it is empty.
  if exists (select 1 from public.points_ledger where user_id = v_id) or exists (select 1 from public.orders where user_id = v_id) then
    raise notice 'membership kept: this account has points or orders on staging';
  else
    delete from public.memberships where user_id = v_id;
  end if;
end;
$k$;
commit;

-- What was made (no secrets): one line per fact.
select 'user' as what, (select count(*) from auth.users where lower(email) = 'order@azalrestaurant.com')::text as value
union all select 'confirmed', (select (email_confirmed_at is not null)::text from auth.users where lower(email) = 'order@azalrestaurant.com')
union all select 'roles', (select string_agg(r.role, ',' order by r.role) from public.user_roles r join auth.users u on u.id = r.user_id where lower(u.email) = 'order@azalrestaurant.com')
union all select 'branches', (select string_agg(s.branch_slug, ',' order by s.branch_slug) from public.staff_branch_access s join auth.users u on u.id = s.user_id where lower(u.email) = 'order@azalrestaurant.com')
union all select 'membership_rows', (select count(*)::text from public.memberships m join auth.users u on u.id = m.user_id where lower(u.email) = 'order@azalrestaurant.com');
