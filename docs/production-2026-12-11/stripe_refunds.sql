-- Card refunds through Stripe (from azal-staging migration 0034 stripe_refunds, as staging has it today).
-- Adds the refund_requests queue, its 4 functions and the order_events trigger, and the newer
-- azal_admin_order_refund / azal_admin_refund_effects that queue a Stripe refund instead of marking it done.
-- Dormant until Stripe is live: it only acts on orders paid with provider 'stripe_test'. Production has
-- no Stripe edge functions, refund cron job or refund vault secret; those are set up per project, not here.
-- Written to be safe to run twice (staging already has all of it).

set check_function_bodies = off;
set search_path = public, extensions;

do $do$
begin
  if to_regclass('public.refund_requests') is null then

    execute $s$create table public.refund_requests (
  id uuid not null,
  order_id uuid not null,
  kind text not null,
  amount_cents integer not null,
  provider text not null,
  payment_intent text not null,
  reason text,
  status text not null,
  attempts integer not null,
  available_at timestamp with time zone not null,
  stripe_refund_id text,
  last_error text,
  created_at timestamp with time zone not null,
  succeeded_at timestamp with time zone
)$s$;
    execute $s$alter table only public.refund_requests alter column attempts set default 0$s$;
    execute $s$alter table only public.refund_requests alter column available_at set default now()$s$;
    execute $s$alter table only public.refund_requests alter column created_at set default now()$s$;
    execute $s$alter table only public.refund_requests alter column id set default gen_random_uuid()$s$;
    execute $s$alter table only public.refund_requests alter column status set default 'queued'::text$s$;
    execute $s$alter table only public.refund_requests add constraint refund_requests_pkey PRIMARY KEY (id)$s$;
    execute $s$alter table only public.refund_requests add constraint refund_requests_once UNIQUE (order_id, kind)$s$;
    execute $s$alter table only public.refund_requests add constraint refund_requests_amount_cents_check CHECK ((amount_cents > 0))$s$;
    execute $s$alter table only public.refund_requests add constraint refund_requests_attempts_check CHECK ((attempts >= 0))$s$;
    execute $s$alter table only public.refund_requests add constraint refund_requests_kind_check CHECK ((kind = ANY (ARRAY['full'::text, 'partial'::text])))$s$;
    execute $s$alter table only public.refund_requests add constraint refund_requests_payment_intent_check CHECK ((payment_intent ~ '^pi_[A-Za-z0-9_]+$'::text))$s$;
    execute $s$alter table only public.refund_requests add constraint refund_requests_provider_check CHECK ((provider = 'stripe_test'::text))$s$;
    execute $s$alter table only public.refund_requests add constraint refund_requests_status_check CHECK ((status = ANY (ARRAY['queued'::text, 'sending'::text, 'pending'::text, 'succeeded'::text, 'failed'::text])))$s$;
    execute $s$alter table only public.refund_requests add constraint refund_requests_order_id_fkey FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE RESTRICT$s$;
    execute $s$CREATE INDEX refund_requests_due_idx ON public.refund_requests USING btree (available_at) WHERE (status = ANY (ARRAY['queued'::text, 'sending'::text, 'pending'::text, 'failed'::text]))$s$;
    execute $s$alter table public.refund_requests enable row level security$s$;
  end if;
end
$do$;

revoke all on table public.refund_requests from public, anon, authenticated, service_role;
grant maintain, references, trigger, truncate on table public.refund_requests to service_role;

CREATE OR REPLACE FUNCTION public.azal_order_payment(p_order uuid)
 RETURNS TABLE(provider text, payment_intent text)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select (select pe.provider from public.payment_events pe
           where pe.order_id = p_order and pe.event_type = 'payment_succeeded' order by pe.id desc limit 1),
         (select e.details->>'payment_intent' from public.order_events e
           where e.order_id = p_order and e.event_type = 'paid' and e.details ? 'payment_intent' order by e.id desc limit 1);
$function$;

