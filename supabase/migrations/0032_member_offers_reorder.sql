-- AZAL 0032: the member's own choice about offers, and "Order again" (Claude, 2026-11-30).
-- Apply after 0031. Idempotent. Production needs the owner's word.
--
-- Owner, 2026-11-30 18:20 Toronto: the account stays optional and comes after the order, but membership is a
-- marketing asset: an email and a mobile let AZAL reach the customer again. Concept approved 18:21 Toronto:
-- docs/design-concepts/2026-11-30-member-v2-{mobile,desktop,join}.png.
--
-- 1. Offers consent. Canada's anti-spam law (CASL) allows a promotional email or text only with the person's
--    express consent, and the sender must be able to show when and how it was given. So:
--    * profiles.offers_email / offers_sms start FALSE. Nobody is opted in by default, and an account alone is
--      not consent.
--    * Only azal_set_offers() changes them: the member themself, signed in. The columns cannot be updated
--      directly.
--    * Every change writes a marketing_consent_events row: who, which channel, on or off, where on the site,
--      when, and the address it covered at that moment. Rows are never updated or deleted by the site.
--    Nothing here SENDS anything. A sender (email/SMS provider) is a later step that needs the owner's word.
--
-- 2. azal_reorder_lines(order): the dishes of one of the caller's OWN orders, with the options each unit
--    carried, so "Order again" can refill the bag. The page checks each dish against today's menu and names
--    what is no longer there; nothing is ordered until the guest checks out and pays as usual. Removed lines
--    (0029) are left out. Optional columns are read through to_jsonb() so this also runs on production,
--    where 0021-0023 (Arabic names, option ids) are not applied.

begin;

alter table public.profiles add column if not exists offers_email boolean not null default false;
alter table public.profiles add column if not exists offers_sms boolean not null default false;
comment on column public.profiles.offers_email is 'Express consent to promotional email (CASL). Changed only through azal_set_offers().';
comment on column public.profiles.offers_sms is 'Express consent to promotional text messages (CASL). Changed only through azal_set_offers().';
revoke update (offers_email, offers_sms) on table public.profiles from anon, authenticated;

create table if not exists public.marketing_consent_events (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  channel text not null check (channel in ('email', 'sms')),
  granted boolean not null,
  source text not null check (source in ('join_after_order', 'join', 'profile')),
  address text,
  created_at timestamptz not null default now()
);
comment on table public.marketing_consent_events is 'CASL record: every change of a member''s offers consent, append-only.';
create index if not exists marketing_consent_events_user on public.marketing_consent_events (user_id, created_at);
alter table public.marketing_consent_events enable row level security;
revoke all on table public.marketing_consent_events from anon, authenticated;
-- Management reads the record (who agreed, and when); nobody writes it except azal_set_offers().
do $azal_0032_pol$ begin
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'marketing_consent_events' and policyname = 'consent_events_admin_read') then
    create policy consent_events_admin_read on public.marketing_consent_events for select to authenticated
      using (exists (select 1 from public.user_roles r where r.user_id = auth.uid() and r.role = 'admin'));
  end if;
end $azal_0032_pol$;
grant select on table public.marketing_consent_events to authenticated;

create or replace function public.azal_set_offers(p_email boolean, p_sms boolean, p_source text default 'profile')
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_p record;
  v_mail text;
begin
  if v_uid is null then raise exception 'not_signed_in' using errcode = '42501'; end if;
  if p_source is null or p_source not in ('join_after_order', 'join', 'profile') then raise exception 'invalid_source' using errcode = '22023'; end if;
  select offers_email, offers_sms, phone into v_p from public.profiles where id = v_uid for update;
  if not found then raise exception 'no_profile' using errcode = 'P0002'; end if;
  -- A text needs a number to go to.
  if p_sms is true and v_p.phone is null then raise exception 'no_phone' using errcode = '22023'; end if;
  select u.email into v_mail from auth.users u where u.id = v_uid;
  if p_email is not null and p_email is distinct from v_p.offers_email then
    update public.profiles set offers_email = p_email where id = v_uid;
    insert into public.marketing_consent_events (user_id, channel, granted, source, address) values (v_uid, 'email', p_email, p_source, v_mail);
  end if;
  if p_sms is not null and p_sms is distinct from v_p.offers_sms then
    update public.profiles set offers_sms = p_sms where id = v_uid;
    insert into public.marketing_consent_events (user_id, channel, granted, source, address) values (v_uid, 'sms', p_sms, p_source, v_p.phone);
  end if;
  return (select jsonb_build_object('offers_email', p.offers_email, 'offers_sms', p.offers_sms) from public.profiles p where p.id = v_uid);
end $$;
revoke all on function public.azal_set_offers(boolean, boolean, text) from public, anon;
grant execute on function public.azal_set_offers(boolean, boolean, text) to authenticated;

create or replace function public.azal_reorder_lines(p_order uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null or p_order is null or not exists (select 1 from public.orders o where o.id = p_order and o.user_id = v_uid) then
    raise exception 'order_not_found' using errcode = 'P0002';
  end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'menu_item_id', oi.menu_item_id,
      'quantity', oi.quantity,
      'name_en', oi.item_name_en_snapshot,
      'name_fr', coalesce(oi.item_name_fr_snapshot, oi.item_name_en_snapshot),
      'name_ar', coalesce(nullif(to_jsonb(oi)->>'item_name_ar_snapshot', ''), oi.item_name_en_snapshot),
      'options', coalesce((
        select jsonb_agg(jsonb_build_object('option_id', to_jsonb(x)->>'option_id', 'quantity', coalesce((to_jsonb(x)->>'quantity')::integer, 1)))
          from public.order_item_options x
         where x.order_item_id = oi.id and to_jsonb(x)->>'option_id' is not null), '[]'::jsonb)
    ) order by oi.id)
      from public.order_items oi
     where oi.order_id = p_order and oi.menu_item_id is not null and to_jsonb(oi)->>'removed_at' is null), '[]'::jsonb);
end $$;
revoke all on function public.azal_reorder_lines(uuid) from public, anon;
grant execute on function public.azal_reorder_lines(uuid) to authenticated;

commit;
