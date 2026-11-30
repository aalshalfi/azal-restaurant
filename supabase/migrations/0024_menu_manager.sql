-- AZAL 0024: Menu manager (T-21, phase 1 of the admin rebuild) (Claude, 2026-11-29).
-- Apply after 0023. Idempotent. Staging first; production only on the owner's word.
--
-- What it gives the management screen:
--   * one read of a branch's whole menu, sold-out and retired dishes included (the public policy hides nothing
--     price-wise, but staff need retired items and the paused state too);
--   * three switches per dish and branch: Available, Sold out today (comes back by itself at the next Toronto
--     midnight), Off (until someone turns it back on);
--   * edits: per-branch price (admin, or the manager of that branch); names and descriptions in EN/FR/AR and
--     retire/restore (admin only, since a dish's name is shared by every branch).
-- Every change writes one admin_audit_log row. Nothing is deleted; order snapshots are never touched.
--
-- "Sold out today" is a time, not a job: branch_menu_items.sold_out_until. While it lies in the future the dish
-- is shown as sold out and cannot be ordered; once it passes, the dish is orderable again with no scheduler.
-- `available` stays the one switch place_order already checks; the pause is enforced at the same moment by a
-- trigger on order_items (raised inside place_order's transaction, so the whole order is refused with the code
-- the storefront already explains: item_unavailable).

alter table public.branch_menu_items
  add column if not exists sold_out_until timestamptz;

comment on column public.branch_menu_items.sold_out_until is
  'Sold out today: while in the future the dish is listed as sold out and refused at checkout. Null = no pause.';

-- Server guard for the pause. place_order's own check covers available/active; this covers sold_out_until.
create or replace function public.azal_refuse_paused_menu_item()
returns trigger
language plpgsql
security definer
set search_path = ''
as $fn$
begin
  if new.menu_item_id is not null and exists (
    select 1
    from public.orders o
    join public.branch_menu_items b on b.branch_slug = o.branch_slug and b.menu_item_id = new.menu_item_id
    where o.id = new.order_id and b.sold_out_until is not null and b.sold_out_until > pg_catalog.now()
  ) then
    raise exception 'item_unavailable' using errcode = 'P0001';
  end if;
  return new;
end;
$fn$;
revoke all on function public.azal_refuse_paused_menu_item() from public, anon, authenticated;

drop trigger if exists order_items_refuse_paused on public.order_items;
create trigger order_items_refuse_paused
  before insert on public.order_items
  for each row execute function public.azal_refuse_paused_menu_item();

-- Who may manage a branch's menu: an admin anywhere, a manager only on an assigned branch.
create or replace function public.azal_menu_can_manage(p_branch_slug text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $fn$
  select auth.uid() is not null and (public.azal_is_admin() or public.azal_manager_can_access(p_branch_slug));
$fn$;
revoke all on function public.azal_menu_can_manage(text) from public, anon;
grant execute on function public.azal_menu_can_manage(text) to authenticated;

-- The whole menu of one branch, for the management screen.
create or replace function public.azal_admin_menu(p_branch_slug text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $fn$
declare v jsonb;
begin
  if not public.azal_menu_can_manage(p_branch_slug) then raise exception 'not_allowed' using errcode = '42501'; end if;
  if not exists (select 1 from public.branches where slug = p_branch_slug) then raise exception 'unknown_branch'; end if;
  select pg_catalog.jsonb_build_object(
    'branch_slug', p_branch_slug,
    'can_edit_names', public.azal_is_admin(),
    'now', pg_catalog.now(),
    'categories', coalesce((
      select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
        'id', c.id, 'slug', c.slug, 'name_en', c.name_en, 'name_fr', c.name_fr, 'name_ar', c.name_ar,
        'sort_order', c.sort_order, 'active', c.active) order by c.sort_order, c.name_en)
      from public.menu_categories c), '[]'::jsonb),
    'items', coalesce((
      select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
        'id', m.id, 'slug', m.slug, 'category_id', m.category_id,
        'name_en', m.name_en, 'name_fr', m.name_fr, 'name_ar', m.name_ar,
        'description_en', m.description_en, 'description_fr', m.description_fr, 'description_ar', m.description_ar,
        'image_url', m.image_url, 'active', m.active, 'updated_at', m.updated_at,
        'on_branch', b.menu_item_id is not null, 'price_cents', b.price_cents, 'available', coalesce(b.available, false),
        'sold_out_until', b.sold_out_until, 'sort_order', coalesce(b.sort_order, 0))
        order by coalesce(b.sort_order, 0), m.name_en)
      from public.menu_items m
      left join public.branch_menu_items b on b.menu_item_id = m.id and b.branch_slug = p_branch_slug), '[]'::jsonb)
  ) into v;
  return v;
end;
$fn$;
revoke all on function public.azal_admin_menu(text) from public, anon;
grant execute on function public.azal_admin_menu(text) to authenticated;

