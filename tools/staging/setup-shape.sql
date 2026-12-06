-- Setup-layer shape, READ-ONLY (Request #57 parity sweep, Claude, 2026-12-06). Run the same file on staging and on
-- production and compare the two outputs line by line. It prints shape, not data: no orders, no members, no
-- setting values (only a short fingerprint), and personal addresses are masked; the restaurant's own
-- @azalrestaurant.com addresses are shown because they are company accounts.
\set ON_ERROR_STOP 1
begin read only;
select '1 staff accounts' as section,
       case when lower(u.email) like '%@azalrestaurant.com' then lower(u.email) else '***@' || split_part(lower(u.email), '@', 2) end as account,
       (u.email_confirmed_at is not null) as confirmed,
       coalesce((select string_agg(r.role, ',' order by r.role) from public.user_roles r where r.user_id = u.id), '-') as roles,
       coalesce((select string_agg(s.branch_slug, ',' order by s.branch_slug) from public.staff_branch_access s where s.user_id = u.id), '-') as branches,
       coalesce((select m.status from public.memberships m where m.user_id = u.id), 'none') as membership
from auth.users u
where exists (select 1 from public.user_roles r where r.user_id = u.id)
   or lower(u.email) like '%@azalrestaurant.com'
order by 2;

select '2 counts' as section, 'auth users' as item, count(*)::text as value from auth.users
union all select '2 counts', 'role ' || role, count(*)::text from public.user_roles group by role
union all select '2 counts', 'branch access ' || branch_slug, count(*)::text from public.staff_branch_access group by branch_slug
order by 2;

select '3 branches' as section, slug, active, timezone, tax_rate_bps, city,
       (name_en <> '') as has_name_en, (name_ar <> '') as has_name_ar,
       (hst_number <> '') as has_hst, (address_line <> '') as has_address, (public_phone <> '') as has_phone
from public.branches order by slug;

select '4 app_settings' as section, key, left(md5(value), 8) as fingerprint from public.app_settings order by key;

select '5 reservation_settings' as section, branch_slug, seats, dwell_minutes, step_minutes, max_party,
       min_lead_minutes, window_days, booking_enabled, (notify_email is not null) as has_notify
from public.reservation_settings order by branch_slug;

select '6 order_notification_settings' as section, branch_slug, sender_enabled, (notify_email is not null) as has_notify
from public.order_notification_settings order by branch_slug;

select '7 pending team invites' as section, role, count(*) as invites
from public.admin_team_invites where accepted_at is null and revoked_at is null and expires_at > now()
group by role order by role;
rollback;
