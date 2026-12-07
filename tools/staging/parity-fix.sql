-- STAGING ONLY (Request #57 parity sweep, Claude, 2026-12-06). Brings staging's setup layer to production's shape
-- where the difference is a missing fixture, from the two setup-shape.sql outputs filed under #57/#58:
--   * info@ (the owner's admin account) has branch access to ottawa on production, none on staging;
--   * reservation_settings.booking_enabled is true on production, false on staging.
-- Left alone by design: payments_mode (production "test", staging "stripe_test"), real people's accounts, counts.
-- Idempotent. Run by the "Staging migrations" workflow, action parity-fix, after it refuses the production project.
\set ON_ERROR_STOP 1
begin;
insert into public.staff_branch_access (user_id, branch_slug)
select u.id, 'ottawa' from auth.users u
where lower(u.email) = 'info@azalrestaurant.com' and exists (select 1 from public.branches b where b.slug = 'ottawa')
on conflict do nothing;
update public.reservation_settings set booking_enabled = true, updated_at = now()
where branch_slug = 'ottawa' and booking_enabled is distinct from true;
commit;