-- Available / Sold out today / Off, for one dish at one branch.
create or replace function public.azal_admin_menu_set_availability(p_branch_slug text, p_item uuid, p_state text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $fn$
declare v_until timestamptz; v_avail boolean; v_old jsonb;
begin
  if not public.azal_menu_can_manage(p_branch_slug) then raise exception 'not_allowed' using errcode = '42501'; end if;
  if p_state not in ('available', 'sold_out_today', 'off') then raise exception 'invalid_state'; end if;
  select pg_catalog.jsonb_build_object('available', b.available, 'sold_out_until', b.sold_out_until) into v_old
  from public.branch_menu_items b where b.branch_slug = p_branch_slug and b.menu_item_id = p_item for update;
  if v_old is null then raise exception 'not_on_branch_menu'; end if;
  if p_state = 'sold_out_today' then
    -- The next midnight in Toronto, whatever the server's own time zone.
    v_until := ((pg_catalog.date_trunc('day', pg_catalog.now() at time zone 'America/Toronto') + interval '1 day')
                at time zone 'America/Toronto');
    v_avail := true;
  elsif p_state = 'off' then v_until := null; v_avail := false;
  else v_until := null; v_avail := true;
  end if;
  update public.branch_menu_items set available = v_avail, sold_out_until = v_until
   where branch_slug = p_branch_slug and menu_item_id = p_item;
  insert into public.admin_audit_log(actor_user_id, action, target_type, target_id, branch_slug, metadata)
  values (auth.uid(), 'menu_availability_set', 'menu_item', p_item::text, p_branch_slug,
          pg_catalog.jsonb_build_object('state', p_state, 'before', v_old, 'sold_out_until', v_until));
  return pg_catalog.jsonb_build_object('menu_item_id', p_item, 'state', p_state, 'available', v_avail, 'sold_out_until', v_until);
end;
$fn$;
revoke all on function public.azal_admin_menu_set_availability(text, uuid, text) from public, anon;
grant execute on function public.azal_admin_menu_set_availability(text, uuid, text) to authenticated;

-- Edit one dish. The price is per branch (admin or that branch's manager). Names and descriptions are shared by
-- every branch, so only an admin may change them: a null text argument means "leave as it is".
create or replace function public.azal_admin_menu_update_item(
  p_branch_slug text, p_item uuid, p_price_cents integer,
  p_name_en text default null, p_name_fr text default null, p_name_ar text default null,
  p_description_en text default null, p_description_fr text default null, p_description_ar text default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $fn$
declare v_old_price integer; v_texts boolean;
begin
  if not public.azal_menu_can_manage(p_branch_slug) then raise exception 'not_allowed' using errcode = '42501'; end if;
  v_texts := coalesce(p_name_en, p_name_fr, p_name_ar, p_description_en, p_description_fr, p_description_ar) is not null;
  if v_texts and not public.azal_is_admin() then raise exception 'not_allowed' using errcode = '42501'; end if;
  if p_price_cents is null or p_price_cents < 0 or p_price_cents > 100000 then raise exception 'invalid_price'; end if;
  if p_name_en is not null and (char_length(pg_catalog.btrim(p_name_en)) = 0 or char_length(p_name_en) > 80) then raise exception 'invalid_name'; end if;
  if p_name_fr is not null and (char_length(pg_catalog.btrim(p_name_fr)) = 0 or char_length(p_name_fr) > 80) then raise exception 'invalid_name'; end if;
  if p_name_ar is not null and char_length(p_name_ar) > 80 then raise exception 'invalid_name'; end if;
  if greatest(char_length(coalesce(p_description_en, '')), char_length(coalesce(p_description_fr, '')),
              char_length(coalesce(p_description_ar, ''))) > 600 then raise exception 'invalid_description'; end if;
  select b.price_cents into v_old_price from public.branch_menu_items b
   where b.branch_slug = p_branch_slug and b.menu_item_id = p_item for update;
  if not found then raise exception 'not_on_branch_menu'; end if;
  update public.branch_menu_items set price_cents = p_price_cents
   where branch_slug = p_branch_slug and menu_item_id = p_item;
  if v_texts then
    update public.menu_items set
      name_en = coalesce(pg_catalog.btrim(p_name_en), name_en),
      name_fr = coalesce(pg_catalog.btrim(p_name_fr), name_fr),
      name_ar = coalesce(pg_catalog.btrim(p_name_ar), name_ar),
      description_en = coalesce(pg_catalog.btrim(p_description_en), description_en),
      description_fr = coalesce(pg_catalog.btrim(p_description_fr), description_fr),
      description_ar = coalesce(pg_catalog.btrim(p_description_ar), description_ar),
      updated_at = pg_catalog.now()
    where id = p_item;
  end if;
  insert into public.admin_audit_log(actor_user_id, action, target_type, target_id, branch_slug, metadata)
  values (auth.uid(), 'menu_item_updated', 'menu_item', p_item::text, p_branch_slug,
          pg_catalog.jsonb_build_object('price_before', v_old_price, 'price_after', p_price_cents, 'texts_changed', v_texts));
  return pg_catalog.jsonb_build_object('menu_item_id', p_item, 'price_cents', p_price_cents, 'texts_changed', v_texts);
end;
$fn$;
revoke all on function public.azal_admin_menu_update_item(text, uuid, integer, text, text, text, text, text, text) from public, anon;
grant execute on function public.azal_admin_menu_update_item(text, uuid, integer, text, text, text, text, text, text) to authenticated;

-- Retire or restore a dish everywhere (admin only). Retired = hidden from new sale; history keeps its snapshots.
create or replace function public.azal_admin_menu_set_active(p_item uuid, p_active boolean)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $fn$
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
$fn$;
revoke all on function public.azal_admin_menu_set_active(uuid, boolean) from public, anon;
grant execute on function public.azal_admin_menu_set_active(uuid, boolean) to authenticated;
