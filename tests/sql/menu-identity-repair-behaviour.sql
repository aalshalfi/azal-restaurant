-- 0026 menu identity repair: behaviour tests (Claude, 2026-11-30).
-- Chain: production's own (0002 … 0020), then supabase/seed/staging-sample-menu.sql and
-- supabase/seed/azal-menu-provisional.sql in that order (which reproduces production's broken state:
-- five dishes left only under retired sample ids), then 0024, 0025 and 0026 twice.
-- run-suites.sh also runs this file WITHOUT 0026 and requires it to FAIL, so it pins the repair.
--
-- What it pins: every dish the storefront sells (the nine ids in menu.json) has an active row and an
-- available Ottawa row, and an order holding the five repaired dishes is accepted; the retired sample
-- rows are kept (nothing deleted) and stay off the storefront.
\set ON_ERROR_STOP 0
create or replace function public.zz_try(sql text) returns text language plpgsql as $$
begin execute sql; return 'ok'; exception when others then return coalesce(nullif(sqlerrm,''), sqlstate) || '|' || sqlstate; end $$;
create or replace function public.zz_eq(name text, got text, want text) returns text language sql as $$
select case when got = want or split_part(got,'|',1) = want then 'PASS  ' || name else 'FAIL  ' || name || '  (got ' || coalesce(got,'NULL') || ', want ' || want || ')' end $$;

-- Ottawa open around the clock, so the order below never depends on the hour the suite runs.
delete from public.branch_hours where branch_slug = 'ottawa';
insert into public.branch_hours(branch_slug,weekday,opens_local,closes_local,closed)
 select 'ottawa', d, '00:31','00:30', false from generate_series(0,6) d;
update public.app_settings set value = 'test' where key = 'payments_mode';

-- The ids the storefront sells (menu.json; tests/menu-source.test.mjs pins menu.json to the seed).
create temp table zz_sold(id uuid, slug text);
insert into zz_sold values
 ('a7a10000-0000-4000-8000-000000000001','lamb-mandi'),
 ('a7a10000-0000-4000-8000-000000000002','chicken-mandi'),
 ('a7a10000-0000-4000-8000-000000000003','lamb-haneeth'),
 ('a7a10000-0000-4000-8000-000000000004','yemeni-fahsa'),
 ('a7a10000-0000-4000-8000-000000000005','yemeni-saltah'),
 ('a7a10000-0000-4000-8000-000000000006','sahawiq-fresh-bread'),
 ('a7a10000-0000-4000-8000-000000000007','hummus'),
 ('a7a10000-0000-4000-8000-000000000008','adeni-chai'),
 ('a7a10000-0000-4000-8000-000000000009','fresh-mango-juice');

select zz_eq('every dish the site sells has an active row under the id it sells',
  (select count(*)::text from zz_sold s join public.menu_items m on m.id = s.id and m.slug = s.slug and m.active), '9');
select zz_eq('every dish the site sells has an available Ottawa row',
  (select count(*)::text from zz_sold s join public.branch_menu_items b on b.menu_item_id = s.id and b.branch_slug = 'ottawa' and b.available), '9');
select zz_eq('the repaired dishes keep their seed price (Lamb Mandi 24.99)',
  (select price_cents::text from public.branch_menu_items where branch_slug = 'ottawa' and menu_item_id = 'a7a10000-0000-4000-8000-000000000001'), '2499');
select zz_eq('the repaired dishes keep all three names (Hummus in Arabic)',
  (select name_ar from public.menu_items where id = 'a7a10000-0000-4000-8000-000000000007'), 'حمّص');
select zz_eq('the repaired dishes keep their category (Adeni Chai is a drink)',
  (select c.slug from public.menu_items m join public.menu_categories c on c.id = m.category_id where m.id = 'a7a10000-0000-4000-8000-000000000008'), 'drinks');
select zz_eq('an order with the five repaired dishes is accepted',
  zz_try($$select public.place_order('ottawa','[{"menu_item_id":"a7a10000-0000-4000-8000-000000000001","quantity":1},{"menu_item_id":"a7a10000-0000-4000-8000-000000000002","quantity":1},{"menu_item_id":"a7a10000-0000-4000-8000-000000000003","quantity":1},{"menu_item_id":"a7a10000-0000-4000-8000-000000000007","quantity":1},{"menu_item_id":"a7a10000-0000-4000-8000-000000000008","quantity":2}]',null,null,'zz-repair-key-0000001','Amal','repair@example.invalid',0,'(343) 999-0101')$$), 'ok');
select zz_eq('the old sample rows are kept, not deleted',
  (select count(*)::text from public.menu_items where id::text like 'a2a10000-0000-4000-8000-%'), '9');
select zz_eq('the old sample rows stay off the storefront',
  (select count(*)::text from public.menu_items where active and id::text like 'a2a10000-0000-4000-8000-%'), '0');
select zz_eq('no slug is held twice',
  (select count(*)::text from (select slug from public.menu_items group by slug having count(*) > 1) d), '0');
