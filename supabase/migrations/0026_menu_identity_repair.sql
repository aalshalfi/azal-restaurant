-- AZAL 0026: every dish the site sells has a row it can be ordered under (Claude, 2026-11-30).
-- Apply after 0020 and the provisional menu seed. Idempotent. Production needs the owner's word.
--
-- Why: the storefront sells nine dishes under the ids in menu.json (a7a10000-…-00000000000N). On a
-- database that already held the old staging sample (a2a10000-…), five of those dishes never got
-- their row. The provisional seed inserts each dish "on conflict (slug) do update", and the old sample
-- rows already held the slugs lamb-mandi, chicken-mandi, lamb-haneeth, hummus and adeni-chai. So the
-- seed updated the OLD rows in place, kept their old ids, hung the branch prices on them, and then its
-- last lines retired the whole a2a1 namespace (active = false, available = false). The result on
-- production (Muse, MUSE-REQUESTS #3, 2026-11-30): only four of nine dishes can be ordered, and an
-- order holding any of the other five is refused at checkout with "no longer available".
--
-- What this does, for each of the five dishes, only where the collision actually happened:
--   1. frees the slug on the retired sample row (renamed to "<slug>-sample-retired"; nothing deleted,
--      so past orders that point at it keep their history);
--   2. creates the dish under the id the site sells, copying every column of the old row (names in all
--      three languages, descriptions, story, badge, image, category) and making it active;
--   3. gives it its Ottawa row with the old row's price and sort order, available;
--   4. moves any option groups from the old row to the new one.
-- A database where the seed ran cleanly (no sample rows) is left exactly as it is.
--
-- No row is deleted. The four dishes that already work are not touched, so any price or availability
-- a manager set on them stays.

begin;

do $$
declare
  r record;
  v_old public.menu_items%rowtype;
  v_new jsonb;
begin
  for r in
    select * from (values
      ('lamb-mandi',    'a2a10000-0000-4000-8000-000000000001'::uuid, 'a7a10000-0000-4000-8000-000000000001'::uuid),
      ('chicken-mandi', 'a2a10000-0000-4000-8000-000000000002'::uuid, 'a7a10000-0000-4000-8000-000000000002'::uuid),
      ('lamb-haneeth',  'a2a10000-0000-4000-8000-000000000003'::uuid, 'a7a10000-0000-4000-8000-000000000003'::uuid),
      ('hummus',        'a2a10000-0000-4000-8000-000000000007'::uuid, 'a7a10000-0000-4000-8000-000000000007'::uuid),
      ('adeni-chai',    'a2a10000-0000-4000-8000-000000000008'::uuid, 'a7a10000-0000-4000-8000-000000000008'::uuid)
    ) as t(slug, old_id, new_id)
  loop
    -- Only where the old sample row still holds the slug and the real id is missing.
    select * into v_old from public.menu_items where id = r.old_id and slug = r.slug;
    if not found then continue; end if;
    if exists (select 1 from public.menu_items where id = r.new_id) then continue; end if;

    update public.menu_items set slug = r.slug || '-sample-retired', updated_at = pg_catalog.now()
     where id = r.old_id;

    v_new := pg_catalog.to_jsonb(v_old) || pg_catalog.jsonb_build_object(
      'id', r.new_id, 'slug', r.slug, 'active', true,
      'created_at', pg_catalog.now(), 'updated_at', pg_catalog.now());
    insert into public.menu_items select * from pg_catalog.jsonb_populate_record(null::public.menu_items, v_new);

    insert into public.branch_menu_items (branch_slug, menu_item_id, price_cents, available, sort_order)
    select b.branch_slug, r.new_id, b.price_cents, true, b.sort_order
      from public.branch_menu_items b where b.menu_item_id = r.old_id
    on conflict (branch_slug, menu_item_id) do nothing;

    update public.menu_item_option_groups set menu_item_id = r.new_id where menu_item_id = r.old_id;

    raise notice 'restored % under %', r.slug, r.new_id;
  end loop;
end $$;

commit;