CREATE OR REPLACE FUNCTION public.azal_refund_claim(p_limit integer DEFAULT 10)
 RETURNS TABLE(id uuid, order_id uuid, kind text, amount_cents integer, payment_intent text, stripe_refund_id text, attempts integer)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  return query
  update public.refund_requests r
     set status = case when r.status = 'pending' then 'pending' else 'sending' end,
         attempts = r.attempts + 1, available_at = pg_catalog.now() + interval '5 minutes'
   where r.id in (
     select x.id from public.refund_requests x
      where x.status in ('queued', 'sending', 'pending', 'failed') and x.available_at <= pg_catalog.now() and x.attempts < 8
      order by x.created_at limit greatest(1, least(coalesce(p_limit, 10), 50)) for update skip locked)
  returning r.id, r.order_id, r.kind, r.amount_cents, r.payment_intent, r.stripe_refund_id, r.attempts;
end;
$function$;

CREATE OR REPLACE FUNCTION public.azal_refund_request_from_event()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_pay record;
  v_kind text;
  v_amount integer;
  v_paid integer;
  v_back integer;
begin
  if new.event_type <> 'refund_due' then return new; end if;
  select * into v_pay from public.azal_order_payment(new.order_id);
  if v_pay.provider is distinct from 'stripe_test' or v_pay.payment_intent is null then return new; end if;
  v_kind := case when coalesce((new.details->>'partial')::boolean, false) then 'partial' else 'full' end;
  select coalesce(sum(amount_cents), 0) into v_paid from public.payment_events
   where order_id = new.order_id and event_type = 'payment_succeeded';
  select coalesce(sum(amount_cents), 0) into v_back from public.refund_requests where order_id = new.order_id;
  v_amount := case when v_kind = 'partial' then coalesce((new.details->>'amount_cents')::integer, 0)
                   else v_paid - v_back end;                     -- what is left after any partial refund
  v_amount := least(v_amount, v_paid - v_back);                  -- never more than was paid
  if v_amount <= 0 then return new; end if;
  insert into public.refund_requests (order_id, kind, amount_cents, provider, payment_intent, reason)
  values (new.order_id, v_kind, v_amount, 'stripe_test', v_pay.payment_intent, pg_catalog.left(new.details->>'reason', 500))
  on conflict (order_id, kind) do nothing;
  return new;
end;
$function$;

CREATE OR REPLACE FUNCTION public.azal_refund_result(p_id uuid, p_status text, p_refund_id text DEFAULT NULL::text, p_amount integer DEFAULT NULL::integer, p_error text DEFAULT NULL::text)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v public.refund_requests;
  v_o public.orders;
  v_back integer;
  v_paid integer;
