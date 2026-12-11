-- Align production's functions with azal-staging (no table changes).
-- 1. azal_admin_menu_set_active: fixes a production bug. Its audit insert names 6 columns but gives 5 values,
--    so retiring or restoring a menu item fails with an error. Staging's version is correct.
-- 2. Five kitchen wrappers (azal_branch_pause_orders, azal_kitchen_propose_removal, azal_kitchen_set_ready_by,
--    staff_update_order x2): production uses $1/$2, staging uses parameter names. Same behaviour.
-- 3. 45 functions whose code is identical but whose text differs (production's copies carry runaway
--    indentation and some older comments). Re-created from staging's text; code unchanged (checked by hash).
-- CREATE OR REPLACE keeps each function's grants and owner. On staging every statement is a no-op.

set check_function_bodies = off;

CREATE OR REPLACE FUNCTION public.azal_admin_menu_set_active(p_item uuid, p_active boolean)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if auth.uid() is null or not public.azal_is_admin() then raise exception 'not_allowed' using errcode = '42501'; end if;
  if p_active is null then raise exception 'invalid_state'; end if;
  update public.menu_items set active = p_active, updated_at = pg_catalog.now() where id = p_item;
  if not found then raise exception 'unknown_item'; end if;
  insert into public.admin_audit_log(actor_user_id, action, target_type, target_id, metadata)
  values (auth.uid(), case when p_active then 'menu_item_restored' else 'menu_item_retired' end, 'menu_item', p_item::text,
          '{}'::jsonb);
  return pg_catalog.jsonb_build_object('menu_item_id', p_item, 'active', p_active);
end;
$function$;

