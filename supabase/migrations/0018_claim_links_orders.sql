-- AZAL 0018 (T-03, F-OWN-18): claimed guest orders enter the member's history. Claude.
-- When a signed-in member with a verified email claims guest points, their own paid guest orders (same email,
-- user_id IS NULL) are linked to the account once. The guest name/email stay on the row for audit;
-- guest_claimed_at records when the link happened. Points logic is unchanged.
-- Depends on 0004 (claim_guest_points) and 0015 (order_owner_present with guest_identity_scrubbed).
begin;

alter table public.orders add column if not exists guest_claimed_at timestamptz;

alter table public.orders drop constraint if exists order_owner_present;
alter table public.orders add constraint order_owner_present check (
  (user_id is not null and guest_email is null and guest_name is null and guest_claimed_at is null and not guest_identity_scrubbed)
  or (user_id is not null and guest_email is not null and guest_name is not null and guest_claimed_at is not null and not guest_identity_scrubbed)
  or (user_id is null and guest_email is not null and guest_name is not null and guest_claimed_at is null and not guest_identity_scrubbed)
  or (user_id is null and guest_email is null and guest_name is null and guest_claimed_at is null and guest_identity_scrubbed)
);

create or replace function public.claim_guest_points()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $azal_claim_guest_points$
declare
  v_uid uuid := auth.uid();
  v_email text := pg_catalog.lower(coalesce(auth.email(), ''));
  v_total integer := 0;
  v_linked integer := 0;
  c record;
begin
  if v_uid is null or v_email = '' then raise exception 'not_signed_in'; end if;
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
   where user_id is null and guest_email = v_email and payment_status <> 'unpaid' and not guest_identity_scrubbed;
  get diagnostics v_linked = row_count;
  return pg_catalog.jsonb_build_object('points_added', v_total, 'orders_linked', v_linked);
end;
$azal_claim_guest_points$;

revoke all on function public.claim_guest_points() from public, anon;
grant execute on function public.claim_guest_points() to authenticated;

commit;