begin
  select * into v from public.refund_requests where id = p_id for update;
  if not found then return 'not_found'; end if;
  if v.status = 'succeeded' then return 'already_succeeded'; end if;
  if v.status not in ('sending', 'pending') then return 'not_held'; end if;

  if p_status = 'pending' then
    update public.refund_requests set status = 'pending', stripe_refund_id = coalesce(p_refund_id, stripe_refund_id),
           available_at = pg_catalog.now() + interval '1 minute', last_error = null where id = p_id;
    return 'pending';
  elsif p_status <> 'succeeded' then
    update public.refund_requests set status = 'failed', last_error = pg_catalog.left(coalesce(p_error, p_status, 'unknown'), 500),
           stripe_refund_id = coalesce(p_refund_id, stripe_refund_id),
           available_at = pg_catalog.now() + pg_catalog.make_interval(mins => (2 ^ least(v.attempts, 5))::integer)
     where id = p_id;
    return 'failed';
  end if;

  if p_refund_id is null or p_refund_id !~ '^re_[A-Za-z0-9_]+$' then raise exception 'invalid_refund_id'; end if;
  if p_amount is distinct from v.amount_cents then raise exception 'amount_mismatch'; end if;
  update public.refund_requests set status = 'succeeded', stripe_refund_id = p_refund_id, succeeded_at = pg_catalog.now(),
         last_error = null where id = p_id;
  insert into public.payment_events (order_id, provider, provider_event_id, event_type, amount_cents)
  values (v.order_id, 'stripe_test', p_refund_id,
          case when v.kind = 'full' then 'refund_succeeded' else 'partial_refund_succeeded' end, v.amount_cents)
  on conflict (provider, provider_event_id) do nothing;

  -- A full refund closes the payment (and releases the held cancellation email, 0033).
  select * into v_o from public.orders where id = v.order_id for update;
  select coalesce(sum(amount_cents), 0) into v_paid from public.payment_events where order_id = v.order_id and event_type = 'payment_succeeded';
  select coalesce(sum(amount_cents), 0) into v_back from public.payment_events
   where order_id = v.order_id and event_type in ('refund_succeeded', 'partial_refund_succeeded');
  if v.kind = 'full' and v_o.payment_status = 'paid' and v_back >= v_paid then
    update public.orders set payment_status = 'refunded', updated_at = pg_catalog.now() where id = v.order_id;
  end if;
  insert into public.order_events (order_id, event_type, from_status, to_status, details)
  values (v.order_id, case when v.kind = 'full' then 'refund_succeeded' else 'partial_refund_succeeded' end,
          v_o.fulfilment_status, v_o.fulfilment_status,
          pg_catalog.jsonb_build_object('amount', v.amount_cents, 'amount_cents', v.amount_cents, 'provider', 'stripe_test', 'refund', p_refund_id));
  return 'succeeded';
end;
$function$;

revoke all on function public.azal_order_payment(p_order uuid) from public, anon, authenticated, service_role;

revoke all on function public.azal_refund_claim(p_limit integer) from public, anon, authenticated, service_role;
grant execute on function public.azal_refund_claim(p_limit integer) to service_role;

revoke all on function public.azal_refund_request_from_event() from public, anon, authenticated, service_role;

revoke all on function public.azal_refund_result(p_id uuid, p_status text, p_refund_id text, p_amount integer, p_error text) from public, anon, authenticated, service_role;
grant execute on function public.azal_refund_result(p_id uuid, p_status text, p_refund_id text, p_amount integer, p_error text) to service_role;