CREATE OR REPLACE FUNCTION public.azal_branch_pause_orders(p_branch_slug text, p_minutes integer, p_reason text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if public.azal_kitchen_admin_only(p_branch_slug) then raise exception 'not_kitchen' using errcode = '42501'; end if;
  return public.azal_branch_pause_orders__core(p_branch_slug, p_minutes, p_reason);
end;
$function$;

CREATE OR REPLACE FUNCTION public.azal_kitchen_propose_removal(p_order uuid, p_item_ids uuid[], p_prep_minutes integer DEFAULT 20)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if public.azal_kitchen_admin_only((select o.branch_slug from public.orders o where o.id = p_order)) then
    raise exception 'not_kitchen' using errcode = '42501';
  end if;
  return public.azal_kitchen_propose_removal__core(p_order, p_item_ids, p_prep_minutes);
end;
$function$;

CREATE OR REPLACE FUNCTION public.azal_kitchen_set_ready_by(p_order uuid, p_minutes integer)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if public.azal_kitchen_admin_only((select o.branch_slug from public.orders o where o.id = p_order)) then
    raise exception 'not_kitchen' using errcode = '42501';
  end if;
  return public.azal_kitchen_set_ready_by__core(p_order, p_minutes);
end;
$function$;

CREATE OR REPLACE FUNCTION public.staff_update_order(p_order uuid, p_action text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if public.azal_kitchen_admin_only((select o.branch_slug from public.orders o where o.id = p_order)) then
    raise exception 'not_kitchen' using errcode = '42501';
  end if;
  return public.staff_update_order__core(p_order, p_action);
end;
$function$;

CREATE OR REPLACE FUNCTION public.staff_update_order(p_order uuid, p_action text, p_reason text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if public.azal_kitchen_admin_only((select o.branch_slug from public.orders o where o.id = p_order)) then
    raise exception 'not_kitchen' using errcode = '42501';
  end if;
  return public.staff_update_order__core(p_order, p_action, p_reason);
end;
$function$;

-- ----- text-only re-creations -----
CREATE OR REPLACE FUNCTION public.azal_admin_anonymize_customer_server(p_actor_id uuid, p_user_id uuid, p_reason text, p_email_to_scrub text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_member bigint;
  v_anonymized_at timestamptz;
  v_replacement text;
  v_claims_scrubbed bigint := 0;
  v_outbox_scrubbed bigint := 0;
begin
  if p_actor_id is null or not exists(
    select 1 from public.user_roles r where r.user_id=p_actor_id and r.role='admin'
  ) then raise exception 'not_admin' using errcode='42501'; end if;
  if p_user_id is null or pg_catalog.btrim(coalesce(p_reason,''))='' then raise exception 'reason_required'; end if;
  if p_email_to_scrub is null or pg_catalog.btrim(p_email_to_scrub)='' then raise exception 'email_required'; end if;

  v_replacement := 'removed+'||pg_catalog.replace(p_user_id::text,'-','')||'@example.invalid';
  select p.member_number,p.anonymized_at into v_member,v_anonymized_at
    from public.profiles p where p.id=p_user_id for update;
  if not found then raise exception 'customer_not_found'; end if;

  -- Never anonymize a team or branch Orders identity. This check is inside the
  -- service-role transaction as well as the Edge Function preflight.
  if exists(select 1 from public.user_roles r where r.user_id=p_user_id and r.role in ('admin','staff','manager'))
     or exists(select 1 from public.branch_orders_accounts a where a.auth_user_id=p_user_id) then
    raise exception 'not_customer_account';
  end if;

  -- Repeating a request after a committed transaction / lost HTTP response is safe:
  -- every scrub below is idempotent and an existing audit event is not duplicated.
  update auth.users
     set email=v_replacement, phone=null, raw_user_meta_data='{}'::jsonb
   where id=p_user_id;
  update auth.identities
     set provider_id='removed-'||pg_catalog.replace(p_user_id::text,'-',''),
         identity_data=pg_catalog.jsonb_build_object('sub',p_user_id::text,'email',v_replacement),
         updated_at=pg_catalog.now()
   where user_id=p_user_id;

  update public.profiles
     set display_name=null, phone=null,
         anonymized_at=coalesce(anonymized_at,pg_catalog.now()),
         member_number_retired=true
   where id=p_user_id;
  update public.memberships set status='suspended' where user_id=p_user_id;

  -- Preserve the points claim and ledger, but remove the original guest email
  -- whether the claim is still pending, already claimed, or linked to this user.
  update public.points_claims
     set guest_email=v_replacement
   where claimed_by=p_user_id
      or order_id in (select o.id from public.orders o where o.user_id=p_user_id)
      or pg_catalog.lower(guest_email)=pg_catalog.lower(p_email_to_scrub);
  get diagnostics v_claims_scrubbed = row_count;

  -- Scrub outbox rows BEFORE clearing order.guest_email so guest orders (user_id IS NULL)
  -- are still found by the original email. Keep unrelated restaurant routing addresses.
  update public.order_outbox ob
     set to_email=case
           when pg_catalog.lower(coalesce(ob.to_email,''))=pg_catalog.lower(p_email_to_scrub)
             then null else ob.to_email end,
         payload=coalesce(ob.payload,'{}'::jsonb) -
           array['customer','contact','customer_note','customer_name','guest_name','guest_email','customer_email',
                 'customer_phone','contact_phone','phone','email']::text[]
   where ob.order_id in (
           select o.id from public.orders o
            where o.user_id=p_user_id
               or pg_catalog.lower(coalesce(o.guest_email,''))=pg_catalog.lower(p_email_to_scrub)
         )
      or pg_catalog.lower(coalesce(ob.to_email,''))=pg_catalog.lower(p_email_to_scrub)
      or pg_catalog.lower(coalesce(ob.payload->>'guest_email',''))=pg_catalog.lower(p_email_to_scrub)
      or pg_catalog.lower(coalesce(ob.payload->>'customer_email',''))=pg_catalog.lower(p_email_to_scrub);
  get diagnostics v_outbox_scrubbed = row_count;

  -- Include both member orders and guest orders created with the same Auth email.
  -- Keep order IDs, item snapshots and financial/tax fields intact.
  update public.orders
     set contact_phone=null, guest_name=null, guest_email=null, customer_note=null,
         guest_identity_scrubbed=(user_id is null)
   where user_id=p_user_id
      or pg_catalog.lower(coalesce(guest_email,''))=pg_catalog.lower(p_email_to_scrub);

  if v_anonymized_at is null then
    insert into public.admin_audit_log(actor_user_id,action,target_type,target_id,reason,metadata)
    values(p_actor_id,'customer_anonymized','customer',p_user_id::text,pg_catalog.btrim(p_reason),
           pg_catalog.jsonb_build_object(
             'member_number_retired',true,'auth_email_replaced',true,
             'claims_scrubbed',v_claims_scrubbed,'outbox_scrubbed',v_outbox_scrubbed
           ));
  end if;

  return pg_catalog.jsonb_build_object(
    'status',case when v_anonymized_at is null then 'anonymized' else 'already_anonymized' end,
    'user_id',p_user_id,'claims_scrubbed',v_claims_scrubbed,'outbox_scrubbed',v_outbox_scrubbed
  );
end;
$function$;

CREATE OR REPLACE FUNCTION public.azal_admin_audit_recent(p_limit integer DEFAULT 50)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_rows jsonb;
begin
  if auth.uid() is null or not public.azal_is_admin() then raise exception 'not_admin' using errcode='42501'; end if;
  select coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
    'id',x.id,'action',x.action,'target_type',x.target_type,'target_id',x.target_id,
    'branch_slug',x.branch_slug,'reason',x.reason,'created_at',x.created_at,
    'actor_name',coalesce(p.display_name,'Admin')
  ) order by x.id desc),'[]'::jsonb)
  into v_rows
  from (
    select * from public.admin_audit_log order by id desc
    limit greatest(1,least(coalesce(p_limit,50),100))
  ) x
  left join public.profiles p on p.id=x.actor_user_id;
  return v_rows;
end;
$function$;

CREATE OR REPLACE FUNCTION public.azal_admin_check_key(p_key text)
 RETURNS void
 LANGUAGE plpgsql
 IMMUTABLE
 SET search_path TO ''
AS $function$
begin
  if p_key is null or p_key !~ '^[A-Za-z0-9_-]{16,128}$' then raise exception 'invalid_request_key'; end if;
end;
$function$;

CREATE OR REPLACE FUNCTION public.azal_admin_clean_reason(p_reason text)
 RETURNS text
 LANGUAGE plpgsql
 IMMUTABLE
 SET search_path TO ''
AS $function$
declare v text;
begin
  v := pg_catalog.btrim(p_reason, U&'\0009\000A\000B\000C\000D\0020\0085\00A0\1680\2000\2001\2002\2003\2004\2005\2006\2007\2008\2009\200A\2028\2029\202F\205F\3000\FEFF');
  if v is null or v = '' then raise exception 'reason_required'; end if;
  if pg_catalog.char_length(v) > 500 then raise exception 'reason_too_long'; end if;
  return v;
end;
$function$;

CREATE OR REPLACE FUNCTION public.azal_admin_customer_contact(p_user_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_contact jsonb;
begin
  if auth.uid() is null or not public.azal_is_admin() then raise exception 'not_admin' using errcode='42501'; end if;
  select pg_catalog.jsonb_build_object(
    'user_id',p.id,'display_name',p.display_name,'phone',p.phone,
    'member_number',p.member_number,'email',u.email
  ) into v_contact
  from public.profiles p join auth.users u on u.id=p.id
  where p.id=p_user_id and p.anonymized_at is null and not p.member_number_retired
    and not exists(select 1 from public.user_roles r where r.user_id=p.id and r.role in ('admin','staff','manager'));
  return v_contact;
end;
$function$;

CREATE OR REPLACE FUNCTION public.azal_admin_customer_directory_page(p_search text DEFAULT NULL::text, p_limit integer DEFAULT 50, p_offset integer DEFAULT 0)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_term text := pg_catalog.lower(pg_catalog.btrim(coalesce(p_search, '')));
  v_limit integer := greatest(1, least(coalesce(p_limit, 50), 100));
  v_offset integer := greatest(0, least(coalesce(p_offset, 0), 100000));
  v_total bigint;
  v_rows jsonb;
begin
  if auth.uid() is null or not public.azal_is_admin() then
    raise exception 'not_admin' using errcode = '42501';
  end if;

  with filtered as (
    select p.id as user_id, p.display_name, p.phone, u.email::text as email,
           p.member_number, p.created_at, m.status as membership_status, m.joined_at
    from public.profiles p
    join auth.users u on u.id = p.id
    left join public.memberships m on m.user_id = p.id
    where p.anonymized_at is null
      and not p.member_number_retired
      and not exists (
        select 1 from public.user_roles r
        where r.user_id = p.id and r.role in ('admin','staff','manager')
      )
      and (
        v_term = ''
        or pg_catalog.strpos(pg_catalog.lower(coalesce(p.display_name,'')), v_term) > 0
        or pg_catalog.strpos(pg_catalog.lower(coalesce(p.phone,'')), v_term) > 0
        or pg_catalog.strpos(pg_catalog.lower(coalesce(u.email,'')), v_term) > 0
        or pg_catalog.strpos(coalesce(p.member_number::text,''), v_term) > 0
      )
  ),
  page as (
    select * from filtered
    order by created_at desc, user_id desc
    limit v_limit offset v_offset
  ),
  enriched as (
    select page.*,
      coalesce((select pg_catalog.sum(l.delta_points)::bigint
                from public.points_ledger l where l.user_id = page.user_id), 0) as balance
    from page
  )
  select (select count(*) from filtered),
         coalesce((select pg_catalog.jsonb_agg(pg_catalog.to_jsonb(enriched)) from enriched), '[]'::jsonb)
    into v_total, v_rows;

  return pg_catalog.jsonb_build_object('total', v_total, 'rows', v_rows, 'limit', v_limit, 'offset', v_offset);
end;
$function$;

CREATE OR REPLACE FUNCTION public.azal_admin_link_orders_account(p_branch_slug text, p_user_id uuid, p_email text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if auth.uid() is null or not public.azal_is_admin() then raise exception 'not_admin' using errcode='42501'; end if;
  if not exists(select 1 from public.branches b where b.slug=p_branch_slug and b.active) then raise exception 'invalid_branch'; end if;
  if not exists(select 1 from auth.users u where u.id=p_user_id and pg_catalog.lower(u.email)=pg_catalog.lower(p_email)) then raise exception 'orders_auth_identity_mismatch'; end if;
  if exists(select 1 from public.branch_orders_accounts where branch_slug=p_branch_slug or auth_user_id=p_user_id) then raise exception 'orders_account_exists'; end if;
  insert into public.user_roles(user_id,role) values(p_user_id,'staff') on conflict do nothing;
  insert into public.staff_branch_access(user_id,branch_slug) values(p_user_id,p_branch_slug) on conflict do nothing;
  insert into public.branch_orders_accounts(branch_slug,auth_user_id,login_email) values(p_branch_slug,p_user_id,pg_catalog.lower(p_email));
  insert into public.admin_audit_log(actor_user_id,action,target_type,target_id,branch_slug,reason,metadata)
  values(auth.uid(),'orders_account_provisioned','branch',p_branch_slug,p_branch_slug,'Branch Orders identity provisioned',
         pg_catalog.jsonb_build_object('auth_user_id',p_user_id));
  return pg_catalog.jsonb_build_object('status','linked','branch_slug',p_branch_slug,'user_id',p_user_id,'email',pg_catalog.lower(p_email));
end;
$function$;

CREATE OR REPLACE FUNCTION public.azal_admin_order_cancel(p_order uuid, p_reason text, p_key text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_o public.orders;
  v_reason text;
  v_prior jsonb;
  v_effects jsonb := '{}'::jsonb;
  v_result jsonb;
begin
  if auth.uid() is null or not public.azal_is_admin() then raise exception 'not_allowed' using errcode = '42501'; end if;
  perform public.azal_admin_check_key(p_key);
  v_reason := public.azal_admin_clean_reason(p_reason);
  select * into v_o from public.orders where id = p_order for update;
  if not found then raise exception 'order_not_found'; end if;
  v_prior := public.azal_admin_prior_outcome('order_cancelled', p_order::text, p_key);
  if v_prior is not null then return v_prior || '{"duplicate": true}'::jsonb; end if;
  if v_o.fulfilment_status = 'cancelled' then raise exception 'already_cancelled'; end if;
  if v_o.fulfilment_status = 'handed_over' then raise exception 'handed_over'; end if;

  if v_o.payment_status = 'paid' then v_effects := public.azal_admin_refund_effects(p_order, v_reason); end if;
  update public.orders set fulfilment_status = 'cancelled', cancel_reason = v_reason, updated_at = pg_catalog.now()
   where id = p_order;
  update public.points_claims set status = 'voided' where order_id = p_order and status = 'pending';
  insert into public.order_events (order_id, actor_user_id, event_type, from_status, to_status, details)
  values (p_order, auth.uid(), 'admin_cancel', v_o.fulfilment_status, 'cancelled',
          pg_catalog.jsonb_build_object('reason', v_reason) || v_effects);

  select pg_catalog.jsonb_build_object('order_id', p_order, 'order_code', v_o.order_code,
    'fulfilment_status', 'cancelled', 'payment_status', o.payment_status, 'duplicate', false) || v_effects
    into v_result from public.orders o where o.id = p_order;
  insert into public.admin_audit_log(actor_user_id, action, target_type, target_id, branch_slug, metadata)
  values (auth.uid(), 'order_cancelled', 'order', p_order::text, v_o.branch_slug,
          pg_catalog.jsonb_build_object('request_key', p_key, 'reason', v_reason, 'from_status', v_o.fulfilment_status,
            'payment_before', v_o.payment_status, 'result', v_result));
  return v_result;
end;
$function$;

CREATE OR REPLACE FUNCTION public.azal_admin_orders_password_audit(p_branch_slug text, p_phase text, p_reason text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if auth.uid() is null or not public.azal_is_admin() then raise exception 'not_admin' using errcode='42501'; end if;
  if p_phase not in ('requested','completed','failed') or pg_catalog.btrim(coalesce(p_reason,''))='' then raise exception 'invalid_audit'; end if;
  if not exists(select 1 from public.branch_orders_accounts where branch_slug=p_branch_slug) then raise exception 'orders_account_not_found'; end if;
  insert into public.admin_audit_log(actor_user_id,action,target_type,target_id,branch_slug,reason)
  values(auth.uid(),'orders_password_reset_'||p_phase,'branch',p_branch_slug,p_branch_slug,pg_catalog.btrim(p_reason));
end;
$function$;

CREATE OR REPLACE FUNCTION public.azal_admin_points_adjust(p_user uuid, p_delta integer, p_category text, p_note text, p_key text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_note text;
  v_before integer;
  v_prior public.points_ledger;
  v_id bigint;
  v_result jsonb;
begin
  if auth.uid() is null or not public.azal_is_admin() then raise exception 'not_allowed' using errcode = '42501'; end if;
  perform public.azal_admin_check_key(p_key);
  if p_delta is null or p_delta = 0 or p_delta < -100000 or p_delta > 100000 then raise exception 'invalid_delta'; end if;
  if p_category is null or p_category not in ('goodwill', 'correction', 'missed_points', 'other') then raise exception 'invalid_category'; end if;
  v_note := public.azal_admin_clean_reason(p_note);
  -- One adjustment at a time per member, so the balance check below cannot race another adjustment or a redeem.
  perform 1 from public.profiles where id = p_user for update;
  if not found then raise exception 'unknown_customer'; end if;

  select * into v_prior from public.points_ledger where event_key = 'adjust:' || p_key;
  if found then
    if v_prior.user_id <> p_user or v_prior.delta_points <> p_delta then raise exception 'request_key_reused'; end if;
    return pg_catalog.jsonb_build_object('entry_id', v_prior.id, 'user_id', p_user, 'delta', p_delta,
      'balance', public.azal_points_balance(p_user), 'duplicate', true);
  end if;

  v_before := public.azal_points_balance(p_user);
  if v_before + p_delta < 0 then raise exception 'points_insufficient'; end if;
  insert into public.points_ledger (user_id, order_id, event_key, entry_type, delta_points, reason)
  values (p_user, null, 'adjust:' || p_key, 'adjustment', p_delta, p_category)
  returning id into v_id;
  v_result := pg_catalog.jsonb_build_object('entry_id', v_id, 'user_id', p_user, 'delta', p_delta,
    'balance', v_before + p_delta, 'duplicate', false);
  insert into public.admin_audit_log(actor_user_id, action, target_type, target_id, metadata)
  values (auth.uid(), 'points_adjusted', 'customer', p_user::text,
          pg_catalog.jsonb_build_object('request_key', p_key, 'delta', p_delta, 'category', p_category, 'note', v_note,
            'balance_before', v_before, 'balance_after', v_before + p_delta));
  return v_result;
end;
$function$;

CREATE OR REPLACE FUNCTION public.azal_admin_prior_outcome(p_action text, p_target text, p_key text)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select a.metadata -> 'result'
  from public.admin_audit_log a
  where a.metadata ->> 'request_key' = p_key and a.action = p_action and a.target_id = p_target
  order by a.id limit 1;
$function$;

CREATE OR REPLACE FUNCTION public.azal_admin_team_assign(p_email text, p_display_name text, p_role text, p_branch_slugs text[], p_reason text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_uid uuid; v_confirmed timestamptz; v_email text := pg_catalog.lower(pg_catalog.btrim(coalesce(p_email,'')));
  v_name text := pg_catalog.btrim(coalesce(p_display_name,''));
  v_branches text[] := coalesce(p_branch_slugs, array[]::text[]);
  v_invite uuid;
  v_branch text;
begin
  if auth.uid() is null or not public.azal_is_admin() then raise exception 'not_admin' using errcode='42501'; end if;
  if v_email !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' or pg_catalog.char_length(v_email)>254 then raise exception 'invalid_email'; end if;
  if v_name='' or pg_catalog.char_length(v_name)>80 then raise exception 'invalid_name'; end if;
  if p_role is null or p_role not in ('admin','manager','staff') then raise exception 'invalid_role'; end if;
  if p_role='admin' then raise exception 'admin_role_reserved'; end if;
  if p_role in ('manager','staff') and cardinality(v_branches)=0 then raise exception 'branch_required'; end if;
  foreach v_branch in array v_branches loop
    if not exists(select 1 from public.branches b where b.slug=v_branch and b.active) then raise exception 'invalid_branch'; end if;
  end loop;

  select u.id,u.email_confirmed_at into v_uid,v_confirmed
  from auth.users u where pg_catalog.lower(u.email)=v_email limit 1;

  if v_uid is null or v_confirmed is null then
    if p_role='admin' then raise exception 'new_admin_requires_existing_verified_account'; end if;
    insert into public.admin_team_invites(email,display_name,role,branch_slugs,created_by)
    values(v_email,v_name,p_role,v_branches,auth.uid())
    on conflict (lower(email)) where accepted_at is null and revoked_at is null
    do update set display_name=excluded.display_name,role=excluded.role,branch_slugs=excluded.branch_slugs,
                  created_by=excluded.created_by,created_at=pg_catalog.now(),expires_at=pg_catalog.now()+interval '30 days'
    returning id into v_invite;
    insert into public.admin_audit_log(actor_user_id,action,target_type,target_id,reason,metadata)
    values(auth.uid(),'team_invite_recorded','email',v_email,coalesce(nullif(pg_catalog.btrim(p_reason),''),'Team access prepared; no email sent'),
           pg_catalog.jsonb_build_object('role',p_role,'branches',v_branches));
    return pg_catalog.jsonb_build_object('status','pending_account','invite_id',v_invite);
  end if;

  if exists(select 1 from public.profiles p where p.id=v_uid and p.anonymized_at is not null) then raise exception 'account_anonymized'; end if;
  if exists(select 1 from public.user_roles r where r.user_id=v_uid and r.role='admin') and p_role<>'admin' then
    raise exception 'admin_cannot_be_demoted';
  end if;
  if exists(select 1 from public.branch_orders_accounts oa where oa.auth_user_id=v_uid) then raise exception 'orders_account_managed_separately'; end if;

  delete from public.user_roles where user_id=v_uid and role in ('staff','manager');
  delete from public.staff_branch_access where user_id=v_uid;
  insert into public.user_roles(user_id,role) values(v_uid,p_role) on conflict do nothing;
  if p_role in ('manager','staff') then
    insert into public.staff_branch_access(user_id,branch_slug)
    select v_uid,branch_slug from pg_catalog.unnest(v_branches) as branches(branch_slug) on conflict do nothing;
  end if;
  update public.profiles set display_name=v_name where id=v_uid;
  insert into public.admin_audit_log(actor_user_id,action,target_type,target_id,reason,metadata)
  values(auth.uid(),'team_access_granted','user',v_uid::text,coalesce(nullif(pg_catalog.btrim(p_reason),''),'Team access granted by Admin'),
         pg_catalog.jsonb_build_object('role',p_role,'branches',v_branches));
  return pg_catalog.jsonb_build_object('status','assigned','user_id',v_uid);
end;
$function$;

CREATE OR REPLACE FUNCTION public.azal_admin_team_invite_revoke(p_invite_id uuid, p_reason text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_email text;
begin
  if auth.uid() is null or not public.azal_is_admin() then raise exception 'not_admin' using errcode='42501'; end if;
  if p_invite_id is null or pg_catalog.btrim(coalesce(p_reason,''))='' then raise exception 'reason_required'; end if;
  update public.admin_team_invites
     set revoked_at=pg_catalog.now()
   where id=p_invite_id and accepted_at is null and revoked_at is null and expires_at>pg_catalog.now()
   returning email into v_email;
  if v_email is null then raise exception 'pending_invite_not_found'; end if;
  insert into public.admin_audit_log(actor_user_id,action,target_type,target_id,reason)
  values(auth.uid(),'team_invite_revoked','invite',p_invite_id::text,pg_catalog.btrim(p_reason));
  return pg_catalog.jsonb_build_object('status','revoked','invite_id',p_invite_id);
end;
$function$;

CREATE OR REPLACE FUNCTION public.azal_admin_team_list()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_members jsonb; v_invites jsonb; v_branches jsonb; v_orders jsonb;
begin
  if auth.uid() is null or not public.azal_is_admin() then
    raise exception 'not_admin' using errcode = '42501';
  end if;
  select coalesce(pg_catalog.jsonb_agg(x.member order by x.email), '[]'::jsonb)
    into v_members
  from (
    select u.email,
      pg_catalog.jsonb_build_object(
        'user_id', p.id, 'name', coalesce(p.display_name, u.email), 'email', u.email,
        'roles', (select pg_catalog.jsonb_agg(r.role order by r.role) from public.user_roles r where r.user_id=p.id and r.role in ('admin','manager','staff')),
        'branches', (select coalesce(pg_catalog.jsonb_agg(a.branch_slug order by a.branch_slug),'[]'::jsonb) from public.staff_branch_access a where a.user_id=p.id),
        'last_sign_in_at', u.last_sign_in_at,
        'is_orders_account', exists(select 1 from public.branch_orders_accounts oa where oa.auth_user_id=p.id)
      ) as member
    from public.profiles p join auth.users u on u.id=p.id
    where exists(select 1 from public.user_roles r where r.user_id=p.id and r.role in ('admin','manager','staff'))
      and not exists(select 1 from public.branch_orders_accounts oa where oa.auth_user_id=p.id)
  ) x;
  select coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
    'id',i.id,'email',i.email,'name',i.display_name,'role',i.role,'branches',i.branch_slugs,'expires_at',i.expires_at
  ) order by i.created_at desc),'[]'::jsonb)
    into v_invites
  from public.admin_team_invites i
  where i.accepted_at is null and i.revoked_at is null and i.expires_at > pg_catalog.now();
  select coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('slug',b.slug,'name',b.name_en) order by b.name_en),'[]'::jsonb)
    into v_branches from public.branches b where b.active;
  select coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('branch_slug',o.branch_slug,'email',o.login_email,'user_id',o.auth_user_id) order by o.branch_slug),'[]'::jsonb)
    into v_orders from public.branch_orders_accounts o;
  return pg_catalog.jsonb_build_object('members',v_members,'invites',v_invites,'branches',v_branches,'orders_accounts',v_orders);
end;
$function$;

CREATE OR REPLACE FUNCTION public.azal_admin_team_remove(p_user_id uuid, p_reason text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_roles text[];
begin
  if auth.uid() is null or not public.azal_is_admin() then raise exception 'not_admin' using errcode='42501'; end if;
  if p_user_id is null or pg_catalog.btrim(coalesce(p_reason,''))='' then raise exception 'reason_required'; end if;
  if p_user_id=auth.uid() then raise exception 'root_admin_protected'; end if;
  if exists(select 1 from public.user_roles r where r.user_id=p_user_id and r.role='admin') then raise exception 'admin_role_protected'; end if;
  if exists(select 1 from public.branch_orders_accounts oa where oa.auth_user_id=p_user_id) then raise exception 'orders_account_managed_separately'; end if;
  select pg_catalog.array_agg(r.role) into v_roles from public.user_roles r where r.user_id=p_user_id and r.role in ('manager','staff');
  if v_roles is null then raise exception 'team_member_not_found'; end if;
  delete from public.user_roles where user_id=p_user_id and role in ('manager','staff');
  delete from public.staff_branch_access where user_id=p_user_id;
  insert into public.admin_audit_log(actor_user_id,action,target_type,target_id,reason,metadata)
  values(auth.uid(),'team_access_revoked','user',p_user_id::text,pg_catalog.btrim(p_reason),pg_catalog.jsonb_build_object('removed_roles',v_roles));
  return pg_catalog.jsonb_build_object('status','revoked','user_id',p_user_id);
end;
$function$;

CREATE OR REPLACE FUNCTION public.azal_apply_team_invite()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_invite public.admin_team_invites%rowtype; v_branch text;
begin
  if new.email is null or new.email_confirmed_at is null then return new; end if;
  insert into public.profiles(id) values(new.id) on conflict (id) do nothing;
  select * into v_invite from public.admin_team_invites i
   where pg_catalog.lower(i.email)=pg_catalog.lower(new.email)
     and i.accepted_at is null and i.revoked_at is null and i.expires_at>pg_catalog.now()
   order by i.created_at desc limit 1 for update;
  if not found then return new; end if;
  if exists(select 1 from public.profiles p where p.id=new.id and p.anonymized_at is not null) then return new; end if;
  update public.profiles set display_name=v_invite.display_name where id=new.id;
  delete from public.user_roles where user_id=new.id and role in ('staff','manager');
  delete from public.staff_branch_access where user_id=new.id;
  insert into public.user_roles(user_id,role) values(new.id,v_invite.role) on conflict do nothing;
  foreach v_branch in array v_invite.branch_slugs loop
    if exists(select 1 from public.branches b where b.slug=v_branch and b.active) then
      insert into public.staff_branch_access(user_id,branch_slug) values(new.id,v_branch) on conflict do nothing;
    end if;
  end loop;
  update public.admin_team_invites set accepted_user_id=new.id,accepted_at=pg_catalog.now() where id=v_invite.id;
  insert into public.admin_audit_log(actor_user_id,action,target_type,target_id,reason,metadata)
  values(v_invite.created_by,'team_invite_accepted','user',new.id::text,'Verified account matched pending team invite',
         pg_catalog.jsonb_build_object('role',v_invite.role,'branches',v_invite.branch_slugs));
  return new;
end;
$function$;

CREATE OR REPLACE FUNCTION public.azal_consent_not_staff()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if new.granted and public.azal_is_staff_identity(new.user_id) then raise exception 'not_member' using errcode = '42501'; end if;
  return new;
end;
$function$;

CREATE OR REPLACE FUNCTION public.azal_enqueue_new_order_notification()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_email text;
  v_payload jsonb;
begin
  if new.payment_status <> 'paid' then
    return new;
  end if;
  select s.notify_email into v_email
  from public.order_notification_settings s
  where s.branch_slug = new.branch_slug;

  select pg_catalog.jsonb_build_object(
    'event_type', 'NEW_ORDER',
    'order_id', o.id::text,
    'order_number', pg_catalog.upper(pg_catalog.left(pg_catalog.replace(o.id::text, '-', ''), 8)),
    'branch', pg_catalog.jsonb_build_object('slug', b.slug, 'name', b.name_en),
    'placed_at', o.placed_at,
    'pickup_at', coalesce(o.scheduled_for, o.pickup_slot),
    'items', coalesce((
      select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
        'name', oi.item_name_en_snapshot,
        'quantity', oi.quantity,
        'unit_price_cents', oi.unit_price_cents,
        'line_total_cents', oi.line_total_cents
      ) order by oi.id)
      from public.order_items oi where oi.order_id = o.id
    ), '[]'::jsonb),
    'subtotal_cents', o.subtotal_cents,
    'discount_cents', coalesce(nullif(pg_catalog.to_jsonb(o)->>'discount_cents', '')::integer, 0),
    'tax_cents', o.tax_cents,
    'total_cents', o.total_cents,
    'customer_note', o.customer_note,
    'staff_queue_path', 'staff.html'
  ) into v_payload
  from public.orders o
  join public.branches b on b.slug = o.branch_slug
  where o.id = new.id;

  -- Sender is intentionally hard-disabled in this release. The durable event is visible as blocked,
  -- not delivered, until a separately approved sender/SMTP workstream exists.
  insert into public.order_outbox (order_id, event_type, to_email, payload, status, last_error)
  values (new.id, 'NEW_ORDER', v_email, v_payload, 'blocked',
    case when v_email is null then 'recipient_not_configured' else 'sender_disabled' end)
  on conflict (order_id, event_type) do nothing;

  return new;
