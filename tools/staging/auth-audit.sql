-- READ-ONLY (Request #57, Claude, 2026-12-06; info@ added 2026-12-07): auth events for the staging kitchen account
-- (order@) and the owner's Management account (info@) since 2026-12-05.
-- Prints only the action, the time and who did it (company addresses shown, others masked). No tokens, no IPs.
\set ON_ERROR_STOP 1
begin read only;
select a.created_at at time zone 'America/Toronto' as toronto_time,
       a.payload->>'action' as action,
       case when lower(coalesce(a.payload->>'actor_username', '')) like '%@azalrestaurant.com' then lower(a.payload->>'actor_username')
            when coalesce(a.payload->>'actor_username', '') = '' then '-'
            else '***@' || split_part(lower(a.payload->>'actor_username'), '@', 2) end as actor,
       a.payload->'traits'->>'provider' as provider
from auth.audit_log_entries a
where a.created_at >= '2026-12-05 00:00+00'
  and (lower(a.payload->>'actor_username') in ('order@azalrestaurant.com','info@azalrestaurant.com')
       or lower(a.payload->'traits'->>'user_email') in ('order@azalrestaurant.com','info@azalrestaurant.com')
       or a.payload->>'actor_id' = any(select id::text from auth.users where lower(email) in ('order@azalrestaurant.com','info@azalrestaurant.com'))
       or a.payload->'traits'->>'user_id' = any(select id::text from auth.users where lower(email) in ('order@azalrestaurant.com','info@azalrestaurant.com')))
order by a.created_at;
select lower(email) as account, updated_at at time zone 'America/Toronto' as user_updated, last_sign_in_at at time zone 'America/Toronto' as last_sign_in,
       recovery_sent_at at time zone 'America/Toronto' as recovery_sent
from auth.users where lower(email) in ('order@azalrestaurant.com','info@azalrestaurant.com')
union all select 'info@ missing', null, null, null where not exists (select 1 from auth.users where lower(email) = 'info@azalrestaurant.com');
rollback;
