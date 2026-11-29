-- AZAL 0018 (T-03, F-OWN-18): claimed guest orders enter the member's history. Claude.
-- When a signed-in member with a verified email claims guest points, their own paid guest orders (same email,
-- user_id IS NULL) are linked to the account once. The guest name/email stay on the row for audit;
-- guest_claimed_at records when the link happened. Points logic is unchanged.
-- Depends on 0004 (claim_guest_points) and 0015 (order_owner_present with guest_identity_scrubbed).
begin;

alter table public.orders add column if not exists guest_claimed_at timestamptz;

-- The five states an order's ownership can be in. Adding guest_claimed_at adds a fifth:
-- 0015's Admin erasure sets guest_identity_scrubbed = (user_id is null), so a CLAIMED order that is
-- then scrubbed keeps its owner, loses its guest name/email, keeps guest_claimed_at and keeps the flag
-- false. Without state 5 below, azal_admin_anonymize_customer_server aborted with 23514 and the whole
-- erasure rolled back, i.e. a customer who had claimed her guest orders could never be anonymized again.
-- The audit fact that the row began as a guest order survives in guest_claimed_at, not in the flag.
alter table public.orders drop constraint if exists order_owner_present;
alter table public.orders add constraint order_owner_present check (
  -- 1. member's own order, never a guest order
  (user_id is not null and guest_email is null and guest_name is null and guest_claimed_at is null and not guest_identity_scrubbed)
  -- 2. guest order claimed by its member; identity kept for audit
  or (user_id is not null and guest_email is not null and guest_name is not null and guest_claimed_at is not null and not guest_identity_scrubbed)
  -- 3. unclaimed guest order
  or (user_id is null and guest_email is not null and guest_name is not null and guest_claimed_at is null and not guest_identity_scrubbed)
  -- 4. unclaimed guest order, identity erased by an Admin
  or (user_id is null and guest_email is null and guest_name is null and guest_claimed_at is null and guest_identity_scrubbed)
  -- 5. claimed guest order, identity erased by an Admin afterwards
  or (user_id is not null and guest_email is null and guest_name is null and guest_claimed_at is not null and not guest_identity_scrubbed)
);

-- The claim stamp is the only surviving audit trace that a row began as a guest order: once an Admin
-- erasure clears guest_name/guest_email, state 5 differs from state 1 (a member's own order) by
-- guest_claimed_at alone. A check constraint cannot forbid that transition, so guard it the way 0019
-- guards order_code: the stamp may be set once and never cleared or moved.
create or replace function public.azal_keep_guest_claimed_at()
returns trigger language plpgsql set search_path = '' as $azal_keep_claim$
begin
  if old.guest_claimed_at is not null and new.guest_claimed_at is distinct from old.guest_claimed_at then
    raise exception 'guest_claimed_at_immutable' using errcode = '42501';
  end if;
  return new;
end
$azal_keep_claim$;
revoke all on function public.azal_keep_guest_claimed_at() from public, anon, authenticated;
drop trigger if exists orders_keep_guest_claimed_at on public.orders;
create trigger orders_keep_guest_claimed_at before update of guest_claimed_at on public.orders
  for each row execute function public.azal_keep_guest_claimed_at();

create or replace function public.claim_guest_points()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $azal_claim_guest_points$
declare
  v_uid uuid := auth.uid();
  v_email text := pg_catalog.lower(coalesce(auth.email(), ''));
  v_auth_email text;
  v_email_confirmed boolean := false;
  v_total integer := 0;
  v_linked integer := 0;
  c record;
begin
  if v_uid is null or v_email = '' then raise exception 'not_signed_in'; end if;
  -- Do not trust a client/session email claim alone. The owning Auth row must confirm the same address.
  select pg_catalog.lower(u.email), (u.email_confirmed_at is not null)
    into v_auth_email, v_email_confirmed
    from auth.users u
   where u.id = v_uid;
  if not found or not v_email_confirmed or v_auth_email is distinct from v_email then
    raise exception 'email_not_verified';
  end if;
  if not exists (select 1 from public.profiles where id = v_uid) then raise exception 'no_profile'; end if;
  for c in select * from public.points_claims
           where status = 'pending' and expires_at > pg_catalog.now() and guest_email = v_email
           order by id for update
  loop
    insert into public.points_ledger (user_id, order_id, event_key, entry_type, delta_points, reason)
    values (v_uid, c.order_id, 'earn:' || c.order_id, 'earn', c.points, 'Guest order ' || c.order_id || ' claimed')
    on conflict do nothing;
    if found then v_total := v_total + c.points; end if;
    update public.points_claims set status = 'claimed', claimed_by = v_uid, claimed_at = pg_catalog.now() where id = c.id;
  end loop;
  -- Only the caller's own verified email, only unowned and paid orders: each order links exactly once.
  update public.orders
     set user_id = v_uid, guest_claimed_at = pg_catalog.now()
   where user_id is null and guest_email = v_email
     and payment_status in ('paid','refunded')
     and not guest_identity_scrubbed;
  get diagnostics v_linked = row_count;
  return pg_catalog.jsonb_build_object('points_added', v_total, 'orders_linked', v_linked);
end;
$azal_claim_guest_points$;

revoke all on function public.claim_guest_points() from public, anon;
grant execute on function public.claim_guest_points() to authenticated;

commit;
