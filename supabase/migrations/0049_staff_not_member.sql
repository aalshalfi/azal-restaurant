-- AZAL 0049: a staff identity is never a Majlis member (Claude, 2026-12-07; Request #44 item 1, root cause of #10087).
-- handle_new_user() (0002/0003) makes an active membership for every new account, and staff roles are assigned AFTER
-- the account exists, so a signup-time skip cannot work. This migration does both halves of the decision:
--  (a) eligibility is checked from user_roles / branch_orders_accounts at every use, at the database boundary:
--      a membership row cannot be created, points are never awarded, redeemed or adjusted, offers consent cannot be
--      granted, and a guest order cannot be claimed by a staff identity;
--  (b) assigning a staff, manager or Admin role (or linking a branch Orders account) retires the membership in the
--      same transaction: the membership row goes, the member number is retired, offers are switched off. The points
--      ledger is kept as it is.
-- Customer counts read memberships (status active) and the Admin directory already leaves team roles out (0015).

create or replace function public.azal_is_staff_identity(p_user uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $fn$
  select p_user is not null and (
    exists (select 1 from public.user_roles r where r.user_id = p_user and r.role in ('admin','staff','manager'))
    or exists (select 1 from public.branch_orders_accounts a where a.auth_user_id = p_user));
$fn$;
revoke all on function public.azal_is_staff_identity(uuid) from public, anon, authenticated;

-- (b) retire: one place, used by the role triggers and the one-time sweep below.
create or replace function public.azal_retire_staff_membership(p_user uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $fn$
declare v_p record;
begin
  delete from public.memberships where user_id = p_user;
  select offers_email, offers_sms into v_p from public.profiles where id = p_user for update;
  if not found then return; end if;
  -- CASL record: a consent switched off here is written down like any other change (source 'profile').
  if v_p.offers_email then
    insert into public.marketing_consent_events (user_id, channel, granted, source, address) values (p_user, 'email', false, 'profile', null);
  end if;
  if v_p.offers_sms then
    insert into public.marketing_consent_events (user_id, channel, granted, source, address) values (p_user, 'sms', false, 'profile', null);
  end if;
  update public.profiles
     set member_number_retired = true, offers_email = false, offers_sms = false
   where id = p_user and (not member_number_retired or offers_email or offers_sms);
end;
$fn$;
revoke all on function public.azal_retire_staff_membership(uuid) from public, anon, authenticated;

create or replace function public.azal_retire_on_staff_role()
returns trigger language plpgsql security definer set search_path = '' as $fn$
begin
  if tg_table_name = 'user_roles' then
    if new.role in ('admin','staff','manager') then perform public.azal_retire_staff_membership(new.user_id); end if;
  else
    perform public.azal_retire_staff_membership(new.auth_user_id);
  end if;
  return new;
end;
$fn$;
revoke all on function public.azal_retire_on_staff_role() from public, anon, authenticated;
drop trigger if exists user_roles_retire_membership on public.user_roles;
create trigger user_roles_retire_membership after insert or update of role on public.user_roles
  for each row execute function public.azal_retire_on_staff_role();
drop trigger if exists orders_accounts_retire_membership on public.branch_orders_accounts;
create trigger orders_accounts_retire_membership after insert or update of auth_user_id on public.branch_orders_accounts
  for each row execute function public.azal_retire_on_staff_role();

-- (a) at use: no membership row for a staff identity, whoever tries to write one (0003/0008 provisioning included).
create or replace function public.azal_membership_not_staff()
returns trigger language plpgsql security definer set search_path = '' as $fn$
begin
  if public.azal_is_staff_identity(new.user_id) then return null; end if;
  return new;
end;
$fn$;
revoke all on function public.azal_membership_not_staff() from public, anon, authenticated;
drop trigger if exists memberships_not_staff on public.memberships;
create trigger memberships_not_staff before insert or update on public.memberships
  for each row execute function public.azal_membership_not_staff();

-- (a) at use: points. An award (earn) to a staff identity is skipped, so handing over an order never fails; a
-- redemption or a manual adjustment is refused. Reversals and refunds of older rows still post, so history stays whole.
create or replace function public.azal_points_not_staff()
returns trigger language plpgsql security definer set search_path = '' as $fn$
begin
  if public.azal_is_staff_identity(new.user_id) then
    if new.entry_type = 'earn' then return null; end if;
    if new.entry_type in ('redeem','adjustment') then raise exception 'not_member' using errcode = '42501'; end if;
  end if;
  return new;
end;
$fn$;
revoke all on function public.azal_points_not_staff() from public, anon, authenticated;
drop trigger if exists points_ledger_not_staff on public.points_ledger;
create trigger points_ledger_not_staff before insert on public.points_ledger
  for each row execute function public.azal_points_not_staff();

-- (a) at use: offers / marketing consent.
create or replace function public.azal_consent_not_staff()
returns trigger language plpgsql security definer set search_path = '' as $fn$
begin
  if new.granted and public.azal_is_staff_identity(new.user_id) then raise exception 'not_member' using errcode = '42501'; end if;
  return new;
end;
$fn$;
revoke all on function public.azal_consent_not_staff() from public, anon, authenticated;
drop trigger if exists marketing_consent_not_staff on public.marketing_consent_events;
create trigger marketing_consent_not_staff before insert on public.marketing_consent_events
  for each row execute function public.azal_consent_not_staff();
create or replace function public.azal_offers_not_staff()
returns trigger language plpgsql security definer set search_path = '' as $fn$
begin
  if (new.offers_email or new.offers_sms) and public.azal_is_staff_identity(new.id) then
    raise exception 'not_member' using errcode = '42501';
  end if;
  return new;
end;
$fn$;
revoke all on function public.azal_offers_not_staff() from public, anon, authenticated;
drop trigger if exists profiles_offers_not_staff on public.profiles;
create trigger profiles_offers_not_staff before update of offers_email, offers_sms on public.profiles
  for each row execute function public.azal_offers_not_staff();

-- (a) at use: a guest order cannot be claimed into a staff identity.
alter function public.claim_guest_points() rename to claim_guest_points__core;
revoke all on function public.claim_guest_points__core() from public, anon, authenticated;
create function public.claim_guest_points()
returns jsonb language plpgsql security definer set search_path = '' as $fn$
begin
  if public.azal_is_staff_identity(auth.uid()) then raise exception 'not_member' using errcode = '42501'; end if;
  return public.claim_guest_points__core();
end;
$fn$;
revoke all on function public.claim_guest_points() from public, anon;
grant execute on function public.claim_guest_points() to authenticated;

-- (b) one-time: retire every membership a staff identity holds today (the ledger stays).
do $sweep$
declare r record;
begin
  for r in select distinct m.user_id from public.memberships m where public.azal_is_staff_identity(m.user_id) loop
    perform public.azal_retire_staff_membership(r.user_id);
  end loop;
  for r in select p.id from public.profiles p
            where (p.offers_email or p.offers_sms or not p.member_number_retired) and public.azal_is_staff_identity(p.id) loop
    perform public.azal_retire_staff_membership(r.id);
  end loop;
end
$sweep$;
