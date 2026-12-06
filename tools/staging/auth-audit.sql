-- READ-ONLY (Request #57, Claude, 2026-12-06): what changed the staging kitchen account (order@) today.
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
where a.created_at >= '2026-12-06 10:00+00'
  and (lower(a.payload->>'actor_username') = 'order@azalrestaurant.com'
       or lower(a.payload->'traits'->>'user_email') = 'order@azalrestaurant.com'
       or a.payload->>'actor_id' = (select id::text from auth.users where lower(email) = 'order@azalrestaurant.com')
       or a.payload->'traits'->>'user_id' = (select id::text from auth.users where lower(email) = 'order@azalrestaurant.com'))
order by a.created_at;
select updated_at at time zone 'America/Toronto' as user_updated, last_sign_in_at at time zone 'America/Toronto' as last_sign_in,
       recovery_sent_at at time zone 'America/Toronto' as recovery_sent
from auth.users where lower(email) = 'order@azalrestaurant.com';
rollback;
