-- AZAL 0033: the order emails go out (Claude, 2026-12-01). Apply after 0031. Idempotent.
-- Staging freely; production only on the owner's word.
--
-- Owner, 2026-11-30 (docs/email-notifications-brief.md): every email the system makes must reach its person.
-- Until now every outbox row stayed 'blocked' (no sender existed). This migration:
--   * adds the customer emails: ORDER_CONFIRMED (paid), ORDER_ACCEPTED (kitchen accepted, promised time),
--     ORDER_READY (ready at the counter), ORDER_CANCELLED (cancelled, with its refund);
--   * queues new rows for the email-sender Edge Function instead of blocking them;
--   * never sends the old backlog: rows blocked before today become 'skipped', so no customer gets a
--     late email about an old order;
--   * holds a cancellation email until its refund is real (payment_status 'refunded'): an email never
--     claims a refund the database has not seen;
--   * gives the sender two service-role-only functions: claim a batch (with a lease, so two runs never
--     send the same row) and record the result (failures retry with growing gaps, at most 5 attempts).
-- Each order email exists at most once per (order, event): the 0009 unique key. The sender also passes the
-- row id to Resend as its Idempotency-Key, so a crash between "sent" and "recorded" cannot send twice.
-- Reservation emails are not here: reservations (0005) are not on production; they get their own step.

begin;

do $pre$
begin
  if to_regclass('public.order_outbox') is null
     or not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'orders' and column_name = 'track_token')
     or not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'orders' and column_name = 'removal_state') then
    raise exception '0033 needs 0009, 0029 and 0031 first';
  end if;
end $pre$;

-- ---------- the outbox learns the new events and states ----------
alter table public.order_outbox drop constraint if exists order_outbox_event_type_check;
alter table public.order_outbox add constraint order_outbox_event_type_check
  check (event_type in ('NEW_ORDER', 'REMOVAL_PROPOSED', 'ORDER_CONFIRMED', 'ORDER_ACCEPTED', 'ORDER_READY', 'ORDER_CANCELLED'));
alter table public.order_outbox drop constraint if exists order_outbox_status_check;
alter table public.order_outbox add constraint order_outbox_status_check
  check (status in ('blocked', 'held', 'queued', 'sending', 'sent', 'delivered', 'failed', 'skipped'));
create index if not exists order_outbox_due_idx on public.order_outbox (available_at, id)
  where status in ('queued', 'failed', 'sending');

-- The old backlog is never sent. (After this migration no row is born 'sender_disabled', so a rerun is a no-op.)
update public.order_outbox set status = 'skipped', last_error = 'backlog_before_sender'
 where status = 'blocked' and last_error = 'sender_disabled';

-- Rows that older functions still write as blocked/'sender_disabled' (0009 NEW_ORDER, 0029 REMOVAL_PROPOSED)
-- are queued as they are written, so those functions need no change.
create or replace function public.azal_outbox_queue_on_insert()
returns trigger
language plpgsql
set search_path = ''
as $fn$
begin
  if new.status = 'blocked' and new.last_error = 'sender_disabled' and new.to_email is not null then
    new.status := 'queued';
    new.last_error := null;
  end if;
  return new;
end;
$fn$;
revoke all on function public.azal_outbox_queue_on_insert() from public, anon, authenticated;
drop trigger if exists order_outbox_queue_on_insert on public.order_outbox;
create trigger order_outbox_queue_on_insert before insert on public.order_outbox
  for each row execute function public.azal_outbox_queue_on_insert();