end;
$function$;

CREATE OR REPLACE FUNCTION public.azal_guard_redeem_tiers_setting()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
begin
  if new.key = 'redeem_tiers' and new.value <> '10000:1000' then
    raise exception 'invalid_redeem_config';
  end if;
  return new;
end;
$function$;

CREATE OR REPLACE FUNCTION public.azal_is_admin()
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select auth.uid() is not null and exists (
    select 1
    from public.user_roles r
    join auth.users u on u.id = r.user_id
    where r.user_id = auth.uid()
      and r.role = 'admin'
      and pg_catalog.lower(u.email) = 'info@azalrestaurant.com'
  );
$function$;

CREATE OR REPLACE FUNCTION public.azal_is_manager()
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select auth.uid() is not null and exists (
    select 1 from public.user_roles r
    where r.user_id = auth.uid() and r.role = 'manager'
  );
$function$;

CREATE OR REPLACE FUNCTION public.azal_is_staff_identity(p_user uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select p_user is not null and (
    exists (select 1 from public.user_roles r where r.user_id = p_user and r.role in ('admin','staff','manager'))
    or exists (select 1 from public.branch_orders_accounts a where a.auth_user_id = p_user));
$function$;

CREATE OR REPLACE FUNCTION public.azal_manager_can_access(p_branch_slug text)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select auth.uid() is not null and exists (
    select 1
    from public.user_roles r
    join public.staff_branch_access a on a.user_id = r.user_id
    where r.user_id = auth.uid()
      and r.role = 'manager'
      and a.branch_slug = p_branch_slug
  );
$function$;

CREATE OR REPLACE FUNCTION public.azal_membership_not_staff()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if public.azal_is_staff_identity(new.user_id) then return null; end if;
  return new;
end;
$function$;

CREATE OR REPLACE FUNCTION public.azal_offers_not_staff()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if (new.offers_email or new.offers_sms) and public.azal_is_staff_identity(new.id) then
    raise exception 'not_member' using errcode = '42501';
  end if;
  return new;
end;
$function$;

CREATE OR REPLACE FUNCTION public.azal_orders_set_paid_at()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
begin
  if tg_op = 'INSERT' then
    if new.paid_at is not null then
      raise exception 'paid_at_is_server_managed' using errcode='42501';
    end if;
    if new.payment_status in ('paid','refunded') then
      raise exception 'paid_at_requires_payment_transition';
    end if;
    return new;
  end if;

  if old.paid_at is not null and new.paid_at is distinct from old.paid_at then
    raise exception 'paid_at_is_immutable' using errcode='42501';
  end if;
  if old.paid_at is null and new.paid_at is not null then
    raise exception 'paid_at_is_server_managed' using errcode='42501';
  end if;

  if old.payment_status is distinct from 'paid' and new.payment_status='paid' then
    if old.paid_at is not null then
      new.paid_at := old.paid_at;
    else
      select min(pe.received_at) into new.paid_at
      from public.payment_events pe
      where pe.order_id=new.id and pe.event_type='payment_succeeded';
      if new.paid_at is null then
        raise exception 'paid_at_payment_event_required';
      end if;
    end if;
  elsif new.payment_status in ('paid','refunded') and coalesce(new.paid_at,old.paid_at) is null then
    raise exception 'paid_at_required_for_paid_order';
  else
    new.paid_at := coalesce(old.paid_at,new.paid_at);
  end if;
  return new;
end;
$function$;

CREATE OR REPLACE FUNCTION public.azal_phone(p_phone text)
 RETURNS text
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO ''
AS $function$
  select case
    -- ASCII digits, spaces, dots, dashes, brackets and one leading '+' only; anything else is invalid, never stripped.
    when coalesce(p_phone, '') !~ '^\s*\+?[0-9 ().-]+$' then null
    when d ~ '^[0-9]{10}$' then '+1' || d
    when d ~ '^1[0-9]{10}$' then '+' || d
    when coalesce(p_phone, '') ~ '^\s*\+' and d ~ '^[1-9][0-9]{9,14}$' then '+' || d
  end
  from (select pg_catalog.regexp_replace(coalesce(p_phone, ''), '[^0-9]', '', 'g') as d) x
$function$;

CREATE OR REPLACE FUNCTION public.azal_pickup_plan_at(p_branch text, p_now timestamp with time zone)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  -- The same three numbers place_order uses (prep 20 min, 15-minute grid, ASAP on a 5-minute grid).
  c_prep constant interval := interval '20 minutes';
  c_step constant integer := 15;
  v_branch public.branches;
  v_tz text;
  v_today date;
  v_asap timestamptz := pg_catalog.to_timestamp(pg_catalog.ceil(pg_catalog.date_part('epoch', p_now + c_prep) / 300) * 300);
  v_asap_ok boolean := false;
  v_day date; v_use date := null;
  v_slots integer[];
  v_opens timestamptz;
  v_mins integer;
  g timestamptz;
begin
  select * into v_branch from public.branches where slug = p_branch and active;
  if not found then raise exception 'branch_closed_or_unknown'; end if;
  v_tz := v_branch.timezone;
  v_today := (p_now at time zone v_tz)::date;

  -- ASAP is offered only while a window is open (open <= now) and the ready time fits before its last pickup.
  -- (place_order would also accept ASAP before opening by moving it to the first time; the page lists that time instead.)
  select true into v_asap_ok
    from (select * from public.azal_pickup_window(p_branch, v_today - 1)
          union all select * from public.azal_pickup_window(p_branch, v_today)) w
   where w.opens_at <= p_now and v_asap <= w.last_at
   limit 1;
  v_asap_ok := coalesce(v_asap_ok, false) and (v_asap at time zone v_tz)::date = v_today;

  foreach v_day in array array[v_today, v_today + 1] loop
    v_slots := '{}';
    -- Every 15-minute instant of that local day that place_order would accept right now.
    for g in
      select s from pg_catalog.generate_series((v_day::timestamp) at time zone v_tz,
                                               ((v_day + 1)::timestamp) at time zone v_tz - interval '1 second',
                                               interval '15 minutes') s
    loop
      continue when pg_catalog.date_part('epoch', g)::bigint % (c_step * 60) <> 0;   -- place_order: invalid_pickup_time
      continue when g < p_now + c_prep - interval '1 minute';                         -- place_order: too_soon
      continue when v_day = v_today and v_asap_ok and g <= v_asap;                    -- later than ASAP only
      continue when not exists (                                                       -- place_order: closed
        select 1 from (select * from public.azal_pickup_window(p_branch, (g at time zone v_tz)::date - 1)
                       union all select * from public.azal_pickup_window(p_branch, (g at time zone v_tz)::date)) w
         where g >= w.first_at and g <= w.last_at);
      v_mins := (pg_catalog.date_part('hour', g at time zone v_tz) * 60 + pg_catalog.date_part('minute', g at time zone v_tz))::integer;
      v_slots := v_slots || v_mins;
    end loop;
    if v_day = v_today and (v_asap_ok or pg_catalog.cardinality(v_slots) > 0) then v_use := v_day; exit; end if;
    if v_day = v_today + 1 and pg_catalog.cardinality(v_slots) > 0 then v_use := v_day; end if;
  end loop;

  if v_use is null then
    return pg_catalog.jsonb_build_object('status', 'closed', 'day', null, 'date', null, 'asap', null,
      'slots', '[]'::jsonb, 'opens', null, 'tz', v_tz);
  end if;

  select min(w.opens_at) into v_opens from public.azal_pickup_window(p_branch, v_use) w;
  return pg_catalog.jsonb_build_object(
    -- before_open only before today's first opening; after it (ASAP too late, later times still free) it is 'open'.
    'status', case when v_use = v_today + 1 then 'closed_today' when v_asap_ok or p_now >= v_opens then 'open' else 'before_open' end,
    'day', case when v_use = v_today then 'today' else 'tomorrow' end,
    'date', pg_catalog.to_char(v_use, 'YYYY-MM-DD'),
    'asap', case when v_use = v_today and v_asap_ok
                 then (pg_catalog.date_part('hour', v_asap at time zone v_tz) * 60 + pg_catalog.date_part('minute', v_asap at time zone v_tz))::integer end,
    'slots', pg_catalog.to_jsonb(v_slots),
    'opens', case when v_opens is not null
                  then (pg_catalog.date_part('hour', v_opens at time zone v_tz) * 60 + pg_catalog.date_part('minute', v_opens at time zone v_tz))::integer end,
    'tz', v_tz);
end;
$function$;

CREATE OR REPLACE FUNCTION public.azal_pickup_window(p_branch text, p_day date)
 RETURNS TABLE(first_at timestamp with time zone, last_at timestamp with time zone, opens_at timestamp with time zone)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select (p_day + h.opens_local) at time zone b.timezone + interval '20 minutes',
         case when (p_day + h.closes_local) at time zone b.timezone <= (p_day + h.opens_local) at time zone b.timezone
              then (p_day + h.closes_local) at time zone b.timezone + interval '1 day'
              else (p_day + h.closes_local) at time zone b.timezone end - interval '15 minutes',
         (p_day + h.opens_local) at time zone b.timezone
    from public.branches b
    join public.branch_hours h on h.branch_slug = b.slug
   where b.slug = p_branch and b.active
     and h.weekday = pg_catalog.date_part('dow', p_day)::smallint
     and not h.closed;
$function$;

CREATE OR REPLACE FUNCTION public.azal_points_not_staff()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if public.azal_is_staff_identity(new.user_id) then
    if new.entry_type = 'earn' then return null; end if;
    if new.entry_type in ('redeem','adjustment') then raise exception 'not_member' using errcode = '42501'; end if;
  end if;
  return new;
end;
$function$;

CREATE OR REPLACE FUNCTION public.azal_redeem_cents(p_points integer)
 RETURNS integer
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select case
    when p_points is not null
      and p_points > 0
      and p_points % 10000 = 0
      and exists (select 1 from public.azal_redeem_tiers())
    then p_points / 10
    else null
  end
$function$;

CREATE OR REPLACE FUNCTION public.azal_redeem_tiers()
 RETURNS TABLE(points integer, cents integer)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select 10000::integer, 1000::integer
  where exists (
    select 1 from public.app_settings
    where key = 'redeem_tiers' and value = '10000:1000'
  )
$function$;

CREATE OR REPLACE FUNCTION public.azal_reject_admin_audit_mutation()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
begin
  raise exception 'admin_audit_log_is_append_only' using errcode='42501';
end;
$function$;

CREATE OR REPLACE FUNCTION public.azal_retire_on_staff_role()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if tg_table_name = 'user_roles' then
    if new.role in ('admin','staff','manager') then perform public.azal_retire_staff_membership(new.user_id); end if;
  else
    perform public.azal_retire_staff_membership(new.auth_user_id);
  end if;
  return new;
end;
$function$;

CREATE OR REPLACE FUNCTION public.azal_retire_staff_membership(p_user uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
$function$;

CREATE OR REPLACE FUNCTION public.azal_sales_report(p_period text, p_start_date date, p_end_date date, p_branch_slug text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_admin boolean := public.azal_is_admin();
  v_manager boolean := public.azal_is_manager();
  v_from timestamptz;
  v_until timestamptz;
  v_rows jsonb;
  v_totals jsonb;
begin
  if auth.uid() is null or (not v_admin and not v_manager) then
    raise exception 'not_authorized' using errcode='42501';
  end if;
  if p_period is null or p_period not in ('day','month','year')
     or p_start_date is null or p_end_date is null or p_end_date < p_start_date
     or p_end_date > (p_start_date + interval '10 years')::date then
    raise exception 'invalid_report_period';
  end if;
  -- Managers may see all of their assigned branches, or filter to one assigned branch.
  -- A caller-supplied slug is never an authorization boundary.
  if v_manager and p_branch_slug is not null and not public.azal_manager_can_access(p_branch_slug) then
    raise exception 'branch_forbidden' using errcode='42501';
  end if;
  if v_admin and p_branch_slug is not null and not exists (
    select 1 from public.branches b where b.slug=p_branch_slug
  ) then raise exception 'invalid_branch'; end if;

  v_from := p_start_date::timestamp at time zone 'America/Toronto';
  v_until := (p_end_date + 1)::timestamp at time zone 'America/Toronto';

  with scoped as (
    select o.*
    from public.orders o
    where o.paid_at >= v_from and o.paid_at < v_until
      and o.payment_status in ('paid','refunded')
      and (p_branch_slug is null or o.branch_slug=p_branch_slug)
      and (v_admin or public.azal_manager_can_access(o.branch_slug))
  ),
  refunds as (
    select pe.order_id, sum(pe.amount_cents)::bigint as refund_cents
    from public.payment_events pe
    where pe.event_type='refund_succeeded'
    group by pe.order_id
  ),
  grouped as (
    select date_trunc(p_period, s.paid_at at time zone 'America/Toronto')::date as period_start,
      s.branch_slug,
      count(*)::bigint as order_count,
      count(*) filter (where s.fulfilment_status='placed')::bigint as placed_count,
      count(*) filter (where s.fulfilment_status='accepted')::bigint as accepted_count,
      count(*) filter (where s.fulfilment_status='preparing')::bigint as preparing_count,
      count(*) filter (where s.fulfilment_status='ready')::bigint as ready_count,
      count(*) filter (where s.fulfilment_status='handed_over')::bigint as collected_count,
      count(*) filter (where s.fulfilment_status='cancelled')::bigint as cancelled_count,
      coalesce(sum(s.total_cents) filter (where s.fulfilment_status='handed_over'),0)::bigint as collected_cents,
      coalesce(sum(coalesce(r.refund_cents,0)) filter (where s.fulfilment_status='handed_over'),0)::bigint as refunds_cents,
      (coalesce(sum(s.total_cents) filter (where s.fulfilment_status='handed_over'),0)
       - coalesce(sum(coalesce(r.refund_cents,0)) filter (where s.fulfilment_status='handed_over'),0))::bigint as net_collected_cents,
      coalesce(sum(s.subtotal_cents) filter (where s.fulfilment_status='handed_over'),0)::bigint as subtotal_cents,
      coalesce(sum(s.discount_cents) filter (where s.fulfilment_status='handed_over'),0)::bigint as discount_cents,
      coalesce(sum(s.tax_cents) filter (where s.fulfilment_status='handed_over'),0)::bigint as tax_cents
    from scoped s
    left join refunds r on r.order_id=s.id
    group by 1,2
  )
  select coalesce(jsonb_agg(
    case when v_admin then jsonb_build_object(
      'period_start',g.period_start,'branch_slug',g.branch_slug,'order_count',g.order_count,
      'placed_count',g.placed_count,'accepted_count',g.accepted_count,'preparing_count',g.preparing_count,
      'ready_count',g.ready_count,'collected_count',g.collected_count,'cancelled_count',g.cancelled_count,
      'collected_cents',g.collected_cents,'refunds_cents',g.refunds_cents,'net_collected_cents',g.net_collected_cents,
      'subtotal_cents',g.subtotal_cents,'discount_cents',g.discount_cents,'tax_cents',g.tax_cents
    ) else jsonb_build_object(
      'period_start',g.period_start,'branch_slug',g.branch_slug,'order_count',g.order_count,
      'placed_count',g.placed_count,'accepted_count',g.accepted_count,'preparing_count',g.preparing_count,
      'ready_count',g.ready_count,'collected_count',g.collected_count,'cancelled_count',g.cancelled_count,
      'net_collected_cents',g.net_collected_cents
    ) end order by g.period_start,g.branch_slug
  ),'[]'::jsonb) into v_rows from grouped g;

  with scoped as (
    select o.*
    from public.orders o
    where o.paid_at >= v_from and o.paid_at < v_until
      and o.payment_status in ('paid','refunded')
      and (p_branch_slug is null or o.branch_slug=p_branch_slug)
      and (v_admin or public.azal_manager_can_access(o.branch_slug))
  ),
  refunds as (
    select pe.order_id, sum(pe.amount_cents)::bigint as refund_cents
    from public.payment_events pe
    where pe.event_type='refund_succeeded'
    group by pe.order_id
  )
  select case when v_admin then jsonb_build_object(
    'order_count',count(*),
    'collected_count',count(*) filter(where s.fulfilment_status='handed_over'),
    'collected_cents',coalesce(sum(s.total_cents) filter(where s.fulfilment_status='handed_over'),0),
    'refunds_cents',coalesce(sum(coalesce(r.refund_cents,0)) filter(where s.fulfilment_status='handed_over'),0),
    'net_collected_cents',
      coalesce(sum(s.total_cents) filter(where s.fulfilment_status='handed_over'),0)
      - coalesce(sum(coalesce(r.refund_cents,0)) filter(where s.fulfilment_status='handed_over'),0),
    'subtotal_cents',coalesce(sum(s.subtotal_cents) filter(where s.fulfilment_status='handed_over'),0),
    'discount_cents',coalesce(sum(s.discount_cents) filter(where s.fulfilment_status='handed_over'),0),
    'tax_cents',coalesce(sum(s.tax_cents) filter(where s.fulfilment_status='handed_over'),0)
  ) else jsonb_build_object(
    'order_count',count(*),
    'collected_count',count(*) filter(where s.fulfilment_status='handed_over'),
    'net_collected_cents',
      coalesce(sum(s.total_cents) filter(where s.fulfilment_status='handed_over'),0)
      - coalesce(sum(coalesce(r.refund_cents,0)) filter(where s.fulfilment_status='handed_over'),0)
  ) end into v_totals
  from scoped s
  left join refunds r on r.order_id=s.id;

  return jsonb_build_object('role',case when v_admin then 'admin' else 'manager' end,
    'period',p_period,'start_date',p_start_date,'end_date',p_end_date,'rows',v_rows,'totals',v_totals);
end;
$function$;

CREATE OR REPLACE FUNCTION public.azal_staff_can_access(p_branch_slug text)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $function$
  select auth.uid() is not null
    and (
      public.azal_is_admin()
      or exists (
        select 1
        from public.user_roles r
        join public.staff_branch_access a on a.user_id = r.user_id
        where r.user_id = auth.uid()
          and r.role = 'staff'
          and a.branch_slug = p_branch_slug
      )
    );
$function$;

CREATE OR REPLACE FUNCTION public.azal_staff_my_branches()
 RETURNS text[]
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select coalesce(pg_catalog.array_agg(b.slug order by b.name_en,b.slug),array[]::text[])
  from public.branches b
  where b.active and (
    public.azal_is_admin()
    or exists (
      select 1 from public.user_roles r
      join public.staff_branch_access a on a.user_id=r.user_id
      where r.user_id=auth.uid() and r.role='staff' and a.branch_slug=b.slug
    )
  );
$function$;

CREATE OR REPLACE FUNCTION public.azal_staff_today_summary(p_branch_slug text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_today date := (pg_catalog.now() at time zone 'America/Toronto')::date;
  v_from timestamptz;
  v_until timestamptz;
  v_result jsonb;
begin
  if auth.uid() is null or not exists (
    select 1 from public.user_roles r
    join public.staff_branch_access a on a.user_id=r.user_id
    where r.user_id=auth.uid() and r.role='staff' and a.branch_slug=p_branch_slug
  ) then raise exception 'not_staff' using errcode='42501'; end if;

  v_from := v_today::timestamp at time zone 'America/Toronto';
  v_until := (v_today + 1)::timestamp at time zone 'America/Toronto';

  with refunds as (
    select pe.order_id, sum(pe.amount_cents)::bigint as refund_cents
    from public.payment_events pe
    where pe.event_type='refund_succeeded'
    group by pe.order_id
  )
  select jsonb_build_object(
    'branch_slug',p_branch_slug,'local_date',v_today,
    'order_count',count(*),
    'placed_count',count(*) filter(where o.fulfilment_status='placed'),
    'accepted_count',count(*) filter(where o.fulfilment_status='accepted'),
    'preparing_count',count(*) filter(where o.fulfilment_status='preparing'),
    'ready_count',count(*) filter(where o.fulfilment_status='ready'),
    'collected_count',count(*) filter(where o.fulfilment_status='handed_over'),
    'cancelled_count',count(*) filter(where o.fulfilment_status='cancelled'),
    'net_collected_cents',
      coalesce(sum(o.total_cents) filter(where o.fulfilment_status='handed_over'),0)
      - coalesce(sum(coalesce(r.refund_cents,0)) filter(where o.fulfilment_status='handed_over'),0)
  ) into v_result
  from public.orders o
  left join refunds r on r.order_id=o.id
  where o.branch_slug=p_branch_slug and o.paid_at >= v_from and o.paid_at < v_until
    and o.payment_status in ('paid','refunded');

  return v_result;
end;
$function$;

CREATE OR REPLACE FUNCTION public.claim_guest_points()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if public.azal_is_staff_identity(auth.uid()) then raise exception 'not_member' using errcode = '42501'; end if;
  return public.claim_guest_points__core();
end;
$function$;

CREATE OR REPLACE FUNCTION public.handle_new_user()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  m jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
begin
  -- Lead ruling B3 (2026-11-27 14:02): a sign-up that SENDS a name or mobile must send valid ones; otherwise the
  -- whole sign-up fails (no silent partial profile). Accounts created without that metadata (the lead creating a
  -- staff account in the dashboard) are unaffected.
  if (m ? 'display_name' and public.azal_clean_name(m->>'display_name') is null)
     or (m ? 'phone' and nullif(pg_catalog.btrim(coalesce(m->>'phone', '')), '') is not null and public.azal_phone(m->>'phone') is null) then
    raise exception 'invalid_profile' using errcode = '22023';
  end if;
  insert into public.profiles (id, display_name, phone)
  values (new.id,
          public.azal_clean_name(new.raw_user_meta_data->>'display_name'),
          public.azal_phone(new.raw_user_meta_data->>'phone'))
  on conflict (id) do nothing;
  insert into public.memberships (user_id)
  values (new.id)
  on conflict (user_id) do nothing;
  return new;
end;
$function$;

CREATE OR REPLACE FUNCTION public.my_pending_claims()
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select pg_catalog.jsonb_build_object('points', coalesce(pg_catalog.sum(points), 0), 'claims', pg_catalog.count(*))
  from public.points_claims
  where status = 'pending' and expires_at > pg_catalog.now()
    and auth.uid() is not null and guest_email = pg_catalog.lower(coalesce(auth.email(), ''));
$function$;

CREATE OR REPLACE FUNCTION public.pickup_plan(p_branch text DEFAULT 'ottawa'::text)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select public.azal_pickup_plan_at(p_branch, pg_catalog.now());
$function$;

CREATE OR REPLACE FUNCTION public.place_order(p_branch text, p_items jsonb, p_pickup_at timestamp with time zone, p_note text, p_idempotency_key text, p_guest_name text DEFAULT NULL::text, p_guest_email text DEFAULT NULL::text, p_redeem_points integer DEFAULT 0, p_guest_phone text DEFAULT NULL::text, p_tip_bps integer DEFAULT 0, p_tip_cents integer DEFAULT NULL::integer)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  c_prep constant interval := interval '20 minutes';
  c_step constant integer := 15;
  v_uid uuid := auth.uid();
  v_gname text := nullif(pg_catalog.btrim(coalesce(p_guest_name, '')), '');
  v_gemail text := pg_catalog.lower(nullif(pg_catalog.btrim(coalesce(p_guest_email, '')), ''));
  v_branch public.branches;
  v_hash text;
  v_existing public.orders;
  v_now timestamptz := pg_catalog.now();
  v_local timestamp;
  v_first timestamptz; v_last timestamptz;
  v_ready timestamptz; v_slot timestamptz;
  v_day date; v_found boolean;
  v_lines jsonb;
  v_priced jsonb := '[]'::jsonb;
  v_subtotal bigint := 0; v_tax integer; v_order_id uuid; v_item_id uuid;
  v_note text := nullif(pg_catalog.btrim(coalesce(p_note, '')), '');
  r record; g record; ln jsonb;
  v_unit bigint; v_opts jsonb; v_bad integer;
  v_redeem integer := coalesce(p_redeem_points, 0);
  v_phone text;
  v_discount integer := 0;
  v_food integer := 0;
  v_tip integer := 0;
  v_tip_bps integer := coalesce(p_tip_bps, 0);
  v_tip_custom integer := coalesce(p_tip_cents, 0);
begin
  -- Who is ordering.
  if v_uid is not null then
    if v_gname is not null or v_gemail is not null then raise exception 'invalid_guest'; end if;
    if not exists (select 1 from public.profiles where id = v_uid) then raise exception 'no_profile'; end if;
  else
    if v_gname is null or v_gemail is null or pg_catalog.char_length(v_gname) > 80 or pg_catalog.char_length(v_gemail) > 254
       or v_gemail !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then raise exception 'invalid_guest'; end if;
  end if;
  if nullif(pg_catalog.btrim(coalesce(p_guest_phone, '')), '') is not null then
    v_phone := public.azal_phone(p_guest_phone);
    if v_phone is null then raise exception 'invalid_phone'; end if;
  elsif v_uid is null then
    raise exception 'phone_required';
  else
    select p.phone into v_phone from public.profiles p where p.id = v_uid;
  end if;
  if p_idempotency_key is null or pg_catalog.char_length(p_idempotency_key) not between 16 and 128 then raise exception 'invalid_items'; end if;
  if v_note is not null and pg_catalog.char_length(v_note) > 500 then raise exception 'note_too_long'; end if;
  if v_redeem <> 0 then
    if v_uid is null then raise exception 'redeem_members_only'; end if;
    v_discount := public.azal_redeem_cents(v_redeem);
    if v_discount is null then raise exception 'invalid_redeem'; end if;
  end if;
  if v_tip_bps < 0 or v_tip_custom < 0 then raise exception 'invalid_tip'; end if;
  if v_tip_bps <> 0 and v_tip_custom <> 0 then raise exception 'invalid_tip'; end if;
  if v_tip_bps <> 0 and pg_catalog.array_position(public.azal_tip_rates(), v_tip_bps) is null then raise exception 'invalid_tip'; end if;

  -- Strict cart validation before any aggregation (SQL NULL, JSON null, missing/null fields, wrong types).
  if p_items is null or pg_catalog.jsonb_typeof(p_items) <> 'array' or pg_catalog.jsonb_array_length(p_items) not between 1 and 30 then
    raise exception 'invalid_items';
  end if;
  if exists (
    select 1 from pg_catalog.jsonb_array_elements(p_items) e
    where pg_catalog.jsonb_typeof(e) <> 'object'
       or pg_catalog.jsonb_typeof(e->'menu_item_id') is distinct from 'string'
       or (e->>'menu_item_id') !~ '^[0-9a-fA-F-]{36}$'
       or pg_catalog.jsonb_typeof(e->'quantity') is distinct from 'number'
       or (e->>'quantity') !~ '^[0-9]+$'
       or (e->>'quantity')::integer not between 1 and 20
  ) then raise exception 'invalid_items'; end if;
  -- Options shape: absent, JSON null, or an array of at most 20 {option_id, quantity?} objects.
  if exists (
    select 1 from pg_catalog.jsonb_array_elements(p_items) e
    where e ? 'options' and pg_catalog.jsonb_typeof(e->'options') <> 'null'
      and (pg_catalog.jsonb_typeof(e->'options') <> 'array' or pg_catalog.jsonb_array_length(e->'options') > 20
           or exists (select 1 from pg_catalog.jsonb_array_elements(e->'options') x
                      where pg_catalog.jsonb_typeof(x) <> 'object'
                         or pg_catalog.jsonb_typeof(x->'option_id') is distinct from 'string'
                         or (x->>'option_id') !~ '^[0-9a-fA-F-]{36}$'
                         or (x ? 'quantity' and (pg_catalog.jsonb_typeof(x->'quantity') is distinct from 'number'
                              or (x->>'quantity') !~ '^[0-9]+$' or (x->>'quantity')::integer not between 1 and 20))))
  ) then raise exception 'invalid_options'; end if;

  -- One canonical line per (dish, exact option set): the same dish with the same options merges; the
  -- same dish with different options stays two lines. Options inside a line are merged and sorted, so
  -- the order the browser listed them in never changes the hash. A line with no options has no "o" key,
  -- which keeps a v4 cart's hash unchanged.
  select pg_catalog.jsonb_agg(case when s.o is null then pg_catalog.jsonb_build_object('id', s.id, 'q', s.q)
                                   else pg_catalog.jsonb_build_object('id', s.id, 'q', s.q, 'o', s.o) end
                              order by s.id, coalesce(s.o::text, ''))
    into v_lines
    from (
      select t.id, t.o, pg_catalog.sum(t.q)::integer as q
      from (
        select (e->>'menu_item_id')::uuid as id, (e->>'quantity')::integer as q,
          (select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('id', z.oid, 'n', z.n) order by z.oid)
             from (select (x->>'option_id')::uuid as oid, pg_catalog.sum(coalesce((x->>'quantity')::integer, 1))::integer as n
                   from pg_catalog.jsonb_array_elements(case when pg_catalog.jsonb_typeof(e->'options') = 'array' then e->'options' else '[]'::jsonb end) x
                   group by 1) z) as o
        from pg_catalog.jsonb_array_elements(p_items) e
      ) t
      group by t.id, t.o
    ) s;
  if pg_catalog.jsonb_array_length(v_lines) > 30 then raise exception 'invalid_items'; end if;
  -- At most 20 of one dish per order, however its options split it (the v4 limit, kept).
  if exists (select 1 from pg_catalog.jsonb_array_elements(v_lines) l group by l->>'id' having pg_catalog.sum((l->>'q')::integer) > 20) then
    raise exception 'invalid_items';
  end if;

  if p_pickup_at is not null and pg_catalog.date_part('epoch', p_pickup_at)::bigint % (c_step * 60) <> 0 then
    raise exception 'invalid_pickup_time';
  end if;

  v_hash := pg_catalog.encode(pg_catalog.sha256(pg_catalog.convert_to(
    p_branch || '|' || v_lines::text || '|' || coalesce(p_pickup_at::text, 'asap') || '|' || coalesce(v_note, '') || '|' || coalesce(v_gname, '') || case when v_redeem <> 0 then '|redeem:' || v_redeem else '' end
    || case when nullif(pg_catalog.btrim(coalesce(p_guest_phone, '')), '') is not null then '|phone:' || v_phone else '' end
    || case when v_tip_bps <> 0 then '|tipbps:' || v_tip_bps else '' end
    || case when v_tip_custom <> 0 then '|tipcents:' || v_tip_custom else '' end, 'UTF8')), 'hex');

  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext('order-key|' || coalesce(v_uid::text, v_gemail) || '|' || p_idempotency_key));
  if v_uid is not null then
    select * into v_existing from public.orders where user_id = v_uid and idempotency_key = p_idempotency_key;
  else
    select * into v_existing from public.orders where user_id is null and guest_email = v_gemail and idempotency_key = p_idempotency_key;
  end if;
  if found then
    if v_existing.request_hash <> v_hash then raise exception 'idempotency_conflict'; end if;
    return pg_catalog.jsonb_build_object('order_id', v_existing.id, 'pickup_at', v_existing.scheduled_for, 'slot', v_existing.pickup_slot,
      'subtotal_cents', v_existing.subtotal_cents, 'discount_cents', v_existing.discount_cents, 'redeemed_points', v_existing.redeemed_points,
      'tax_cents', v_existing.tax_cents, 'tip_cents', v_existing.tip_cents, 'tip_bps', v_existing.tip_bps,
      'tip_base_cents', v_existing.subtotal_cents - v_existing.discount_cents, 'total_cents', v_existing.total_cents,
      'status', v_existing.fulfilment_status, 'payment_status', v_existing.payment_status, 'replayed', true,
      'order_code', v_existing.order_code);
  end if;

  if v_redeem <> 0 and public.azal_points_balance(v_uid) < v_redeem then raise exception 'points_insufficient'; end if;

  if v_uid is null and (select pg_catalog.count(*) from public.orders
      where user_id is null and guest_email = v_gemail and payment_status = 'unpaid' and placed_at > v_now - interval '15 minutes') >= 5 then
    raise exception 'rate_limited';
  end if;

  select * into v_branch from public.branches where slug = p_branch and active;
  if not found then raise exception 'branch_closed_or_unknown'; end if;

  if p_pickup_at is null then
    v_ready := pg_catalog.to_timestamp(pg_catalog.ceil(pg_catalog.date_part('epoch', v_now + c_prep) / 300) * 300);
  else
    if p_pickup_at < v_now + c_prep - interval '1 minute' then raise exception 'too_soon'; end if;
    v_ready := p_pickup_at;
  end if;
  v_local := v_ready at time zone v_branch.timezone;
  v_found := false;
  foreach v_day in array array[v_local::date - 1, v_local::date] loop
    -- 0050: the day's window comes from the one shared rule (also used by pickup_plan, so the list never drifts).
    select w.first_at, w.last_at into v_first, v_last from public.azal_pickup_window(p_branch, v_day) w;
    continue when v_first is null;
    if p_pickup_at is null and v_day = v_local::date and v_ready < v_first then v_ready := v_first; end if;
    if v_ready >= v_first and v_ready <= v_last then v_found := true; exit; end if;
  end loop;
  if not v_found then raise exception 'closed'; end if;
  v_slot := pg_catalog.to_timestamp(pg_catalog.ceil(pg_catalog.date_part('epoch', v_ready) / (c_step * 60)) * (c_step * 60));
  if v_slot > v_last then v_slot := pg_catalog.to_timestamp(pg_catalog.floor(pg_catalog.date_part('epoch', v_last) / (c_step * 60)) * (c_step * 60)); end if;

  -- 0040: no cap per pickup slot (owner, 2026-12-01 12:05 Toronto: «بدون عدد محدد»). The kitchen paces itself
  -- with Pause and the ready time it sets on Accept.

  -- Server prices only: the dish at this branch, plus each chosen option at this branch.
  for ln in select l from pg_catalog.jsonb_array_elements(v_lines) l loop
    select mi.id, mi.name_en, mi.name_fr, coalesce(mi.name_ar, '') as name_ar, bmi.price_cents, (bmi.available and mi.active) as ok
      into r
      from public.menu_items mi
      join public.branch_menu_items bmi on bmi.branch_slug = p_branch and bmi.menu_item_id = mi.id
     where mi.id = (ln->>'id')::uuid;
    if not found or r.ok is not true then raise exception 'item_unavailable'; end if;
    v_opts := coalesce(ln->'o', '[]'::jsonb);

    -- Every chosen option must belong to THIS dish, be active, be offered at this branch, and stay
    -- within its own per-dish maximum.
    select pg_catalog.count(*) into v_bad
      from pg_catalog.jsonb_array_elements(v_opts) c
      left join public.menu_item_options o on o.id = (c->>'id')::uuid and o.active
      left join public.menu_item_option_groups gr on gr.id = o.group_id and gr.menu_item_id = r.id
      left join public.branch_option_prices bp on bp.branch_slug = p_branch and bp.option_id = o.id
     where gr.id is null or bp.option_id is null;
    if v_bad > 0 then raise exception 'option_unavailable'; end if;
    if exists (select 1 from pg_catalog.jsonb_array_elements(v_opts) c join public.menu_item_options o on o.id = (c->>'id')::uuid
               where (c->>'n')::integer > o.max_quantity) then raise exception 'options_too_many'; end if;

    -- Each of the dish's groups: a required group needs a choice, and the count stays within min..max.
    for g in
      select gr.id, gr.required, gr.min_select, gr.max_select,
             coalesce((select pg_catalog.sum((c->>'n')::integer) from pg_catalog.jsonb_array_elements(v_opts) c
                        join public.menu_item_options o on o.id = (c->>'id')::uuid where o.group_id = gr.id), 0)::integer as chosen
        from public.menu_item_option_groups gr where gr.menu_item_id = r.id
    loop
      if g.chosen < greatest(g.min_select, case when g.required then 1 else 0 end) then raise exception 'options_required'; end if;
      if g.chosen > g.max_select then raise exception 'options_too_many'; end if;
    end loop;

    select r.price_cents + coalesce(pg_catalog.sum((c->>'n')::bigint * bp.price_delta_cents), 0)
      into v_unit
      from pg_catalog.jsonb_array_elements(v_opts) c
      join public.branch_option_prices bp on bp.branch_slug = p_branch and bp.option_id = (c->>'id')::uuid;
    if v_unit < 0 or v_unit > 2000000 then raise exception 'option_unavailable'; end if;
    v_subtotal := v_subtotal + (ln->>'q')::integer * v_unit;
    v_priced := v_priced || pg_catalog.jsonb_build_array(pg_catalog.jsonb_build_object(
      'id', r.id, 'q', (ln->>'q')::integer, 'unit', v_unit, 'en', r.name_en, 'fr', r.name_fr, 'ar', r.name_ar, 'o', v_opts));
  end loop;
  if v_subtotal > 2000000000 then raise exception 'invalid_items'; end if;
  if v_discount > v_subtotal then raise exception 'redeem_exceeds_order'; end if;
  v_food := v_subtotal::integer - v_discount;
  v_tax := ((v_food::bigint * v_branch.tax_rate_bps + 5000) / 10000)::integer;
  if v_tip_bps <> 0 then v_tip := public.azal_tip_cents(v_food, v_tip_bps); else v_tip := v_tip_custom; end if;
  if v_tip > v_food then raise exception 'tip_exceeds_order'; end if;

  insert into public.orders (branch_slug, user_id, guest_name, guest_email, idempotency_key, request_hash, scheduled_for, pickup_slot,
    subtotal_cents, discount_cents, redeemed_points, tax_rate_bps, tax_cents, tip_cents, tip_bps, total_cents, customer_note, contact_phone)
  values (p_branch, v_uid, v_gname, v_gemail, p_idempotency_key, v_hash, v_ready, v_slot,
    v_subtotal::integer, v_discount, v_redeem, v_branch.tax_rate_bps, v_tax, v_tip, v_tip_bps, v_subtotal::integer - v_discount + v_tax + v_tip, v_note, v_phone)
  returning id into v_order_id;

  for ln in select l from pg_catalog.jsonb_array_elements(v_priced) l loop
    insert into public.order_items (order_id, menu_item_id, item_name_en_snapshot, item_name_fr_snapshot, item_name_ar_snapshot, quantity, unit_price_cents, line_total_cents)
    values (v_order_id, (ln->>'id')::uuid, ln->>'en', ln->>'fr', ln->>'ar', (ln->>'q')::integer, (ln->>'unit')::integer, (ln->>'q')::integer * (ln->>'unit')::integer)
    returning id into v_item_id;
    insert into public.order_item_options (order_item_id, option_id, option_name_en_snapshot, option_name_fr_snapshot, option_name_ar_snapshot,
      group_name_en_snapshot, quantity, unit_delta_cents, line_delta_cents)
    select v_item_id, o.id, o.name_en, o.name_fr, coalesce(o.name_ar, ''), gr.name_en, (c->>'n')::integer, bp.price_delta_cents,
           (c->>'n')::integer * bp.price_delta_cents
      from pg_catalog.jsonb_array_elements(ln->'o') c
      join public.menu_item_options o on o.id = (c->>'id')::uuid
      join public.menu_item_option_groups gr on gr.id = o.group_id
      join public.branch_option_prices bp on bp.branch_slug = p_branch and bp.option_id = o.id
     order by gr.sort_order, o.sort_order;
  end loop;

  insert into public.order_events (order_id, actor_user_id, event_type, to_status, details)
  values (v_order_id, v_uid, 'placed', 'placed', pg_catalog.jsonb_build_object('pickup_at', v_ready, 'slot', v_slot, 'asap', p_pickup_at is null, 'guest', v_uid is null, 'redeemed_points', v_redeem));

  return pg_catalog.jsonb_build_object('order_id', v_order_id, 'pickup_at', v_ready, 'slot', v_slot, 'subtotal_cents', v_subtotal,
    'discount_cents', v_discount, 'redeemed_points', v_redeem,
    'tax_cents', v_tax, 'tip_cents', v_tip, 'tip_bps', v_tip_bps, 'tip_base_cents', v_food,
    'total_cents', v_subtotal - v_discount + v_tax + v_tip, 'status', 'placed', 'payment_status', 'unpaid', 'replayed', false,
    'order_code', (select o.order_code from public.orders o where o.id = v_order_id));
end;
$function$;

CREATE OR REPLACE FUNCTION public.redeem_options()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then raise exception 'signed_out'; end if;
  if not exists (select 1 from public.azal_redeem_tiers()) then raise exception 'redeem_disabled'; end if;
  return pg_catalog.jsonb_build_object(
    'balance', public.azal_points_balance(v_uid),
    'step_points', 10000,
    'cents_per_step', 1000,
    'max_steps', 20
  );
end;
$function$;