CREATE OR REPLACE FUNCTION public.azal_admin_order_refund(p_order uuid, p_reason text, p_key text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_o public.orders;
  v_reason text;
  v_prior jsonb;
  v_effects jsonb;
  v_result jsonb;
begin
  if auth.uid() is null or not public.azal_is_admin() then raise exception 'not_allowed' using errcode = '42501'; end if;
  perform public.azal_admin_check_key(p_key);
  v_reason := public.azal_admin_clean_reason(p_reason);
  select * into v_o from public.orders where id = p_order for update;
  if not found then raise exception 'order_not_found'; end if;
  v_prior := public.azal_admin_prior_outcome('order_refunded', p_order::text, p_key);
  if v_prior is not null then return v_prior || '{"duplicate": true}'::jsonb; end if;
  if v_o.payment_status = 'refunded' then raise exception 'already_refunded'; end if;
  if v_o.payment_status <> 'paid' then raise exception 'not_paid'; end if;
  if exists (select 1 from public.refund_requests r where r.order_id = p_order and r.kind = 'full') then
    raise exception 'refund_in_progress';
  end if;
  if v_o.fulfilment_status not in ('handed_over', 'cancelled') then raise exception 'cancel_instead'; end if;

  v_effects := public.azal_admin_refund_effects(p_order, v_reason);
  insert into public.order_events (order_id, actor_user_id, event_type, from_status, to_status, details)
  values (p_order, auth.uid(), 'admin_refund', v_o.fulfilment_status, v_o.fulfilment_status,
          pg_catalog.jsonb_build_object('reason', v_reason) || v_effects);
  select pg_catalog.jsonb_build_object('order_id', p_order, 'order_code', v_o.order_code,
    'fulfilment_status', v_o.fulfilment_status, 'payment_status', o.payment_status, 'duplicate', false) || v_effects
    into v_result from public.orders o where o.id = p_order;
  insert into public.admin_audit_log(actor_user_id, action, target_type, target_id, branch_slug, metadata)
  values (auth.uid(), 'order_refunded', 'order', p_order::text, v_o.branch_slug,
          pg_catalog.jsonb_build_object('request_key', p_key, 'reason', v_reason, 'result', v_result));
  return v_result;
end;
$function$;

CREATE OR REPLACE FUNCTION public.azal_admin_refund_effects(p_order uuid, p_reason text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_o public.orders;
  v_provider text;
  v_earn record;
  v_returned integer := 0;
  v_reversed integer := 0;
  v_claim_voided boolean := false;
  v_stripe boolean;
begin
  select * into v_o from public.orders where id = p_order;
  if v_o.payment_status <> 'paid' then raise exception 'not_paid'; end if;
  select pe.provider into v_provider from public.payment_events pe
   where pe.order_id = p_order and pe.event_type = 'payment_succeeded' order by pe.id desc limit 1;
  -- Stripe test with a known payment: refund through Stripe. Anything else that is not test money (a live
  -- provider, or a Stripe payment whose payment_intent was never recorded) is still refused, as in 0025.
  v_stripe := v_provider = 'stripe_test' and (select p.payment_intent from public.azal_order_payment(p_order) p) is not null;
  if coalesce(v_provider, 'azal-test') <> 'azal-test' and not v_stripe then raise exception 'refund_requires_provider'; end if;

  if v_stripe then
    insert into public.order_events (order_id, actor_user_id, event_type, from_status, to_status, details)
    values (p_order, auth.uid(), 'refund_due', v_o.fulfilment_status, v_o.fulfilment_status,
            pg_catalog.jsonb_build_object('amount_cents', v_o.total_cents, 'partial', false, 'reason', p_reason, 'provider', 'stripe_test'));
  else
    insert into public.payment_events (order_id, provider, provider_event_id, event_type, amount_cents)
    values (p_order, 'azal-test', 'test_refund_' || p_order, 'refund_succeeded', v_o.total_cents)
    on conflict (provider, provider_event_id) do nothing;
    update public.orders set payment_status = 'refunded', updated_at = pg_catalog.now() where id = p_order;
  end if;

  if v_o.redeemed_points > 0 and v_o.user_id is not null then
    insert into public.points_ledger (user_id, order_id, event_key, entry_type, delta_points, reason)
    values (v_o.user_id, v_o.id, 'redeem_refund:' || v_o.id, 'redeem_refund', v_o.redeemed_points,
            'Order ' || v_o.order_code || ' refunded: points returned')
    on conflict do nothing;
    if found then v_returned := v_o.redeemed_points; end if;
  end if;

  select l.user_id, l.delta_points into v_earn from public.points_ledger l
   where l.order_id = p_order and l.entry_type = 'earn' limit 1;
  if found then
    insert into public.points_ledger (user_id, order_id, event_key, entry_type, delta_points, reason)
    values (v_earn.user_id, p_order, 'earn_reversal:' || p_order, 'earn_reversal', -v_earn.delta_points,
            'Order ' || v_o.order_code || ' refunded: points taken back')
    on conflict do nothing;
    if found then v_reversed := v_earn.delta_points; end if;
  end if;

  update public.points_claims set status = 'voided' where order_id = p_order and status = 'pending';
  v_claim_voided := found;

  return pg_catalog.jsonb_build_object('refunded_cents', case when v_stripe then 0 else v_o.total_cents end,
    'refund_pending_cents', case when v_stripe then v_o.total_cents else 0 end,
    'test_mode', true, 'points_returned', v_returned, 'points_reversed', v_reversed, 'claim_voided', v_claim_voided);
end;
$function$;

drop trigger if exists order_events_refund_request on public.order_events;
CREATE TRIGGER order_events_refund_request AFTER INSERT ON public.order_events FOR EACH ROW EXECUTE FUNCTION azal_refund_request_from_event();