-- ---------- what a customer email carries ----------
create or replace function public.azal_email_order_payload(p_order uuid, p_event text)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $fn$
  select pg_catalog.jsonb_build_object(
    'event_type', p_event,
    'order_id', o.id,
    'order_code', o.order_code,
    'branch_name', b.name_en,
    'customer_name', coalesce(o.guest_name, ''),
    'customer_phone', coalesce(pg_catalog.to_jsonb(o)->>'contact_phone', ''),
    'customer_note', coalesce(o.customer_note, ''),
    'asap', coalesce((pg_catalog.to_jsonb(o)->>'asap')::boolean, o.scheduled_for is null),
    'placed_at', o.placed_at,
    'pickup_at', coalesce(o.scheduled_for, o.pickup_slot),
    'ready_by', pg_catalog.to_jsonb(o)->'ready_by',
    'items', coalesce((
      select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
        'name', oi.item_name_en_snapshot,
        'quantity', oi.quantity,
        'options', coalesce((select pg_catalog.jsonb_agg(oo.option_name_en_snapshot
                              || case when oo.quantity > 1 then ' ×' || oo.quantity else '' end order by oo.id)
                             from public.order_item_options oo where oo.order_item_id = oi.id), '[]'::jsonb),
        'line_total_cents', oi.line_total_cents) order by oi.id)
      from public.order_items oi
      where oi.order_id = o.id and (pg_catalog.to_jsonb(oi)->>'removed_at') is null), '[]'::jsonb),
    'subtotal_cents', o.subtotal_cents,
    'discount_cents', coalesce(nullif(pg_catalog.to_jsonb(o)->>'discount_cents', '')::integer, 0),
    'tax_cents', o.tax_cents,
    'tip_cents', coalesce(nullif(pg_catalog.to_jsonb(o)->>'tip_cents', '')::integer, 0),
    'total_cents', o.total_cents,
    'reason', coalesce(o.cancel_reason, o.rejection_reason, ''),
    'refund_cents', coalesce((select sum(pe.amount_cents)::integer from public.payment_events pe
                               where pe.order_id = o.id and pe.event_type = 'refund_succeeded'), 0),
    'track_path', case when o.track_token is null then 'order.html'
                       else 'order.html?o=' || o.id || '&t=' || o.track_token end)
  from public.orders o join public.branches b on b.slug = o.branch_slug
  where o.id = p_order;
$fn$;
revoke all on function public.azal_email_order_payload(uuid, text) from public, anon, authenticated;

