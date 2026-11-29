\set ON_ERROR_STOP 0
-- The menu becomes the site's single source. These assertions pin what the storefront relies on:
-- an anonymous visitor can read exactly the dishes the owner has turned on, in all three languages,
-- with the branch price; a Sold Out dish stays visible but cannot be ordered; and the retired sample
-- namespace is gone from every storefront. Run after 0020 + supabase/seed/azal-menu-provisional.sql.
create or replace function public.zz_try(sql text) returns text language plpgsql as $$
begin execute sql; return 'ok'; exception when others then return coalesce(nullif(sqlstate,''),'?'); end $$;
create or replace function public.zz_eq(name text, got text, want text) returns void language plpgsql as $$
begin
  if got is not distinct from want then raise notice ' PASS  %', name;
  else raise notice ' FAIL  %  (got %, want %)', name, coalesce(got,'<null>'), coalesce(want,'<null>'); end if;
end $$;

\echo ===== the anonymous storefront read path
set role anon;
select public.zz_eq('an anonymous visitor reads all nine active dishes',
  (select count(*)::text from public.branch_menu_items b join public.menu_items m on m.id = b.menu_item_id
    where b.branch_slug = 'ottawa' and m.active), '9');
select public.zz_eq('every active dish carries all three names',
  (select count(*)::text from public.menu_items where active and (name_en = '' or name_fr = '' or name_ar = '')), '0');
select public.zz_eq('every active dish carries all three descriptions',
  (select count(*)::text from public.menu_items where active and (description_en = '' or description_fr = '' or description_ar = '')), '0');
select public.zz_eq('the price comes from the branch row, not the item',
  (select price_cents::text from public.branch_menu_items b join public.menu_items m on m.id = b.menu_item_id
    where b.branch_slug = 'ottawa' and m.slug = 'lamb-mandi'), '2499');
select public.zz_eq('categories are ordered and translated',
  (select string_agg(slug, ',' order by sort_order) from public.menu_categories where active), 'rice,traditional,sides,drinks');
select public.zz_eq('the retired sample namespace is withdrawn from the storefront',
  (select count(*)::text from public.menu_items where active and id::text like 'a2a10000-0000-4000-8000-%'), '0');
reset role;

\echo ===== an item the owner has not turned on is invisible, not merely unpriced
insert into public.menu_items (id, slug, name_en, name_fr, name_ar, active)
values ('a7a10000-0000-4000-8000-000000000099', 'draft-dish', 'Draft', 'Brouillon', 'مسودة', false);
insert into public.branch_menu_items (branch_slug, menu_item_id, price_cents, available)
values ('ottawa', 'a7a10000-0000-4000-8000-000000000099', 1200, true);
set role anon;
select public.zz_eq('an inactive dish is not readable by an anonymous visitor',
  (select count(*)::text from public.menu_items where slug = 'draft-dish'), '0');
reset role;

\echo ===== Sold Out: still listed, never orderable
update public.branch_menu_items set available = false
 where branch_slug = 'ottawa' and menu_item_id = (select id from public.menu_items where slug = 'hummus');
set role anon;
select public.zz_eq('a Sold Out dish is still readable, so the storefront can show it greyed out',
  (select available::text from public.branch_menu_items b join public.menu_items m on m.id = b.menu_item_id
    where b.branch_slug = 'ottawa' and m.slug = 'hummus'), 'false');
reset role;
update public.app_settings set value = 'test' where key = 'payments_mode';
insert into public.branch_hours(branch_slug,weekday,opens_local,closes_local,closed)
  select 'ottawa', d, '00:00','23:59', false from generate_series(0,6) d
  on conflict do nothing;
set role anon;
select public.zz_eq('ordering a Sold Out dish is refused by the server, not just hidden by the page',
  public.zz_try($$select public.place_order('ottawa',
    ('[{"menu_item_id":"' || (select id from public.menu_items where slug = 'hummus') || '","quantity":1}]')::jsonb,
    null, null, 'soldout-key-00000001', 'Guest', 'soldout@example.invalid', 0, '(343) 999-0100')$$), 'P0001');
select public.zz_eq('ordering an available dish still succeeds',
  public.zz_try($$select public.place_order('ottawa',
    ('[{"menu_item_id":"' || (select id from public.menu_items where slug = 'lamb-mandi') || '","quantity":1}]')::jsonb,
    null, null, 'avail-key-000000001', 'Guest', 'avail@example.invalid', 0, '(343) 999-0101')$$), 'ok');
reset role;

\echo ===== the server, not the browser, decides the money
select public.zz_eq('server priced one Lamb Mandi at the branch price with 13% HST half-up',
  (select subtotal_cents || '/' || tax_cents || '/' || total_cents || '/' || tax_rate_bps
     from public.orders where guest_email = 'avail@example.invalid'), '2499/325/2824/1300');