create or replace function public.azal_email_customer_address(p_order uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $fn$
  select nullif(pg_catalog.lower(pg_catalog.btrim(coalesce(o.guest_email, (select u.email from auth.users u where u.id = o.user_id)))), '')
  from public.orders o where o.id = p_order;
$fn$;
revoke all on function public.azal_email_customer_address(uuid) from public, anon, authenticated;

-- A paid order gets its tracking secret at once, so the very first email can carry the link (0031's token).
create or replace function public.azal_track_token_on_paid()
returns trigger
language plpgsql
set search_path = ''
as $fn$
begin
  if new.payment_status = 'paid' and old.payment_status is distinct from 'paid' and new.track_token is null then
    new.track_token := pg_catalog.replace(pg_catalog.gen_random_uuid()::text || pg_catalog.gen_random_uuid()::text, '-', '');
  end if;
  return new;
end;
$fn$;
revoke all on function public.azal_track_token_on_paid() from public, anon, authenticated;
drop trigger if exists orders_track_token_on_paid on public.orders;
create trigger orders_track_token_on_paid before update of payment_status on public.orders
  for each row execute function public.azal_track_token_on_paid();

-- ---------- the customer events ----------
create or replace function public.azal_enqueue_customer_emails()
returns trigger
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  v_to text;
  v_event text;
  v_status text;
  v_err text;
begin
  -- A cancelled order's refund became real: release its held email with the refunded amount.
  if new.payment_status = 'refunded' and old.payment_status is distinct from 'refunded' then
    update public.order_outbox
       set status = 'queued', last_error = null, available_at = pg_catalog.now(),
           payload = public.azal_email_order_payload(new.id, 'ORDER_CANCELLED')
     where order_id = new.id and event_type = 'ORDER_CANCELLED' and status = 'held';
  end if;

  if new.payment_status = 'paid' and old.payment_status is distinct from 'paid' then
    v_event := 'ORDER_CONFIRMED';
  elsif new.fulfilment_status is distinct from old.fulfilment_status then
    if new.fulfilment_status in ('accepted', 'preparing') and old.fulfilment_status = 'placed' then
      v_event := 'ORDER_ACCEPTED';
    elsif new.fulfilment_status = 'ready' then
      v_event := 'ORDER_READY';
    elsif new.fulfilment_status = 'cancelled' and new.payment_status in ('paid', 'refunded') then
      v_event := 'ORDER_CANCELLED';
    end if;
  end if;
  if v_event is null then return new; end if;

  v_to := public.azal_email_customer_address(new.id);
  if v_to is null then
    v_status := 'blocked'; v_err := 'recipient_not_configured';
  elsif v_event = 'ORDER_CANCELLED' and new.payment_status <> 'refunded' then
    v_status := 'held'; v_err := 'awaiting_refund';        -- released above when the refund is recorded
  else
    v_status := 'queued'; v_err := null;
  end if;

  insert into public.order_outbox (order_id, event_type, to_email, payload, status, last_error)
  values (new.id, v_event, v_to, public.azal_email_order_payload(new.id, v_event), v_status, v_err)
  on conflict (order_id, event_type) do nothing;
  return new;
end;
$fn$;
revoke all on function public.azal_enqueue_customer_emails() from public, anon, authenticated;
drop trigger if exists orders_customer_emails on public.orders;
create trigger orders_customer_emails after update of payment_status, fulfilment_status on public.orders
  for each row execute function public.azal_enqueue_customer_emails();

-- ---------- the sender's two doors (service role only) ----------
-- Claim up to p_limit due rows. Each claimed row is leased for 5 minutes: if the sender dies, the row comes
-- back after the lease and is sent again with the same Idempotency-Key. Stale customer emails are skipped:
-- an update more than 6 hours late helps nobody, and a removal question after its deadline is moot.
create or replace function public.azal_email_claim(p_limit integer default 10)
returns table (id bigint, event_type text, to_email text, payload jsonb, attempts integer)
language plpgsql
security definer
set search_path = ''
as $fn$
begin
  update public.order_outbox ob set status = 'skipped', last_error = 'stale'
   where ob.status in ('queued', 'failed', 'sending') and ob.available_at <= pg_catalog.now()
     and ((ob.event_type <> 'NEW_ORDER' and ob.created_at < pg_catalog.now() - interval '6 hours')
       or (ob.event_type = 'REMOVAL_PROPOSED' and (ob.payload->>'deadline')::timestamptz <= pg_catalog.now()));

  return query
  update public.order_outbox ob
     set status = 'sending', attempts = ob.attempts + 1, available_at = pg_catalog.now() + interval '5 minutes'
   where ob.id in (
     select x.id from public.order_outbox x
      where x.status in ('queued', 'failed', 'sending') and x.available_at <= pg_catalog.now()
        and x.attempts < 5 and x.to_email is not null
      order by (x.event_type in ('REMOVAL_PROPOSED', 'NEW_ORDER', 'ORDER_CONFIRMED', 'ORDER_CANCELLED')) desc, x.id
      limit greatest(1, least(coalesce(p_limit, 10), 50))
      for update skip locked)
  returning ob.id, ob.event_type, ob.to_email, ob.payload, ob.attempts;
end;
$fn$;
revoke all on function public.azal_email_claim(integer) from public, anon, authenticated;
grant execute on function public.azal_email_claim(integer) to service_role;

-- Record one result. Only a row this sender holds ('sending') changes. A failure waits 2, 4, 8, 16 minutes;
-- after the 5th attempt it stays 'failed' with its error, for Management to see.
create or replace function public.azal_email_result(p_id bigint, p_ok boolean, p_provider_id text default null, p_error text default null)
returns text
language plpgsql
security definer
set search_path = ''
as $fn$
declare v public.order_outbox;
begin
  select * into v from public.order_outbox where id = p_id for update;
  if not found then return 'not_found'; end if;
  if v.status <> 'sending' then return 'not_held'; end if;
  if p_ok then
    update public.order_outbox set status = 'sent', sent_at = pg_catalog.now(), last_error = null,
           provider_message_id = pg_catalog.left(p_provider_id, 200)
     where id = p_id;
    return 'sent';
  end if;
  update public.order_outbox set status = 'failed', last_error = pg_catalog.left(coalesce(p_error, 'unknown'), 500),
         available_at = pg_catalog.now() + pg_catalog.make_interval(mins => (2 ^ least(v.attempts, 4))::integer)
   where id = p_id;
  return 'failed';
end;
$fn$;
revoke all on function public.azal_email_result(bigint, boolean, text, text) from public, anon, authenticated;
grant execute on function public.azal_email_result(bigint, boolean, text, text) to service_role;

commit;
