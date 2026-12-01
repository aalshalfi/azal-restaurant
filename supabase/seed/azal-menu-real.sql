-- AZAL real menu seed — owner-provided (2026-11-29), built from MENU-DATA.md, the owner's
-- content source for the December content swap. Re-runnable: every statement keys on the slug
-- or the primary key.
--
-- PRICES AND DISHES ARE THE RESTAURANT'S ACTUAL MENU, exactly as currently offered
-- (MENU-DATA.md): 45 items in 7 sections, prices in CAD cents, before tax. This file is the
-- real-data counterpart of azal-menu-provisional.sql and replaces it as the build source when
-- adopted: repoint the seed path in tools/build-menu.mjs (one line) and re-run it to
-- regenerate menu.json and menu-data.js. Four dishes keep the provisional seed's ids
-- (lamb-mandi, chicken-mandi, hummus, adeni-chai) so the two files agree on identity.
--
-- Run after 0020 (the trilingual columns). The five provisional-only dishes are retired at
-- the end of this file, and the old sample namespace with them, so running this seed after
-- the provisional one leaves exactly the real menu active.
--
-- Photographs (2026-12-01): 42 dishes point at assets/dishes/<slug>.jpg, the restaurant's own
-- photographs from the owner's photo set (added by Muse, MUSE-REQUESTS #19 Part B; 1200x1200).
-- Stock imagery is deliberately not used. Three dishes have no photograph yet: Tuna Salta,
-- Shrimp Mandi Burrito, Chicken Mandi Special Deal; the menu shows a quiet placeholder for them.
--
-- Editorial fields: badge is empty everywhere. Story and pronunciation are carried over
-- (2026-12-01) for the eight dishes that already had them published on the site under the
-- provisional seed: lamb-mandi, chicken-mandi, haneeth-lamb, salta, fahsa, hummus, adeni-chai,
-- mango-juice (pronunciation on all but mango-juice). The text is the same, word for word;
-- nothing new is written here. The other dishes stay empty until that copy is written.
--
-- Option groups: the current schema has no option-group tables (they arrive with the admin
-- menu manager, T-21) and place_order carries item + quantity only. The complete option
-- data from MENU-DATA.md is therefore recorded in structured comments at the end of this
-- file, per item slug and in all three languages, ready to lift into the option tables
-- unchanged.
--
-- Operating hours are written to branch_hours at the end, in the published form:
-- Mon–Fri 11:00–21:00 · Sat 12:00–22:00 · Sun 12:00–21:00 (America/Toronto).

begin;

insert into public.branches (slug, name_en, name_fr, city, timezone, tax_rate_bps)
values ('ottawa', 'AZAL Ottawa', 'AZAL Ottawa', 'Ottawa', 'America/Toronto', 1300)
on conflict (slug) do nothing;

insert into public.menu_categories (slug, name_en, name_fr, name_ar, sort_order, active)
values ('special-offers', 'Special Offers', 'Offres spéciales', 'عروض خاصة', 10, true)
on conflict (slug) do update set name_en = excluded.name_en, name_fr = excluded.name_fr,
  name_ar = excluded.name_ar, sort_order = excluded.sort_order, active = true;
insert into public.menu_categories (slug, name_en, name_fr, name_ar, sort_order, active)
values ('appetizers', 'Appetizers', 'Entrées', 'مقبّلات', 20, true)
on conflict (slug) do update set name_en = excluded.name_en, name_fr = excluded.name_fr,
  name_ar = excluded.name_ar, sort_order = excluded.sort_order, active = true;
insert into public.menu_categories (slug, name_en, name_fr, name_ar, sort_order, active)
values ('breakfast', 'Yemeni Breakfast', 'Petit-déjeuner yéménite', 'فطور يمني', 30, true)
on conflict (slug) do update set name_en = excluded.name_en, name_fr = excluded.name_fr,
  name_ar = excluded.name_ar, sort_order = excluded.sort_order, active = true;
insert into public.menu_categories (slug, name_en, name_fr, name_ar, sort_order, active)
values ('mains', 'Main Dishes', 'Plats principaux', 'أطباق رئيسية', 40, true)
on conflict (slug) do update set name_en = excluded.name_en, name_fr = excluded.name_fr,
  name_ar = excluded.name_ar, sort_order = excluded.sort_order, active = true;
insert into public.menu_categories (slug, name_en, name_fr, name_ar, sort_order, active)
values ('burritos', 'Mandi Burrito', 'Burritos mandi', 'بوريتو المندي', 50, true)
on conflict (slug) do update set name_en = excluded.name_en, name_fr = excluded.name_fr,
  name_ar = excluded.name_ar, sort_order = excluded.sort_order, active = true;
insert into public.menu_categories (slug, name_en, name_fr, name_ar, sort_order, active)
values ('desserts', 'Desserts', 'Desserts', 'حلويات', 60, true)
on conflict (slug) do update set name_en = excluded.name_en, name_fr = excluded.name_fr,
  name_ar = excluded.name_ar, sort_order = excluded.sort_order, active = true;
insert into public.menu_categories (slug, name_en, name_fr, name_ar, sort_order, active)
values ('beverages', 'Beverages', 'Boissons', 'مشروبات', 70, true)
on conflict (slug) do update set name_en = excluded.name_en, name_fr = excluded.name_fr,
  name_ar = excluded.name_ar, sort_order = excluded.sort_order, active = true;

-- Free the slugs that the retired staging sample (a2a10000-…) still holds, so every dish below is created
-- under the id the site sells instead of updating the old sample row in place (0026 repairs databases
-- where that already happened; MUSE-REQUESTS #3, 2026-11-30).
update public.menu_items set slug = slug || '-sample-retired', updated_at = now()
 where id::text like 'a2a10000-0000-4000-8000-%' and slug not like '%-sample-retired';

insert into public.menu_items (id, category_id, slug, name_en, name_fr, name_ar,
  description_en, description_fr, description_ar,
  pronunciation_en, pronunciation_fr, pronunciation_ar,
  story_en, story_fr, story_ar, badge_en, badge_fr, badge_ar, image_url, active)
values ('a7a10000-0000-4000-8000-000000000101', (select id from public.menu_categories where slug = 'special-offers'), 'lamb-mandi-special-deal',
  'Lamb Mandi Special Deal', 'Offre spéciale Mandi d’agneau', 'عرض المندي الخاص باللحم',
  '150g of tender, aromatic Mandi lamb served with fragrant Mandi rice, fresh salad, and Yemeni vegetable stew (Tabeekh).', '150 g d’agneau Mandi tendre et parfumé, servi avec du riz Mandi parfumé, une salade fraîche et le ragoût de légumes yéménite (Tabeekh).', '150 غراماً من لحم المندي الطري المعطّر، يُقدَّم مع أرز مندي معطّر وسلطة طازجة وطبيخ خضار يمني.',
  '', '', '',
  '', '', '', '', '', '', 'assets/dishes/lamb-mandi-special-deal.jpg', true)
on conflict (slug) do update set category_id = excluded.category_id,
  name_en = excluded.name_en, name_fr = excluded.name_fr, name_ar = excluded.name_ar,
  description_en = excluded.description_en, description_fr = excluded.description_fr,
  description_ar = excluded.description_ar, pronunciation_en = excluded.pronunciation_en,
  pronunciation_fr = excluded.pronunciation_fr, pronunciation_ar = excluded.pronunciation_ar,
  story_en = excluded.story_en, story_fr = excluded.story_fr, story_ar = excluded.story_ar,
  badge_en = excluded.badge_en, badge_fr = excluded.badge_fr, badge_ar = excluded.badge_ar,
  image_url = excluded.image_url, active = true, updated_at = now();
insert into public.branch_menu_items (branch_slug, menu_item_id, price_cents, available, sort_order)
values ('ottawa', (select id from public.menu_items where slug = 'lamb-mandi-special-deal'), 1495, true, 10)
on conflict (branch_slug, menu_item_id) do update set price_cents = excluded.price_cents,
  available = excluded.available, sort_order = excluded.sort_order;

insert into public.menu_items (id, category_id, slug, name_en, name_fr, name_ar,
  description_en, description_fr, description_ar,
  pronunciation_en, pronunciation_fr, pronunciation_ar,
  story_en, story_fr, story_ar, badge_en, badge_fr, badge_ar, image_url, active)
values ('a7a10000-0000-4000-8000-000000000102', (select id from public.menu_categories where slug = 'special-offers'), 'chicken-mandi-special-deal',
  'Chicken Mandi Special Deal', 'Offre spéciale Mandi au poulet', 'عرض المندي الخاص بالدجاج',
  'A quarter chicken seasoned with traditional Yemeni spices, served with fragrant Mandi rice, fresh salad, and Yemeni vegetable stew (Tabeekh).', 'Un quart de poulet assaisonné aux épices yéménites traditionnelles, servi avec du riz Mandi parfumé, une salade fraîche et le ragoût de légumes yéménite (Tabeekh).', 'ربع دجاجة متبّلة بالبهارات اليمنية التقليدية، تُقدَّم مع أرز مندي معطّر وسلطة طازجة وطبيخ خضار يمني.',
  '', '', '',
  '', '', '', '', '', '', '', true)
on conflict (slug) do update set category_id = excluded.category_id,
  name_en = excluded.name_en, name_fr = excluded.name_fr, name_ar = excluded.name_ar,
  description_en = excluded.description_en, description_fr = excluded.description_fr,
  description_ar = excluded.description_ar, pronunciation_en = excluded.pronunciation_en,
  pronunciation_fr = excluded.pronunciation_fr, pronunciation_ar = excluded.pronunciation_ar,
  story_en = excluded.story_en, story_fr = excluded.story_fr, story_ar = excluded.story_ar,
  badge_en = excluded.badge_en, badge_fr = excluded.badge_fr, badge_ar = excluded.badge_ar,
  image_url = excluded.image_url, active = true, updated_at = now();
insert into public.branch_menu_items (branch_slug, menu_item_id, price_cents, available, sort_order)
values ('ottawa', (select id from public.menu_items where slug = 'chicken-mandi-special-deal'), 1495, true, 20)
on conflict (branch_slug, menu_item_id) do update set price_cents = excluded.price_cents,
  available = excluded.available, sort_order = excluded.sort_order;

insert into public.menu_items (id, category_id, slug, name_en, name_fr, name_ar,
  description_en, description_fr, description_ar,
  pronunciation_en, pronunciation_fr, pronunciation_ar,
  story_en, story_fr, story_ar, badge_en, badge_fr, badge_ar, image_url, active)
values ('a7a10000-0000-4000-8000-000000000103', (select id from public.menu_categories where slug = 'appetizers'), 'maraq',
  'Maraq', 'Maraq (bouillon d’agneau)', 'مرق',
  'Traditional Yemeni lamb broth, rich in savory flavor.', 'Bouillon d’agneau yéménite traditionnel, riche et savoureux.', 'مرق لحم يمني تقليدي، غني بالنكهة.',
  '', '', '',
  '', '', '', '', '', '', 'assets/dishes/maraq.jpg', true)
on conflict (slug) do update set category_id = excluded.category_id,
  name_en = excluded.name_en, name_fr = excluded.name_fr, name_ar = excluded.name_ar,
  description_en = excluded.description_en, description_fr = excluded.description_fr,
  description_ar = excluded.description_ar, pronunciation_en = excluded.pronunciation_en,
  pronunciation_fr = excluded.pronunciation_fr, pronunciation_ar = excluded.pronunciation_ar,
  story_en = excluded.story_en, story_fr = excluded.story_fr, story_ar = excluded.story_ar,
  badge_en = excluded.badge_en, badge_fr = excluded.badge_fr, badge_ar = excluded.badge_ar,
  image_url = excluded.image_url, active = true, updated_at = now();
insert into public.branch_menu_items (branch_slug, menu_item_id, price_cents, available, sort_order)
values ('ottawa', (select id from public.menu_items where slug = 'maraq'), 475, true, 30)
on conflict (branch_slug, menu_item_id) do update set price_cents = excluded.price_cents,
  available = excluded.available, sort_order = excluded.sort_order;

insert into public.menu_items (id, category_id, slug, name_en, name_fr, name_ar,
  description_en, description_fr, description_ar,
  pronunciation_en, pronunciation_fr, pronunciation_ar,
  story_en, story_fr, story_ar, badge_en, badge_fr, badge_ar, image_url, active)
values ('a7a10000-0000-4000-8000-000000000104', (select id from public.menu_categories where slug = 'appetizers'), 'oat-soup',
  'Oat Soup', 'Soupe d’avoine', 'شوربة الشوفان',
  'Hearty oat soup prepared with a sautéed base of onions, tomatoes, garlic, and tomato paste, seasoned with traditional Yemeni spices.', 'Soupe d’avoine consistante, préparée sur une base revenue d’oignons, de tomates, d’ail et de concentré de tomate, assaisonnée aux épices yéménites traditionnelles.', 'شوربة شوفان دسمة تُحضَّر على قاعدة مقلية من البصل والطماطم والثوم ومعجون الطماطم، متبّلة بالبهارات اليمنية التقليدية.',
  '', '', '',
  '', '', '', '', '', '', 'assets/dishes/oat-soup.jpg', true)
on conflict (slug) do update set category_id = excluded.category_id,
  name_en = excluded.name_en, name_fr = excluded.name_fr, name_ar = excluded.name_ar,
  description_en = excluded.description_en, description_fr = excluded.description_fr,
  description_ar = excluded.description_ar, pronunciation_en = excluded.pronunciation_en,
  pronunciation_fr = excluded.pronunciation_fr, pronunciation_ar = excluded.pronunciation_ar,
  story_en = excluded.story_en, story_fr = excluded.story_fr, story_ar = excluded.story_ar,
  badge_en = excluded.badge_en, badge_fr = excluded.badge_fr, badge_ar = excluded.badge_ar,
  image_url = excluded.image_url, active = true, updated_at = now();
insert into public.branch_menu_items (branch_slug, menu_item_id, price_cents, available, sort_order)
values ('ottawa', (select id from public.menu_items where slug = 'oat-soup'), 595, true, 40)
on conflict (branch_slug, menu_item_id) do update set price_cents = excluded.price_cents,
  available = excluded.available, sort_order = excluded.sort_order;

insert into public.menu_items (id, category_id, slug, name_en, name_fr, name_ar,
  description_en, description_fr, description_ar,
  pronunciation_en, pronunciation_fr, pronunciation_ar,
  story_en, story_fr, story_ar, badge_en, badge_fr, badge_ar, image_url, active)
values ('a7a10000-0000-4000-8000-000000000105', (select id from public.menu_categories where slug = 'appetizers'), 'tabeekh',
  'Tabeekh', 'Tabeekh (ragoût de légumes)', 'طبيخ',
  'Traditional Yemeni vegetable stew with potatoes, carrots, zucchini, and bell peppers simmered in a savory tomato sauce with Yemeni spices.', 'Ragoût de légumes yéménite traditionnel : pommes de terre, carottes, courgettes et poivrons mijotés dans une sauce tomate savoureuse aux épices yéménites.', 'طبيخ خضار يمني تقليدي: بطاطس وجزر وكوسا وفلفل رومي تُطهى على مهل في صلصة طماطم متبّلة بالبهارات اليمنية.',
  '', '', '',
  '', '', '', '', '', '', 'assets/dishes/tabeekh.jpg', true)
on conflict (slug) do update set category_id = excluded.category_id,
  name_en = excluded.name_en, name_fr = excluded.name_fr, name_ar = excluded.name_ar,
  description_en = excluded.description_en, description_fr = excluded.description_fr,
  description_ar = excluded.description_ar, pronunciation_en = excluded.pronunciation_en,
  pronunciation_fr = excluded.pronunciation_fr, pronunciation_ar = excluded.pronunciation_ar,
  story_en = excluded.story_en, story_fr = excluded.story_fr, story_ar = excluded.story_ar,
  badge_en = excluded.badge_en, badge_fr = excluded.badge_fr, badge_ar = excluded.badge_ar,
  image_url = excluded.image_url, active = true, updated_at = now();
insert into public.branch_menu_items (branch_slug, menu_item_id, price_cents, available, sort_order)
values ('ottawa', (select id from public.menu_items where slug = 'tabeekh'), 715, true, 50)
on conflict (branch_slug, menu_item_id) do update set price_cents = excluded.price_cents,
  available = excluded.available, sort_order = excluded.sort_order;

insert into public.menu_items (id, category_id, slug, name_en, name_fr, name_ar,
  description_en, description_fr, description_ar,
  pronunciation_en, pronunciation_fr, pronunciation_ar,
  story_en, story_fr, story_ar, badge_en, badge_fr, badge_ar, image_url, active)
values ('a7a10000-0000-4000-8000-000000000106', (select id from public.menu_categories where slug = 'appetizers'), 'lentil-soup',
  'Lentil Soup', 'Soupe de lentilles', 'شوربة العدس',
  'Comforting lentil soup, slowly simmered until tender and full of flavor.', 'Soupe de lentilles réconfortante, mijotée lentement jusqu’à être fondante et pleine de saveur.', 'شوربة عدس دافئة تُطهى على مهل حتى تطرى وتمتلئ بالنكهة.',
  '', '', '',
  '', '', '', '', '', '', 'assets/dishes/lentil-soup.jpg', true)
on conflict (slug) do update set category_id = excluded.category_id,
  name_en = excluded.name_en, name_fr = excluded.name_fr, name_ar = excluded.name_ar,
  description_en = excluded.description_en, description_fr = excluded.description_fr,
  description_ar = excluded.description_ar, pronunciation_en = excluded.pronunciation_en,
  pronunciation_fr = excluded.pronunciation_fr, pronunciation_ar = excluded.pronunciation_ar,
  story_en = excluded.story_en, story_fr = excluded.story_fr, story_ar = excluded.story_ar,
  badge_en = excluded.badge_en, badge_fr = excluded.badge_fr, badge_ar = excluded.badge_ar,
  image_url = excluded.image_url, active = true, updated_at = now();
insert into public.branch_menu_items (branch_slug, menu_item_id, price_cents, available, sort_order)
values ('ottawa', (select id from public.menu_items where slug = 'lentil-soup'), 715, true, 60)
on conflict (branch_slug, menu_item_id) do update set price_cents = excluded.price_cents,
  available = excluded.available, sort_order = excluded.sort_order;

insert into public.menu_items (id, category_id, slug, name_en, name_fr, name_ar,
  description_en, description_fr, description_ar,
  pronunciation_en, pronunciation_fr, pronunciation_ar,
  story_en, story_fr, story_ar, badge_en, badge_fr, badge_ar, image_url, active)
values ('a7a10000-0000-4000-8000-000000000107', (select id from public.menu_categories where slug = 'appetizers'), 'okra',
  'Okra', 'Okra (gombo)', 'بامية',
  'Tender okra cooked with onions, garlic, cumin, herbs, and aromatic spices.', 'Gombo tendre cuisiné avec oignons, ail, cumin, herbes et épices aromatiques.', 'بامية طرية تُطهى مع البصل والثوم والكمون والأعشاب والبهارات العطرية.',
  '', '', '',
  '', '', '', '', '', '', 'assets/dishes/okra.jpg', true)
on conflict (slug) do update set category_id = excluded.category_id,
  name_en = excluded.name_en, name_fr = excluded.name_fr, name_ar = excluded.name_ar,
  description_en = excluded.description_en, description_fr = excluded.description_fr,
  description_ar = excluded.description_ar, pronunciation_en = excluded.pronunciation_en,
  pronunciation_fr = excluded.pronunciation_fr, pronunciation_ar = excluded.pronunciation_ar,
  story_en = excluded.story_en, story_fr = excluded.story_fr, story_ar = excluded.story_ar,
  badge_en = excluded.badge_en, badge_fr = excluded.badge_fr, badge_ar = excluded.badge_ar,
  image_url = excluded.image_url, active = true, updated_at = now();
insert into public.branch_menu_items (branch_slug, menu_item_id, price_cents, available, sort_order)
values ('ottawa', (select id from public.menu_items where slug = 'okra'), 715, true, 70)
on conflict (branch_slug, menu_item_id) do update set price_cents = excluded.price_cents,
  available = excluded.available, sort_order = excluded.sort_order;

insert into public.menu_items (id, category_id, slug, name_en, name_fr, name_ar,
  description_en, description_fr, description_ar,
  pronunciation_en, pronunciation_fr, pronunciation_ar,
  story_en, story_fr, story_ar, badge_en, badge_fr, badge_ar, image_url, active)
values ('a7a10000-0000-4000-8000-000000000108', (select id from public.menu_categories where slug = 'appetizers'), 'mulukhiyah',
  'Mulukhiyah (Jute Mallow)', 'Mulukhiyah (corète)', 'ملوخية',
  'Finely chopped jute mallow leaves simmered in a savory broth with garlic, onions, and traditional spices.', 'Feuilles de corète finement hachées, mijotées dans un bouillon savoureux avec ail, oignons et épices traditionnelles.', 'أوراق ملوخية مفرومة ناعماً تُطهى في مرق متبّل مع الثوم والبصل والبهارات التقليدية.',
  '', '', '',
  '', '', '', '', '', '', 'assets/dishes/mulukhiyah.jpg', true)
on conflict (slug) do update set category_id = excluded.category_id,
  name_en = excluded.name_en, name_fr = excluded.name_fr, name_ar = excluded.name_ar,
  description_en = excluded.description_en, description_fr = excluded.description_fr,
  description_ar = excluded.description_ar, pronunciation_en = excluded.pronunciation_en,
  pronunciation_fr = excluded.pronunciation_fr, pronunciation_ar = excluded.pronunciation_ar,
  story_en = excluded.story_en, story_fr = excluded.story_fr, story_ar = excluded.story_ar,
  badge_en = excluded.badge_en, badge_fr = excluded.badge_fr, badge_ar = excluded.badge_ar,
  image_url = excluded.image_url, active = true, updated_at = now();
insert into public.branch_menu_items (branch_slug, menu_item_id, price_cents, available, sort_order)
values ('ottawa', (select id from public.menu_items where slug = 'mulukhiyah'), 715, true, 80)
on conflict (branch_slug, menu_item_id) do update set price_cents = excluded.price_cents,
  available = excluded.available, sort_order = excluded.sort_order;

insert into public.menu_items (id, category_id, slug, name_en, name_fr, name_ar,
  description_en, description_fr, description_ar,
  pronunciation_en, pronunciation_fr, pronunciation_ar,
  story_en, story_fr, story_ar, badge_en, badge_fr, badge_ar, image_url, active)
values ('a7a10000-0000-4000-8000-000000000007', (select id from public.menu_categories where slug = 'appetizers'), 'hummus',
  'Hummus', 'Houmous', 'حمّص',
  'Creamy hummus made from chickpeas blended with tahini, fresh lemon juice, and garlic.', 'Houmous crémeux de pois chiches mixés avec tahini, jus de citron frais et ail.', 'حمّص كريمي من الحمّص المهروس مع الطحينة وعصير الليمون الطازج والثوم.',
  'HOOM-moos', 'HOU-mous', '',
  'A dish many cuisines share, here a gentle starter to the table beside the Yemeni plates.', 'Un plat que se partagent bien des cuisines ; ici, une entrée douce aux côtés des plats yéménites.', 'طبق تعرفه مطابخ كثيرة، وهو هنا مقبّلة خفيفة إلى جانب الأطباق اليمنية.', '', '', '', 'assets/dishes/hummus.jpg', true)
on conflict (slug) do update set category_id = excluded.category_id,
  name_en = excluded.name_en, name_fr = excluded.name_fr, name_ar = excluded.name_ar,
  description_en = excluded.description_en, description_fr = excluded.description_fr,
  description_ar = excluded.description_ar, pronunciation_en = excluded.pronunciation_en,
  pronunciation_fr = excluded.pronunciation_fr, pronunciation_ar = excluded.pronunciation_ar,
  story_en = excluded.story_en, story_fr = excluded.story_fr, story_ar = excluded.story_ar,
  badge_en = excluded.badge_en, badge_fr = excluded.badge_fr, badge_ar = excluded.badge_ar,
  image_url = excluded.image_url, active = true, updated_at = now();
insert into public.branch_menu_items (branch_slug, menu_item_id, price_cents, available, sort_order)
values ('ottawa', (select id from public.menu_items where slug = 'hummus'), 835, true, 90)
on conflict (branch_slug, menu_item_id) do update set price_cents = excluded.price_cents,
  available = excluded.available, sort_order = excluded.sort_order;

insert into public.menu_items (id, category_id, slug, name_en, name_fr, name_ar,
  description_en, description_fr, description_ar,
  pronunciation_en, pronunciation_fr, pronunciation_ar,
  story_en, story_fr, story_ar, badge_en, badge_fr, badge_ar, image_url, active)
values ('a7a10000-0000-4000-8000-000000000109', (select id from public.menu_categories where slug = 'appetizers'), 'green-salad',
  'Green Salad', 'Salade verte', 'سلطة خضراء',
  'Fresh and crisp lettuce, tomatoes, cucumbers, and grated carrots.', 'Laitue fraîche et croquante, tomates, concombres et carottes râpées.', 'خس طازج مقرمش وطماطم وخيار وجزر مبشور.',
  '', '', '',
  '', '', '', '', '', '', 'assets/dishes/green-salad.jpg', true)
on conflict (slug) do update set category_id = excluded.category_id,
  name_en = excluded.name_en, name_fr = excluded.name_fr, name_ar = excluded.name_ar,
  description_en = excluded.description_en, description_fr = excluded.description_fr,
  description_ar = excluded.description_ar, pronunciation_en = excluded.pronunciation_en,
  pronunciation_fr = excluded.pronunciation_fr, pronunciation_ar = excluded.pronunciation_ar,
  story_en = excluded.story_en, story_fr = excluded.story_fr, story_ar = excluded.story_ar,
  badge_en = excluded.badge_en, badge_fr = excluded.badge_fr, badge_ar = excluded.badge_ar,
  image_url = excluded.image_url, active = true, updated_at = now();
insert into public.branch_menu_items (branch_slug, menu_item_id, price_cents, available, sort_order)
values ('ottawa', (select id from public.menu_items where slug = 'green-salad'), 1195, true, 100)
on conflict (branch_slug, menu_item_id) do update set price_cents = excluded.price_cents,
  available = excluded.available, sort_order = excluded.sort_order;

insert into public.menu_items (id, category_id, slug, name_en, name_fr, name_ar,
  description_en, description_fr, description_ar,
  pronunciation_en, pronunciation_fr, pronunciation_ar,
  story_en, story_fr, story_ar, badge_en, badge_fr, badge_ar, image_url, active)
values ('a7a10000-0000-4000-8000-000000000110', (select id from public.menu_categories where slug = 'appetizers'), 'fattoush',
  'Fattoush', 'Fattoush', 'فتوش',
  'A refreshing Middle Eastern salad with lettuce, tomatoes, cucumbers, and toasted bread.', 'Une salade moyen-orientale rafraîchissante : laitue, tomates, concombres et pain grillé.', 'سلطة شرق أوسطية منعشة: خس وطماطم وخيار وخبز محمّص.',
  '', '', '',
  '', '', '', '', '', '', 'assets/dishes/fattoush.jpg', true)
on conflict (slug) do update set category_id = excluded.category_id,
  name_en = excluded.name_en, name_fr = excluded.name_fr, name_ar = excluded.name_ar,
  description_en = excluded.description_en, description_fr = excluded.description_fr,
  description_ar = excluded.description_ar, pronunciation_en = excluded.pronunciation_en,
  pronunciation_fr = excluded.pronunciation_fr, pronunciation_ar = excluded.pronunciation_ar,
  story_en = excluded.story_en, story_fr = excluded.story_fr, story_ar = excluded.story_ar,
  badge_en = excluded.badge_en, badge_fr = excluded.badge_fr, badge_ar = excluded.badge_ar,
  image_url = excluded.image_url, active = true, updated_at = now();
insert into public.branch_menu_items (branch_slug, menu_item_id, price_cents, available, sort_order)
values ('ottawa', (select id from public.menu_items where slug = 'fattoush'), 1435, true, 110)
on conflict (branch_slug, menu_item_id) do update set price_cents = excluded.price_cents,
  available = excluded.available, sort_order = excluded.sort_order;

insert into public.menu_items (id, category_id, slug, name_en, name_fr, name_ar,
  description_en, description_fr, description_ar,
  pronunciation_en, pronunciation_fr, pronunciation_ar,
  story_en, story_fr, story_ar, badge_en, badge_fr, badge_ar, image_url, active)
values ('a7a10000-0000-4000-8000-000000000111', (select id from public.menu_categories where slug = 'appetizers'), 'cucumber-yogurt',
  'Cucumber Yogurt', 'Yaourt au concombre', 'زبادي بالخيار',
  'Cool, creamy yogurt mixed with finely chopped cucumbers, garlic, lemon juice, and salt.', 'Yaourt frais et crémeux mêlé de concombres finement hachés, d’ail, de jus de citron et de sel.', 'زبادي بارد كريمي مخلوط بخيار مفروم ناعماً وثوم وعصير ليمون وملح.',
  '', '', '',
  '', '', '', '', '', '', 'assets/dishes/cucumber-yogurt.jpg', true)
on conflict (slug) do update set category_id = excluded.category_id,
  name_en = excluded.name_en, name_fr = excluded.name_fr, name_ar = excluded.name_ar,
  description_en = excluded.description_en, description_fr = excluded.description_fr,
  description_ar = excluded.description_ar, pronunciation_en = excluded.pronunciation_en,
  pronunciation_fr = excluded.pronunciation_fr, pronunciation_ar = excluded.pronunciation_ar,
  story_en = excluded.story_en, story_fr = excluded.story_fr, story_ar = excluded.story_ar,
  badge_en = excluded.badge_en, badge_fr = excluded.badge_fr, badge_ar = excluded.badge_ar,
  image_url = excluded.image_url, active = true, updated_at = now();
insert into public.branch_menu_items (branch_slug, menu_item_id, price_cents, available, sort_order)
values ('ottawa', (select id from public.menu_items where slug = 'cucumber-yogurt'), 715, true, 120)
on conflict (branch_slug, menu_item_id) do update set price_cents = excluded.price_cents,
  available = excluded.available, sort_order = excluded.sort_order;

insert into public.menu_items (id, category_id, slug, name_en, name_fr, name_ar,
  description_en, description_fr, description_ar,
  pronunciation_en, pronunciation_fr, pronunciation_ar,
  story_en, story_fr, story_ar, badge_en, badge_fr, badge_ar, image_url, active)
values ('a7a10000-0000-4000-8000-000000000112', (select id from public.menu_categories where slug = 'appetizers'), 'sahawiq',
  'Sahawiq', 'Sahawiq (sauce piquante)', 'سحاوق',
  'Traditional Yemeni hot sauce with a bold, spicy flavor.', 'Sauce piquante yéménite traditionnelle, au goût franc et relevé.', 'صلصة حارة يمنية تقليدية بنكهة قوية وحارّة.',
  '', '', '',
  '', '', '', '', '', '', 'assets/dishes/sahawiq.jpg', true)
on conflict (slug) do update set category_id = excluded.category_id,
  name_en = excluded.name_en, name_fr = excluded.name_fr, name_ar = excluded.name_ar,
  description_en = excluded.description_en, description_fr = excluded.description_fr,
  description_ar = excluded.description_ar, pronunciation_en = excluded.pronunciation_en,
  pronunciation_fr = excluded.pronunciation_fr, pronunciation_ar = excluded.pronunciation_ar,
  story_en = excluded.story_en, story_fr = excluded.story_fr, story_ar = excluded.story_ar,
  badge_en = excluded.badge_en, badge_fr = excluded.badge_fr, badge_ar = excluded.badge_ar,
  image_url = excluded.image_url, active = true, updated_at = now();
insert into public.branch_menu_items (branch_slug, menu_item_id, price_cents, available, sort_order)
values ('ottawa', (select id from public.menu_items where slug = 'sahawiq'), 95, true, 130)
on conflict (branch_slug, menu_item_id) do update set price_cents = excluded.price_cents,
  available = excluded.available, sort_order = excluded.sort_order;

insert into public.menu_items (id, category_id, slug, name_en, name_fr, name_ar,
  description_en, description_fr, description_ar,
  pronunciation_en, pronunciation_fr, pronunciation_ar,
  story_en, story_fr, story_ar, badge_en, badge_fr, badge_ar, image_url, active)
values ('a7a10000-0000-4000-8000-000000000113', (select id from public.menu_categories where slug = 'appetizers'), 'fries',
  'Fries', 'Frites', 'بطاطس مقلية',
  'Crispy golden French fries.', 'Frites dorées et croustillantes.', 'بطاطس مقلية ذهبية ومقرمشة.',
  '', '', '',
  '', '', '', '', '', '', 'assets/dishes/fries.jpg', true)
on conflict (slug) do update set category_id = excluded.category_id,
  name_en = excluded.name_en, name_fr = excluded.name_fr, name_ar = excluded.name_ar,
  description_en = excluded.description_en, description_fr = excluded.description_fr,
  description_ar = excluded.description_ar, pronunciation_en = excluded.pronunciation_en,
  pronunciation_fr = excluded.pronunciation_fr, pronunciation_ar = excluded.pronunciation_ar,
  story_en = excluded.story_en, story_fr = excluded.story_fr, story_ar = excluded.story_ar,
  badge_en = excluded.badge_en, badge_fr = excluded.badge_fr, badge_ar = excluded.badge_ar,
  image_url = excluded.image_url, active = true, updated_at = now();
insert into public.branch_menu_items (branch_slug, menu_item_id, price_cents, available, sort_order)
values ('ottawa', (select id from public.menu_items where slug = 'fries'), 835, true, 140)
on conflict (branch_slug, menu_item_id) do update set price_cents = excluded.price_cents,
  available = excluded.available, sort_order = excluded.sort_order;

insert into public.menu_items (id, category_id, slug, name_en, name_fr, name_ar,
  description_en, description_fr, description_ar,
  pronunciation_en, pronunciation_fr, pronunciation_ar,
  story_en, story_fr, story_ar, badge_en, badge_fr, badge_ar, image_url, active)
values ('a7a10000-0000-4000-8000-000000000114', (select id from public.menu_categories where slug = 'breakfast'), 'yemeni-rashoosh-bread',
  'Yemeni Rashoosh Bread', 'Pain yéménite Rashoosh', 'خبز رشوش يمني',
  'Traditional Yemeni bread made with flour, butter, and black seeds for a rich, savory flavor.', 'Pain yéménite traditionnel à la farine, au beurre et aux graines noires, au goût riche et savoureux.', 'خبز يمني تقليدي من الدقيق والزبدة وحبة البركة، بنكهة غنية ومالحة.',
  '', '', '',
  '', '', '', '', '', '', 'assets/dishes/yemeni-rashoosh-bread.jpg', true)
on conflict (slug) do update set category_id = excluded.category_id,
  name_en = excluded.name_en, name_fr = excluded.name_fr, name_ar = excluded.name_ar,
  description_en = excluded.description_en, description_fr = excluded.description_fr,
  description_ar = excluded.description_ar, pronunciation_en = excluded.pronunciation_en,
  pronunciation_fr = excluded.pronunciation_fr, pronunciation_ar = excluded.pronunciation_ar,
  story_en = excluded.story_en, story_fr = excluded.story_fr, story_ar = excluded.story_ar,
  badge_en = excluded.badge_en, badge_fr = excluded.badge_fr, badge_ar = excluded.badge_ar,
  image_url = excluded.image_url, active = true, updated_at = now();
insert into public.branch_menu_items (branch_slug, menu_item_id, price_cents, available, sort_order)
values ('ottawa', (select id from public.menu_items where slug = 'yemeni-rashoosh-bread'), 475, true, 150)
on conflict (branch_slug, menu_item_id) do update set price_cents = excluded.price_cents,
  available = excluded.available, sort_order = excluded.sort_order;

insert into public.menu_items (id, category_id, slug, name_en, name_fr, name_ar,
  description_en, description_fr, description_ar,
  pronunciation_en, pronunciation_fr, pronunciation_ar,
  story_en, story_fr, story_ar, badge_en, badge_fr, badge_ar, image_url, active)
values ('a7a10000-0000-4000-8000-000000000115', (select id from public.menu_categories where slug = 'breakfast'), 'muqalqal-meat',
  'Muqalqal Meat', 'Viande Muqalqal', 'مقلقل لحم',
  'Tender lamb cubes sautéed with onions, red and green bell peppers, and traditional Yemeni spices. Served with pita bread.', 'Cubes d’agneau tendres sautés avec oignons, poivrons rouges et verts et épices yéménites traditionnelles. Servi avec pain pita.', 'مكعبات لحم طرية تُقلّى مع البصل والفلفل الرومي الأحمر والأخضر والبهارات اليمنية التقليدية. تُقدَّم مع خبز بيتا.',
  '', '', '',
  '', '', '', '', '', '', 'assets/dishes/muqalqal-meat.jpg', true)
on conflict (slug) do update set category_id = excluded.category_id,
  name_en = excluded.name_en, name_fr = excluded.name_fr, name_ar = excluded.name_ar,
  description_en = excluded.description_en, description_fr = excluded.description_fr,
  description_ar = excluded.description_ar, pronunciation_en = excluded.pronunciation_en,
  pronunciation_fr = excluded.pronunciation_fr, pronunciation_ar = excluded.pronunciation_ar,
  story_en = excluded.story_en, story_fr = excluded.story_fr, story_ar = excluded.story_ar,
  badge_en = excluded.badge_en, badge_fr = excluded.badge_fr, badge_ar = excluded.badge_ar,
  image_url = excluded.image_url, active = true, updated_at = now();
insert into public.branch_menu_items (branch_slug, menu_item_id, price_cents, available, sort_order)
values ('ottawa', (select id from public.menu_items where slug = 'muqalqal-meat'), 2275, true, 160)
on conflict (branch_slug, menu_item_id) do update set price_cents = excluded.price_cents,
  available = excluded.available, sort_order = excluded.sort_order;

insert into public.menu_items (id, category_id, slug, name_en, name_fr, name_ar,
  description_en, description_fr, description_ar,
  pronunciation_en, pronunciation_fr, pronunciation_ar,
  story_en, story_fr, story_ar, badge_en, badge_fr, badge_ar, image_url, active)
values ('a7a10000-0000-4000-8000-000000000116', (select id from public.menu_categories where slug = 'breakfast'), 'liver',
  'Liver', 'Foie', 'كبدة',
  'Savory liver cooked with onions, bell peppers, and aromatic spices. Served with pita bread.', 'Foie savoureux cuisiné avec oignons, poivrons et épices aromatiques. Servi avec pain pita.', 'كبدة لذيذة تُطهى مع البصل والفلفل الرومي والبهارات العطرية. تُقدَّم مع خبز بيتا.',
  '', '', '',
  '', '', '', '', '', '', 'assets/dishes/liver.jpg', true)
on conflict (slug) do update set category_id = excluded.category_id,
  name_en = excluded.name_en, name_fr = excluded.name_fr, name_ar = excluded.name_ar,
  description_en = excluded.description_en, description_fr = excluded.description_fr,
  description_ar = excluded.description_ar, pronunciation_en = excluded.pronunciation_en,
  pronunciation_fr = excluded.pronunciation_fr, pronunciation_ar = excluded.pronunciation_ar,
  story_en = excluded.story_en, story_fr = excluded.story_fr, story_ar = excluded.story_ar,
  badge_en = excluded.badge_en, badge_fr = excluded.badge_fr, badge_ar = excluded.badge_ar,
  image_url = excluded.image_url, active = true, updated_at = now();
insert into public.branch_menu_items (branch_slug, menu_item_id, price_cents, available, sort_order)
values ('ottawa', (select id from public.menu_items where slug = 'liver'), 2275, true, 170)
on conflict (branch_slug, menu_item_id) do update set price_cents = excluded.price_cents,
  available = excluded.available, sort_order = excluded.sort_order;

insert into public.menu_items (id, category_id, slug, name_en, name_fr, name_ar,
  description_en, description_fr, description_ar,
  pronunciation_en, pronunciation_fr, pronunciation_ar,
  story_en, story_fr, story_ar, badge_en, badge_fr, badge_ar, image_url, active)
values ('a7a10000-0000-4000-8000-000000000117', (select id from public.menu_categories where slug = 'breakfast'), 'yemeni-dry-white-beans',
  'Yemeni Dry White Beans', 'Haricots blancs secs à la yéménite', 'فاصوليا بيضاء ناشفة يمنية',
  'Tender white beans cooked Yemeni-style with aromatic spices, prepared thick and hearty with little sauce.', 'Haricots blancs tendres cuisinés à la yéménite avec des épices aromatiques, préparés épais et consistants, avec peu de sauce.', 'فاصوليا بيضاء طرية تُطهى على الطريقة اليمنية مع بهارات عطرية، قوامها كثيف ودسم وبصلصة قليلة.',
  '', '', '',
  '', '', '', '', '', '', 'assets/dishes/yemeni-dry-white-beans.jpg', true)
on conflict (slug) do update set category_id = excluded.category_id,
  name_en = excluded.name_en, name_fr = excluded.name_fr, name_ar = excluded.name_ar,
  description_en = excluded.description_en, description_fr = excluded.description_fr,
  description_ar = excluded.description_ar, pronunciation_en = excluded.pronunciation_en,
  pronunciation_fr = excluded.pronunciation_fr, pronunciation_ar = excluded.pronunciation_ar,
  story_en = excluded.story_en, story_fr = excluded.story_fr, story_ar = excluded.story_ar,
  badge_en = excluded.badge_en, badge_fr = excluded.badge_fr, badge_ar = excluded.badge_ar,
  image_url = excluded.image_url, active = true, updated_at = now();
insert into public.branch_menu_items (branch_slug, menu_item_id, price_cents, available, sort_order)
values ('ottawa', (select id from public.menu_items where slug = 'yemeni-dry-white-beans'), 1675, true, 180)
on conflict (branch_slug, menu_item_id) do update set price_cents = excluded.price_cents,
  available = excluded.available, sort_order = excluded.sort_order;

insert into public.menu_items (id, category_id, slug, name_en, name_fr, name_ar,
  description_en, description_fr, description_ar,
  pronunciation_en, pronunciation_fr, pronunciation_ar,
  story_en, story_fr, story_ar, badge_en, badge_fr, badge_ar, image_url, active)
values ('a7a10000-0000-4000-8000-000000000118', (select id from public.menu_categories where slug = 'breakfast'), 'beans-mudara',
  'Beans Mudara', 'Haricots Mudara', 'فاصوليا مدارة',
  'Yemeni-style beans cooked with tomatoes, fresh coriander, and cumin.', 'Haricots à la yéménite cuisinés avec tomates, coriandre fraîche et cumin.', 'فاصوليا على الطريقة اليمنية تُطهى مع الطماطم والكزبرة الطازجة والكمون.',
  '', '', '',
  '', '', '', '', '', '', 'assets/dishes/beans-mudara.jpg', true)
on conflict (slug) do update set category_id = excluded.category_id,
  name_en = excluded.name_en, name_fr = excluded.name_fr, name_ar = excluded.name_ar,
  description_en = excluded.description_en, description_fr = excluded.description_fr,
  description_ar = excluded.description_ar, pronunciation_en = excluded.pronunciation_en,
  pronunciation_fr = excluded.pronunciation_fr, pronunciation_ar = excluded.pronunciation_ar,
  story_en = excluded.story_en, story_fr = excluded.story_fr, story_ar = excluded.story_ar,
  badge_en = excluded.badge_en, badge_fr = excluded.badge_fr, badge_ar = excluded.badge_ar,
  image_url = excluded.image_url, active = true, updated_at = now();
insert into public.branch_menu_items (branch_slug, menu_item_id, price_cents, available, sort_order)
values ('ottawa', (select id from public.menu_items where slug = 'beans-mudara'), 1675, true, 190)
on conflict (branch_slug, menu_item_id) do update set price_cents = excluded.price_cents,
  available = excluded.available, sort_order = excluded.sort_order;

insert into public.menu_items (id, category_id, slug, name_en, name_fr, name_ar,
  description_en, description_fr, description_ar,
  pronunciation_en, pronunciation_fr, pronunciation_ar,
  story_en, story_fr, story_ar, badge_en, badge_fr, badge_ar, image_url, active)
values ('a7a10000-0000-4000-8000-000000000119', (select id from public.menu_categories where slug = 'breakfast'), 'shakshuka',
  'Shakshuka', 'Shakshuka', 'شكشوكة',
  'Eggs cooked with tomatoes, onions, bell peppers, and a blend of savory spices.', 'Œufs cuisinés avec tomates, oignons, poivrons et un mélange d’épices savoureuses.', 'بيض يُطهى مع الطماطم والبصل والفلفل الرومي وخليط من البهارات اللذيذة.',
  '', '', '',
  '', '', '', '', '', '', 'assets/dishes/shakshuka.jpg', true)
on conflict (slug) do update set category_id = excluded.category_id,
  name_en = excluded.name_en, name_fr = excluded.name_fr, name_ar = excluded.name_ar,
  description_en = excluded.description_en, description_fr = excluded.description_fr,
  description_ar = excluded.description_ar, pronunciation_en = excluded.pronunciation_en,
  pronunciation_fr = excluded.pronunciation_fr, pronunciation_ar = excluded.pronunciation_ar,
  story_en = excluded.story_en, story_fr = excluded.story_fr, story_ar = excluded.story_ar,
  badge_en = excluded.badge_en, badge_fr = excluded.badge_fr, badge_ar = excluded.badge_ar,
  image_url = excluded.image_url, active = true, updated_at = now();
insert into public.branch_menu_items (branch_slug, menu_item_id, price_cents, available, sort_order)
values ('ottawa', (select id from public.menu_items where slug = 'shakshuka'), 1675, true, 200)
on conflict (branch_slug, menu_item_id) do update set price_cents = excluded.price_cents,
  available = excluded.available, sort_order = excluded.sort_order;

insert into public.menu_items (id, category_id, slug, name_en, name_fr, name_ar,
  description_en, description_fr, description_ar,
  pronunciation_en, pronunciation_fr, pronunciation_ar,
  story_en, story_fr, story_ar, badge_en, badge_fr, badge_ar, image_url, active)
values ('a7a10000-0000-4000-8000-000000000120', (select id from public.menu_categories where slug = 'breakfast'), 'yemeni-foul',
  'Yemeni Foul', 'Foul yéménite (fèves)', 'فول يمني',
  'Traditional fava beans prepared with tomatoes, garlic, and vegetables. Served with pita bread.', 'Fèves traditionnelles préparées avec tomates, ail et légumes. Servi avec pain pita.', 'فول تقليدي يُحضَّر مع الطماطم والثوم والخضار. يُقدَّم مع خبز بيتا.',
  '', '', '',
  '', '', '', '', '', '', 'assets/dishes/yemeni-foul.jpg', true)
on conflict (slug) do update set category_id = excluded.category_id,
  name_en = excluded.name_en, name_fr = excluded.name_fr, name_ar = excluded.name_ar,
  description_en = excluded.description_en, description_fr = excluded.description_fr,
  description_ar = excluded.description_ar, pronunciation_en = excluded.pronunciation_en,
  pronunciation_fr = excluded.pronunciation_fr, pronunciation_ar = excluded.pronunciation_ar,
  story_en = excluded.story_en, story_fr = excluded.story_fr, story_ar = excluded.story_ar,
  badge_en = excluded.badge_en, badge_fr = excluded.badge_fr, badge_ar = excluded.badge_ar,
  image_url = excluded.image_url, active = true, updated_at = now();
insert into public.branch_menu_items (branch_slug, menu_item_id, price_cents, available, sort_order)
values ('ottawa', (select id from public.menu_items where slug = 'yemeni-foul'), 1295, true, 210)
on conflict (branch_slug, menu_item_id) do update set price_cents = excluded.price_cents,
  available = excluded.available, sort_order = excluded.sort_order;

insert into public.menu_items (id, category_id, slug, name_en, name_fr, name_ar,
  description_en, description_fr, description_ar,
  pronunciation_en, pronunciation_fr, pronunciation_ar,
  story_en, story_fr, story_ar, badge_en, badge_fr, badge_ar, image_url, active)
values ('a7a10000-0000-4000-8000-000000000002', (select id from public.menu_categories where slug = 'mains'), 'chicken-mandi',
  'Chicken Mandi', 'Mandi au poulet', 'مندي دجاج',
  'Tender chicken seasoned with traditional Yemeni spices, served over fragrant Mandi rice topped with onions, almonds, and raisins. Served with Yemeni hot sauce (Sahawiq).', 'Poulet tendre assaisonné aux épices yéménites traditionnelles, servi sur un riz Mandi parfumé garni d’oignons, d’amandes et de raisins secs. Servi avec la sauce piquante yéménite (Sahawiq).', 'دجاج طري متبّل بالبهارات اليمنية التقليدية، يُقدَّم على أرز مندي معطّر تعلوه شرائح البصل واللوز والزبيب. يُقدَّم مع السحاوق اليمني.',
  'MAN-dee', 'MANN-di', '',
  'The same slow, smoky mandi method, lighter with chicken and a favourite for sharing.', 'La même cuisson lente et fumée du mandi, plus légère avec le poulet, idéale à partager.', 'المندي نفسه بطبخه البطيء ونكهة دخانه، أخفّ مع الدجاج ويحلو تقاسمه.', '', '', '', 'assets/dishes/chicken-mandi.jpg', true)
on conflict (slug) do update set category_id = excluded.category_id,
  name_en = excluded.name_en, name_fr = excluded.name_fr, name_ar = excluded.name_ar,
  description_en = excluded.description_en, description_fr = excluded.description_fr,
  description_ar = excluded.description_ar, pronunciation_en = excluded.pronunciation_en,
  pronunciation_fr = excluded.pronunciation_fr, pronunciation_ar = excluded.pronunciation_ar,
  story_en = excluded.story_en, story_fr = excluded.story_fr, story_ar = excluded.story_ar,
  badge_en = excluded.badge_en, badge_fr = excluded.badge_fr, badge_ar = excluded.badge_ar,
  image_url = excluded.image_url, active = true, updated_at = now();
insert into public.branch_menu_items (branch_slug, menu_item_id, price_cents, available, sort_order)
values ('ottawa', (select id from public.menu_items where slug = 'chicken-mandi'), 1555, true, 220)
on conflict (branch_slug, menu_item_id) do update set price_cents = excluded.price_cents,
  available = excluded.available, sort_order = excluded.sort_order;

insert into public.menu_items (id, category_id, slug, name_en, name_fr, name_ar,
  description_en, description_fr, description_ar,
  pronunciation_en, pronunciation_fr, pronunciation_ar,
  story_en, story_fr, story_ar, badge_en, badge_fr, badge_ar, image_url, active)
values ('a7a10000-0000-4000-8000-000000000001', (select id from public.menu_categories where slug = 'mains'), 'lamb-mandi',
  'Lamb Mandi', 'Mandi d’agneau', 'مندي لحم',
  'Tender lamb seasoned with traditional Yemeni spices, served over fragrant Mandi rice topped with onions, almonds, and raisins. Served with Yemeni hot sauce (Sahawiq).', 'Agneau tendre assaisonné aux épices yéménites traditionnelles, servi sur un riz Mandi parfumé garni d’oignons, d’amandes et de raisins secs. Servi avec la sauce piquante yéménite (Sahawiq).', 'لحم طري متبّل بالبهارات اليمنية التقليدية، يُقدَّم على أرز مندي معطّر تعلوه شرائح البصل واللوز والزبيب. يُقدَّم مع السحاوق اليمني.',
  'MAN-dee', 'MANN-di', '',
  'Born in Hadramaut: lamb and rice cooked together, the meat''s juices falling into the fragrant rice below.', 'Née dans l’Hadramaout : l’agneau et le riz cuisent ensemble, les sucs de la viande parfumant le riz en dessous.', 'أصله من حضرموت: يُطهى اللحم والأرز معًا، فتتساقط عصارة اللحم على الأرز المعطّر تحته.', '', '', '', 'assets/dishes/lamb-mandi.jpg', true)
on conflict (slug) do update set category_id = excluded.category_id,
  name_en = excluded.name_en, name_fr = excluded.name_fr, name_ar = excluded.name_ar,
  description_en = excluded.description_en, description_fr = excluded.description_fr,
  description_ar = excluded.description_ar, pronunciation_en = excluded.pronunciation_en,
  pronunciation_fr = excluded.pronunciation_fr, pronunciation_ar = excluded.pronunciation_ar,
  story_en = excluded.story_en, story_fr = excluded.story_fr, story_ar = excluded.story_ar,
  badge_en = excluded.badge_en, badge_fr = excluded.badge_fr, badge_ar = excluded.badge_ar,
  image_url = excluded.image_url, active = true, updated_at = now();
insert into public.branch_menu_items (branch_slug, menu_item_id, price_cents, available, sort_order)
values ('ottawa', (select id from public.menu_items where slug = 'lamb-mandi'), 2755, true, 230)
on conflict (branch_slug, menu_item_id) do update set price_cents = excluded.price_cents,
  available = excluded.available, sort_order = excluded.sort_order;

insert into public.menu_items (id, category_id, slug, name_en, name_fr, name_ar,
  description_en, description_fr, description_ar,
  pronunciation_en, pronunciation_fr, pronunciation_ar,
  story_en, story_fr, story_ar, badge_en, badge_fr, badge_ar, image_url, active)
values ('a7a10000-0000-4000-8000-000000000121', (select id from public.menu_categories where slug = 'mains'), 'haneeth-lamb',
  'Haneeth Lamb', 'Haneeth d’agneau', 'حنيذ لحم',
  'Slow-roasted, tender lamb served with aromatic basmati rice, topped with onions, almonds, and raisins. Served with Yemeni hot sauce (Sahawiq).', 'Agneau tendre rôti lentement, servi avec un riz basmati aromatique, garni d’oignons, d’amandes et de raisins secs. Servi avec la sauce piquante yéménite (Sahawiq).', 'لحم طري مشوي على مهل، يُقدَّم مع أرز بسمتي عطري تعلوه شرائح البصل واللوز والزبيب. يُقدَّم مع السحاوق اليمني.',
  'ha-NEETH', 'ha-NIZ', '',
  'Lamb roasted slowly in a sealed oven until it falls off the bone, seasoned simply so the meat speaks.', 'Agneau rôti lentement en four fermé jusqu’à ce qu’il se détache de l’os, assaisonné simplement pour laisser parler la viande.', 'لحم يُشوى ببطء في فرن مغلق حتى ينفصل عن العظم، بتتبيلة بسيطة تترك للحم طعمه.', '', '', '', 'assets/dishes/haneeth-lamb.jpg', true)
on conflict (slug) do update set category_id = excluded.category_id,
  name_en = excluded.name_en, name_fr = excluded.name_fr, name_ar = excluded.name_ar,
  description_en = excluded.description_en, description_fr = excluded.description_fr,
  description_ar = excluded.description_ar, pronunciation_en = excluded.pronunciation_en,
  pronunciation_fr = excluded.pronunciation_fr, pronunciation_ar = excluded.pronunciation_ar,
  story_en = excluded.story_en, story_fr = excluded.story_fr, story_ar = excluded.story_ar,
  badge_en = excluded.badge_en, badge_fr = excluded.badge_fr, badge_ar = excluded.badge_ar,
  image_url = excluded.image_url, active = true, updated_at = now();
insert into public.branch_menu_items (branch_slug, menu_item_id, price_cents, available, sort_order)
values ('ottawa', (select id from public.menu_items where slug = 'haneeth-lamb'), 2755, true, 240)
on conflict (branch_slug, menu_item_id) do update set price_cents = excluded.price_cents,
  available = excluded.available, sort_order = excluded.sort_order;

insert into public.menu_items (id, category_id, slug, name_en, name_fr, name_ar,
  description_en, description_fr, description_ar,
  pronunciation_en, pronunciation_fr, pronunciation_ar,
  story_en, story_fr, story_ar, badge_en, badge_fr, badge_ar, image_url, active)
values ('a7a10000-0000-4000-8000-000000000122', (select id from public.menu_categories where slug = 'mains'), 'family-lamb-mandi',
  'Family Lamb Mandi', 'Mandi d’agneau familial', 'مندي لحم عائلي',
  'A generous family-sized serving of tender, aromatic Mandi lamb over fragrant rice, topped with onions, almonds, and raisins. Served with Yemeni hot sauce (Sahawiq).', 'Une généreuse portion familiale d’agneau Mandi tendre et parfumé sur un riz parfumé, garni d’oignons, d’amandes et de raisins secs. Servi avec la sauce piquante yéménite (Sahawiq).', 'حصة عائلية سخية من لحم المندي الطري المعطّر على أرز معطّر، تعلوه شرائح البصل واللوز والزبيب. تُقدَّم مع السحاوق اليمني.',
  '', '', '',
  '', '', '', '', '', '', 'assets/dishes/family-lamb-mandi.jpg', true)
on conflict (slug) do update set category_id = excluded.category_id,
  name_en = excluded.name_en, name_fr = excluded.name_fr, name_ar = excluded.name_ar,
  description_en = excluded.description_en, description_fr = excluded.description_fr,
  description_ar = excluded.description_ar, pronunciation_en = excluded.pronunciation_en,
  pronunciation_fr = excluded.pronunciation_fr, pronunciation_ar = excluded.pronunciation_ar,
  story_en = excluded.story_en, story_fr = excluded.story_fr, story_ar = excluded.story_ar,
  badge_en = excluded.badge_en, badge_fr = excluded.badge_fr, badge_ar = excluded.badge_ar,
  image_url = excluded.image_url, active = true, updated_at = now();
insert into public.branch_menu_items (branch_slug, menu_item_id, price_cents, available, sort_order)
values ('ottawa', (select id from public.menu_items where slug = 'family-lamb-mandi'), 6595, true, 250)
on conflict (branch_slug, menu_item_id) do update set price_cents = excluded.price_cents,
  available = excluded.available, sort_order = excluded.sort_order;

insert into public.menu_items (id, category_id, slug, name_en, name_fr, name_ar,
  description_en, description_fr, description_ar,
  pronunciation_en, pronunciation_fr, pronunciation_ar,
  story_en, story_fr, story_ar, badge_en, badge_fr, badge_ar, image_url, active)
values ('a7a10000-0000-4000-8000-000000000123', (select id from public.menu_categories where slug = 'mains'), 'family-mix-mandi',
  'Family Mix Mandi', 'Mandi mixte familial', 'مندي مشكّل عائلي',
  'A generous family-sized platter of Mandi lamb and chicken served over fragrant rice, topped with onions, almonds, and raisins. Served with Yemeni hot sauce (Sahawiq).', 'Un généreux plat familial d’agneau et de poulet Mandi servi sur un riz parfumé, garni d’oignons, d’amandes et de raisins secs. Servi avec la sauce piquante yéménite (Sahawiq).', 'صحن عائلي سخي من لحم ودجاج المندي على أرز معطّر، تعلوه شرائح البصل واللوز والزبيب. يُقدَّم مع السحاوق اليمني.',
  '', '', '',
  '', '', '', '', '', '', 'assets/dishes/family-mix-mandi.jpg', true)
on conflict (slug) do update set category_id = excluded.category_id,
  name_en = excluded.name_en, name_fr = excluded.name_fr, name_ar = excluded.name_ar,
  description_en = excluded.description_en, description_fr = excluded.description_fr,
  description_ar = excluded.description_ar, pronunciation_en = excluded.pronunciation_en,
  pronunciation_fr = excluded.pronunciation_fr, pronunciation_ar = excluded.pronunciation_ar,
  story_en = excluded.story_en, story_fr = excluded.story_fr, story_ar = excluded.story_ar,
  badge_en = excluded.badge_en, badge_fr = excluded.badge_fr, badge_ar = excluded.badge_ar,
  image_url = excluded.image_url, active = true, updated_at = now();
insert into public.branch_menu_items (branch_slug, menu_item_id, price_cents, available, sort_order)
values ('ottawa', (select id from public.menu_items where slug = 'family-mix-mandi'), 5395, true, 260)
on conflict (branch_slug, menu_item_id) do update set price_cents = excluded.price_cents,
  available = excluded.available, sort_order = excluded.sort_order;

insert into public.menu_items (id, category_id, slug, name_en, name_fr, name_ar,
  description_en, description_fr, description_ar,
  pronunciation_en, pronunciation_fr, pronunciation_ar,
  story_en, story_fr, story_ar, badge_en, badge_fr, badge_ar, image_url, active)
values ('a7a10000-0000-4000-8000-000000000124', (select id from public.menu_categories where slug = 'mains'), 'fahsa',
  'Fahsa', 'Fahsa', 'فحسة',
  'A traditional Yemeni dish of tender meat cooked with garlic, tomatoes, cumin, and aromatic spices. Served hot with pita bread.', 'Un plat yéménite traditionnel de viande tendre cuisinée avec ail, tomates, cumin et épices aromatiques. Servi bouillant avec pain pita.', 'طبق يمني تقليدي من لحم طري يُطهى مع الثوم والطماطم والكمون والبهارات العطرية. يُقدَّم ساخناً يفور مع خبز بيتا.',
  'FAH-sah', 'FAH-sa', '',
  'A shredded-meat stew served sizzling in a stone pot, eaten by scooping it up with warm bread.', 'Un ragoût de viande effilochée servi bouillant dans une marmite en pierre, à saisir avec du pain chaud.', 'مرق لحم مفتّت يُقدَّم وهو يفور في مقلى حجري، ويُغرف بالخبز الساخن.', '', '', '', 'assets/dishes/fahsa.jpg', true)
on conflict (slug) do update set category_id = excluded.category_id,
  name_en = excluded.name_en, name_fr = excluded.name_fr, name_ar = excluded.name_ar,
  description_en = excluded.description_en, description_fr = excluded.description_fr,
  description_ar = excluded.description_ar, pronunciation_en = excluded.pronunciation_en,
  pronunciation_fr = excluded.pronunciation_fr, pronunciation_ar = excluded.pronunciation_ar,
  story_en = excluded.story_en, story_fr = excluded.story_fr, story_ar = excluded.story_ar,
  badge_en = excluded.badge_en, badge_fr = excluded.badge_fr, badge_ar = excluded.badge_ar,
  image_url = excluded.image_url, active = true, updated_at = now();
insert into public.branch_menu_items (branch_slug, menu_item_id, price_cents, available, sort_order)
values ('ottawa', (select id from public.menu_items where slug = 'fahsa'), 2275, true, 270)
on conflict (branch_slug, menu_item_id) do update set price_cents = excluded.price_cents,
  available = excluded.available, sort_order = excluded.sort_order;

insert into public.menu_items (id, category_id, slug, name_en, name_fr, name_ar,
  description_en, description_fr, description_ar,
  pronunciation_en, pronunciation_fr, pronunciation_ar,
  story_en, story_fr, story_ar, badge_en, badge_fr, badge_ar, image_url, active)
values ('a7a10000-0000-4000-8000-000000000125', (select id from public.menu_categories where slug = 'mains'), 'salta',
  'Salta', 'Salta', 'سلتة',
  'A classic Yemeni stew made with broth, fenugreek, potatoes, zucchini, and bell peppers, served sizzling in a traditional clay pot with pita bread.', 'Un ragoût yéménite classique au bouillon, fenugrec, pommes de terre, courgettes et poivrons, servi bouillant dans un pot en terre traditionnel avec pain pita.', 'مرق يمني كلاسيكي بالمرق والحلبة والبطاطس والكوسا والفلفل الرومي، يُقدَّم وهو يفور في مقلى فخاري تقليدي مع خبز بيتا.',
  'SAL-tah', 'SAL-ta', '',
  'Often called Yemen’s national dish: a bubbling stew topped with whipped fenugreek, the table’s centrepiece.', 'Souvent appelé le plat national du Yémen : un ragoût mijoté couronné d’une mousse de fenugrec, au centre de la table.', 'كثيراً ما تُسمّى طبق اليمن الوطني: مرق يفور تعلوه الحلبة المخفوقة، وهي قلب السفرة.', '', '', '', 'assets/dishes/salta.jpg', true)
on conflict (slug) do update set category_id = excluded.category_id,
  name_en = excluded.name_en, name_fr = excluded.name_fr, name_ar = excluded.name_ar,
  description_en = excluded.description_en, description_fr = excluded.description_fr,
  description_ar = excluded.description_ar, pronunciation_en = excluded.pronunciation_en,
  pronunciation_fr = excluded.pronunciation_fr, pronunciation_ar = excluded.pronunciation_ar,
  story_en = excluded.story_en, story_fr = excluded.story_fr, story_ar = excluded.story_ar,
  badge_en = excluded.badge_en, badge_fr = excluded.badge_fr, badge_ar = excluded.badge_ar,
  image_url = excluded.image_url, active = true, updated_at = now();
insert into public.branch_menu_items (branch_slug, menu_item_id, price_cents, available, sort_order)
values ('ottawa', (select id from public.menu_items where slug = 'salta'), 2275, true, 280)
on conflict (branch_slug, menu_item_id) do update set price_cents = excluded.price_cents,
  available = excluded.available, sort_order = excluded.sort_order;

insert into public.menu_items (id, category_id, slug, name_en, name_fr, name_ar,
  description_en, description_fr, description_ar,
  pronunciation_en, pronunciation_fr, pronunciation_ar,
  story_en, story_fr, story_ar, badge_en, badge_fr, badge_ar, image_url, active)
values ('a7a10000-0000-4000-8000-000000000126', (select id from public.menu_categories where slug = 'mains'), 'mandi-rice',
  'Mandi Rice', 'Riz Mandi', 'أرز مندي',
  'Fragrant Yemeni-style Mandi rice topped with onions, almonds, and raisins.', 'Riz Mandi parfumé à la yéménite, garni d’oignons, d’amandes et de raisins secs.', 'أرز مندي معطّر على الطريقة اليمنية تعلوه شرائح البصل واللوز والزبيب.',
  '', '', '',
  '', '', '', '', '', '', 'assets/dishes/mandi-rice.jpg', true)
on conflict (slug) do update set category_id = excluded.category_id,
  name_en = excluded.name_en, name_fr = excluded.name_fr, name_ar = excluded.name_ar,
  description_en = excluded.description_en, description_fr = excluded.description_fr,
  description_ar = excluded.description_ar, pronunciation_en = excluded.pronunciation_en,
  pronunciation_fr = excluded.pronunciation_fr, pronunciation_ar = excluded.pronunciation_ar,
  story_en = excluded.story_en, story_fr = excluded.story_fr, story_ar = excluded.story_ar,
  badge_en = excluded.badge_en, badge_fr = excluded.badge_fr, badge_ar = excluded.badge_ar,
  image_url = excluded.image_url, active = true, updated_at = now();
insert into public.branch_menu_items (branch_slug, menu_item_id, price_cents, available, sort_order)
values ('ottawa', (select id from public.menu_items where slug = 'mandi-rice'), 835, true, 290)
on conflict (branch_slug, menu_item_id) do update set price_cents = excluded.price_cents,
  available = excluded.available, sort_order = excluded.sort_order;

insert into public.menu_items (id, category_id, slug, name_en, name_fr, name_ar,
  description_en, description_fr, description_ar,
  pronunciation_en, pronunciation_fr, pronunciation_ar,
  story_en, story_fr, story_ar, badge_en, badge_fr, badge_ar, image_url, active)
values ('a7a10000-0000-4000-8000-000000000127', (select id from public.menu_categories where slug = 'mains'), 'tandoori-sea-bass',
  'Tandoori Sea Bass', 'Bar au tandoor', 'سيباس بالتنور',
  'Sea bass cooked in a traditional tandoor oven for a smoky, flavorful finish. Served with Yemeni bread and homemade cheese hot sauce.', 'Bar cuit dans un four tandoor traditionnel, à la finition fumée et savoureuse. Servi avec pain yéménite et sauce piquante au fromage maison.', 'سمك سيباس يُطهى في فرن تنور تقليدي لنكهة مدخّنة غنية. يُقدَّم مع خبز يمني وصلصة جبن حارة منزلية.',
  '', '', '',
  '', '', '', '', '', '', 'assets/dishes/tandoori-sea-bass.jpg', true)
on conflict (slug) do update set category_id = excluded.category_id,
  name_en = excluded.name_en, name_fr = excluded.name_fr, name_ar = excluded.name_ar,
  description_en = excluded.description_en, description_fr = excluded.description_fr,
  description_ar = excluded.description_ar, pronunciation_en = excluded.pronunciation_en,
  pronunciation_fr = excluded.pronunciation_fr, pronunciation_ar = excluded.pronunciation_ar,
  story_en = excluded.story_en, story_fr = excluded.story_fr, story_ar = excluded.story_ar,
  badge_en = excluded.badge_en, badge_fr = excluded.badge_fr, badge_ar = excluded.badge_ar,
  image_url = excluded.image_url, active = true, updated_at = now();
insert into public.branch_menu_items (branch_slug, menu_item_id, price_cents, available, sort_order)
values ('ottawa', (select id from public.menu_items where slug = 'tandoori-sea-bass'), 3595, true, 300)
on conflict (branch_slug, menu_item_id) do update set price_cents = excluded.price_cents,
  available = excluded.available, sort_order = excluded.sort_order;

insert into public.menu_items (id, category_id, slug, name_en, name_fr, name_ar,
  description_en, description_fr, description_ar,
  pronunciation_en, pronunciation_fr, pronunciation_ar,
  story_en, story_fr, story_ar, badge_en, badge_fr, badge_ar, image_url, active)
values ('a7a10000-0000-4000-8000-000000000128', (select id from public.menu_categories where slug = 'mains'), 'tuna-salta',
  'Tuna Salta', 'Salta au thon', 'سلتة تونة',
  'Slow-cooked tuna stewed in signature Yemeni spices.', 'Thon mijoté lentement dans les épices yéménites signature.', 'تونة تُطهى على مهل في بهارات يمنية مميزة.',
  '', '', '',
  '', '', '', '', '', '', '', true)
on conflict (slug) do update set category_id = excluded.category_id,
  name_en = excluded.name_en, name_fr = excluded.name_fr, name_ar = excluded.name_ar,
  description_en = excluded.description_en, description_fr = excluded.description_fr,
  description_ar = excluded.description_ar, pronunciation_en = excluded.pronunciation_en,
  pronunciation_fr = excluded.pronunciation_fr, pronunciation_ar = excluded.pronunciation_ar,
  story_en = excluded.story_en, story_fr = excluded.story_fr, story_ar = excluded.story_ar,
  badge_en = excluded.badge_en, badge_fr = excluded.badge_fr, badge_ar = excluded.badge_ar,
  image_url = excluded.image_url, active = true, updated_at = now();
insert into public.branch_menu_items (branch_slug, menu_item_id, price_cents, available, sort_order)
values ('ottawa', (select id from public.menu_items where slug = 'tuna-salta'), 2275, true, 310)
on conflict (branch_slug, menu_item_id) do update set price_cents = excluded.price_cents,
  available = excluded.available, sort_order = excluded.sort_order;

insert into public.menu_items (id, category_id, slug, name_en, name_fr, name_ar,
  description_en, description_fr, description_ar,
  pronunciation_en, pronunciation_fr, pronunciation_ar,
  story_en, story_fr, story_ar, badge_en, badge_fr, badge_ar, image_url, active)
values ('a7a10000-0000-4000-8000-000000000129', (select id from public.menu_categories where slug = 'mains'), 'yemeni-style-shrimp',
  'Yemeni Style Shrimp', 'Crevettes à la yéménite', 'جمبري على الطريقة اليمنية',
  'Rich and flavorful shrimp stew served sizzling in a clay pot, paired with Yemeni bread.', 'Ragoût de crevettes riche et savoureux, servi bouillant dans un pot en terre, accompagné de pain yéménite.', 'مرق جمبري غني ولذيذ يُقدَّم وهو يفور في مقلى فخاري، مع خبز يمني.',
  '', '', '',
  '', '', '', '', '', '', 'assets/dishes/yemeni-style-shrimp.jpg', true)
on conflict (slug) do update set category_id = excluded.category_id,
  name_en = excluded.name_en, name_fr = excluded.name_fr, name_ar = excluded.name_ar,
  description_en = excluded.description_en, description_fr = excluded.description_fr,
  description_ar = excluded.description_ar, pronunciation_en = excluded.pronunciation_en,
  pronunciation_fr = excluded.pronunciation_fr, pronunciation_ar = excluded.pronunciation_ar,
  story_en = excluded.story_en, story_fr = excluded.story_fr, story_ar = excluded.story_ar,
  badge_en = excluded.badge_en, badge_fr = excluded.badge_fr, badge_ar = excluded.badge_ar,
  image_url = excluded.image_url, active = true, updated_at = now();
insert into public.branch_menu_items (branch_slug, menu_item_id, price_cents, available, sort_order)
values ('ottawa', (select id from public.menu_items where slug = 'yemeni-style-shrimp'), 2875, true, 320)
on conflict (branch_slug, menu_item_id) do update set price_cents = excluded.price_cents,
  available = excluded.available, sort_order = excluded.sort_order;

insert into public.menu_items (id, category_id, slug, name_en, name_fr, name_ar,
  description_en, description_fr, description_ar,
  pronunciation_en, pronunciation_fr, pronunciation_ar,
  story_en, story_fr, story_ar, badge_en, badge_fr, badge_ar, image_url, active)
values ('a7a10000-0000-4000-8000-000000000130', (select id from public.menu_categories where slug = 'burritos'), 'chicken-mandi-burrito',
  'Chicken Mandi Burrito', 'Burrito Mandi au poulet', 'بوريتو مندي بالدجاج',
  'A warm tortilla filled with chicken, Mandi rice, sweet corn, fried onions, tomatoes, and lettuce, topped with burrito sauce.', 'Une tortilla chaude garnie de poulet, de riz Mandi, de maïs doux, d’oignons frits, de tomates et de laitue, nappée de sauce burrito.', 'تورتيلا دافئة محشوة بالدجاج وأرز المندي والذرة الحلوة والبصل المقلي والطماطم والخس، تعلوها صلصة البوريتو.',
  '', '', '',
  '', '', '', '', '', '', 'assets/dishes/chicken-mandi-burrito.jpg', true)
on conflict (slug) do update set category_id = excluded.category_id,
  name_en = excluded.name_en, name_fr = excluded.name_fr, name_ar = excluded.name_ar,
  description_en = excluded.description_en, description_fr = excluded.description_fr,
  description_ar = excluded.description_ar, pronunciation_en = excluded.pronunciation_en,
  pronunciation_fr = excluded.pronunciation_fr, pronunciation_ar = excluded.pronunciation_ar,
  story_en = excluded.story_en, story_fr = excluded.story_fr, story_ar = excluded.story_ar,
  badge_en = excluded.badge_en, badge_fr = excluded.badge_fr, badge_ar = excluded.badge_ar,
  image_url = excluded.image_url, active = true, updated_at = now();
insert into public.branch_menu_items (branch_slug, menu_item_id, price_cents, available, sort_order)
values ('ottawa', (select id from public.menu_items where slug = 'chicken-mandi-burrito'), 1435, true, 330)
on conflict (branch_slug, menu_item_id) do update set price_cents = excluded.price_cents,
  available = excluded.available, sort_order = excluded.sort_order;

insert into public.menu_items (id, category_id, slug, name_en, name_fr, name_ar,
  description_en, description_fr, description_ar,
  pronunciation_en, pronunciation_fr, pronunciation_ar,
  story_en, story_fr, story_ar, badge_en, badge_fr, badge_ar, image_url, active)
values ('a7a10000-0000-4000-8000-000000000131', (select id from public.menu_categories where slug = 'burritos'), 'lamb-mandi-burrito',
  'Lamb Mandi Burrito', 'Burrito Mandi à l’agneau', 'بوريتو مندي باللحم',
  'A warm tortilla filled with lamb, Mandi rice, sweet corn, fried onions, tomatoes, and lettuce, topped with burrito sauce.', 'Une tortilla chaude garnie d’agneau, de riz Mandi, de maïs doux, d’oignons frits, de tomates et de laitue, nappée de sauce burrito.', 'تورتيلا دافئة محشوة باللحم وأرز المندي والذرة الحلوة والبصل المقلي والطماطم والخس، تعلوها صلصة البوريتو.',
  '', '', '',
  '', '', '', '', '', '', 'assets/dishes/lamb-mandi-burrito.jpg', true)
on conflict (slug) do update set category_id = excluded.category_id,
  name_en = excluded.name_en, name_fr = excluded.name_fr, name_ar = excluded.name_ar,
  description_en = excluded.description_en, description_fr = excluded.description_fr,
  description_ar = excluded.description_ar, pronunciation_en = excluded.pronunciation_en,
  pronunciation_fr = excluded.pronunciation_fr, pronunciation_ar = excluded.pronunciation_ar,
  story_en = excluded.story_en, story_fr = excluded.story_fr, story_ar = excluded.story_ar,
  badge_en = excluded.badge_en, badge_fr = excluded.badge_fr, badge_ar = excluded.badge_ar,
  image_url = excluded.image_url, active = true, updated_at = now();
insert into public.branch_menu_items (branch_slug, menu_item_id, price_cents, available, sort_order)
values ('ottawa', (select id from public.menu_items where slug = 'lamb-mandi-burrito'), 1915, true, 340)
on conflict (branch_slug, menu_item_id) do update set price_cents = excluded.price_cents,
  available = excluded.available, sort_order = excluded.sort_order;

insert into public.menu_items (id, category_id, slug, name_en, name_fr, name_ar,
  description_en, description_fr, description_ar,
  pronunciation_en, pronunciation_fr, pronunciation_ar,
  story_en, story_fr, story_ar, badge_en, badge_fr, badge_ar, image_url, active)
values ('a7a10000-0000-4000-8000-000000000132', (select id from public.menu_categories where slug = 'burritos'), 'shrimp-mandi-burrito',
  'Shrimp Mandi Burrito', 'Burrito Mandi aux crevettes', 'بوريتو مندي بالجمبري',
  'A warm tortilla filled with shrimp, Mandi rice, sweet corn, fried onions, tomatoes, and lettuce, topped with burrito sauce.', 'Une tortilla chaude garnie de crevettes, de riz Mandi, de maïs doux, d’oignons frits, de tomates et de laitue, nappée de sauce burrito.', 'تورتيلا دافئة محشوة بالجمبري وأرز المندي والذرة الحلوة والبصل المقلي والطماطم والخس، تعلوها صلصة البوريتو.',
  '', '', '',
  '', '', '', '', '', '', '', true)
on conflict (slug) do update set category_id = excluded.category_id,
  name_en = excluded.name_en, name_fr = excluded.name_fr, name_ar = excluded.name_ar,
  description_en = excluded.description_en, description_fr = excluded.description_fr,
  description_ar = excluded.description_ar, pronunciation_en = excluded.pronunciation_en,
  pronunciation_fr = excluded.pronunciation_fr, pronunciation_ar = excluded.pronunciation_ar,
  story_en = excluded.story_en, story_fr = excluded.story_fr, story_ar = excluded.story_ar,
  badge_en = excluded.badge_en, badge_fr = excluded.badge_fr, badge_ar = excluded.badge_ar,
  image_url = excluded.image_url, active = true, updated_at = now();
insert into public.branch_menu_items (branch_slug, menu_item_id, price_cents, available, sort_order)
values ('ottawa', (select id from public.menu_items where slug = 'shrimp-mandi-burrito'), 2035, true, 350)
on conflict (branch_slug, menu_item_id) do update set price_cents = excluded.price_cents,
  available = excluded.available, sort_order = excluded.sort_order;

insert into public.menu_items (id, category_id, slug, name_en, name_fr, name_ar,
  description_en, description_fr, description_ar,
  pronunciation_en, pronunciation_fr, pronunciation_ar,
  story_en, story_fr, story_ar, badge_en, badge_fr, badge_ar, image_url, active)
values ('a7a10000-0000-4000-8000-000000000133', (select id from public.menu_categories where slug = 'desserts'), 'masoub',
  'Ma''soub', 'Ma’soub', 'معصوب',
  'A traditional Yemeni dessert made with ripe bananas, ground flatbread, and cream, finished with a drizzle of honey.', 'Un dessert yéménite traditionnel de bananes mûres, de pain plat émietté et de crème, fini d’un filet de miel.', 'حلوى يمنية تقليدية من الموز الناضج والخبز المفتّت والقشطة، تُختم برشّة عسل.',
  '', '', '',
  '', '', '', '', '', '', 'assets/dishes/masoub.jpg', true)
on conflict (slug) do update set category_id = excluded.category_id,
  name_en = excluded.name_en, name_fr = excluded.name_fr, name_ar = excluded.name_ar,
  description_en = excluded.description_en, description_fr = excluded.description_fr,
  description_ar = excluded.description_ar, pronunciation_en = excluded.pronunciation_en,
  pronunciation_fr = excluded.pronunciation_fr, pronunciation_ar = excluded.pronunciation_ar,
  story_en = excluded.story_en, story_fr = excluded.story_fr, story_ar = excluded.story_ar,
  badge_en = excluded.badge_en, badge_fr = excluded.badge_fr, badge_ar = excluded.badge_ar,
  image_url = excluded.image_url, active = true, updated_at = now();
insert into public.branch_menu_items (branch_slug, menu_item_id, price_cents, available, sort_order)
values ('ottawa', (select id from public.menu_items where slug = 'masoub'), 1195, true, 360)
on conflict (branch_slug, menu_item_id) do update set price_cents = excluded.price_cents,
  available = excluded.available, sort_order = excluded.sort_order;

insert into public.menu_items (id, category_id, slug, name_en, name_fr, name_ar,
  description_en, description_fr, description_ar,
  pronunciation_en, pronunciation_fr, pronunciation_ar,
  story_en, story_fr, story_ar, badge_en, badge_fr, badge_ar, image_url, active)
values ('a7a10000-0000-4000-8000-000000000134', (select id from public.menu_categories where slug = 'desserts'), 'date-fatteh',
  'Date Fatteh', 'Fatteh aux dattes', 'فتة تمر',
  'A traditional Yemeni dessert combining dates and pieces of Yemeni bread with butter and vegetable oil, finished with black seeds.', 'Un dessert yéménite traditionnel mariant dattes et morceaux de pain yéménite au beurre et à l’huile végétale, fini aux graines noires.', 'حلوى يمنية تقليدية تجمع التمر وقطع الخبز اليمني مع الزبدة والزيت النباتي، تُختم بحبة البركة.',
  '', '', '',
  '', '', '', '', '', '', 'assets/dishes/date-fatteh.jpg', true)
on conflict (slug) do update set category_id = excluded.category_id,
  name_en = excluded.name_en, name_fr = excluded.name_fr, name_ar = excluded.name_ar,
  description_en = excluded.description_en, description_fr = excluded.description_fr,
  description_ar = excluded.description_ar, pronunciation_en = excluded.pronunciation_en,
  pronunciation_fr = excluded.pronunciation_fr, pronunciation_ar = excluded.pronunciation_ar,
  story_en = excluded.story_en, story_fr = excluded.story_fr, story_ar = excluded.story_ar,
  badge_en = excluded.badge_en, badge_fr = excluded.badge_fr, badge_ar = excluded.badge_ar,
  image_url = excluded.image_url, active = true, updated_at = now();
insert into public.branch_menu_items (branch_slug, menu_item_id, price_cents, available, sort_order)
values ('ottawa', (select id from public.menu_items where slug = 'date-fatteh'), 1195, true, 370)
on conflict (branch_slug, menu_item_id) do update set price_cents = excluded.price_cents,
  available = excluded.available, sort_order = excluded.sort_order;

insert into public.menu_items (id, category_id, slug, name_en, name_fr, name_ar,
  description_en, description_fr, description_ar,
  pronunciation_en, pronunciation_fr, pronunciation_ar,
  story_en, story_fr, story_ar, badge_en, badge_fr, badge_ar, image_url, active)
values ('a7a10000-0000-4000-8000-000000000135', (select id from public.menu_categories where slug = 'desserts'), 'areeka',
  'Areeka', 'Areeka', 'عريكة',
  'Rich date bread pudding topped with smooth white cream, black seeds, toasted almonds, and sweet golden honey.', 'Riche pudding de pain aux dattes, nappé d’une crème blanche onctueuse, de graines noires, d’amandes grillées et de miel doré.', 'بودينغ خبز بالتمر غنيّ تعلوه قشطة بيضاء ناعمة وحبة البركة ولوز محمّص وعسل ذهبي.',
  '', '', '',
  '', '', '', '', '', '', 'assets/dishes/areeka.jpg', true)
on conflict (slug) do update set category_id = excluded.category_id,
  name_en = excluded.name_en, name_fr = excluded.name_fr, name_ar = excluded.name_ar,
  description_en = excluded.description_en, description_fr = excluded.description_fr,
  description_ar = excluded.description_ar, pronunciation_en = excluded.pronunciation_en,
  pronunciation_fr = excluded.pronunciation_fr, pronunciation_ar = excluded.pronunciation_ar,
  story_en = excluded.story_en, story_fr = excluded.story_fr, story_ar = excluded.story_ar,
  badge_en = excluded.badge_en, badge_fr = excluded.badge_fr, badge_ar = excluded.badge_ar,
  image_url = excluded.image_url, active = true, updated_at = now();
insert into public.branch_menu_items (branch_slug, menu_item_id, price_cents, available, sort_order)
values ('ottawa', (select id from public.menu_items where slug = 'areeka'), 1795, true, 380)
on conflict (branch_slug, menu_item_id) do update set price_cents = excluded.price_cents,
  available = excluded.available, sort_order = excluded.sort_order;

insert into public.menu_items (id, category_id, slug, name_en, name_fr, name_ar,
  description_en, description_fr, description_ar,
  pronunciation_en, pronunciation_fr, pronunciation_ar,
  story_en, story_fr, story_ar, badge_en, badge_fr, badge_ar, image_url, active)
values ('a7a10000-0000-4000-8000-000000000136', (select id from public.menu_categories where slug = 'desserts'), 'knafeh',
  'Knafeh', 'Knafeh', 'كنافة',
  'Crispy spun pastry soaked in fragrant sugar syrup and layered with rich, gooey cheese.', 'Pâte filée croustillante imbibée d’un sirop parfumé, en couches avec un fromage riche et fondant.', 'عجينة شعيرية مقرمشة منقوعة في قطر معطّر وطبقات من جبن غني ذائب.',
  '', '', '',
  '', '', '', '', '', '', 'assets/dishes/knafeh.jpg', true)
on conflict (slug) do update set category_id = excluded.category_id,
  name_en = excluded.name_en, name_fr = excluded.name_fr, name_ar = excluded.name_ar,
  description_en = excluded.description_en, description_fr = excluded.description_fr,
  description_ar = excluded.description_ar, pronunciation_en = excluded.pronunciation_en,
  pronunciation_fr = excluded.pronunciation_fr, pronunciation_ar = excluded.pronunciation_ar,
  story_en = excluded.story_en, story_fr = excluded.story_fr, story_ar = excluded.story_ar,
  badge_en = excluded.badge_en, badge_fr = excluded.badge_fr, badge_ar = excluded.badge_ar,
  image_url = excluded.image_url, active = true, updated_at = now();
insert into public.branch_menu_items (branch_slug, menu_item_id, price_cents, available, sort_order)
values ('ottawa', (select id from public.menu_items where slug = 'knafeh'), 1795, true, 390)
on conflict (branch_slug, menu_item_id) do update set price_cents = excluded.price_cents,
  available = excluded.available, sort_order = excluded.sort_order;

insert into public.menu_items (id, category_id, slug, name_en, name_fr, name_ar,
  description_en, description_fr, description_ar,
  pronunciation_en, pronunciation_fr, pronunciation_ar,
  story_en, story_fr, story_ar, badge_en, badge_fr, badge_ar, image_url, active)
values ('a7a10000-0000-4000-8000-000000000137', (select id from public.menu_categories where slug = 'beverages'), 'signature-mocktail',
  'Signature Mocktail', 'Mocktail signature', 'موكتيل مميز',
  'A refreshing blend of mango, apple, banana, date paste, condensed milk, and almond.', 'Un mélange rafraîchissant de mangue, de pomme, de banane, de pâte de dattes, de lait concentré et d’amande.', 'مزيج منعش من المانجو والتفاح والموز ومعجون التمر والحليب المكثّف واللوز.',
  '', '', '',
  '', '', '', '', '', '', 'assets/dishes/signature-mocktail.jpg', true)
on conflict (slug) do update set category_id = excluded.category_id,
  name_en = excluded.name_en, name_fr = excluded.name_fr, name_ar = excluded.name_ar,
  description_en = excluded.description_en, description_fr = excluded.description_fr,
  description_ar = excluded.description_ar, pronunciation_en = excluded.pronunciation_en,
  pronunciation_fr = excluded.pronunciation_fr, pronunciation_ar = excluded.pronunciation_ar,
  story_en = excluded.story_en, story_fr = excluded.story_fr, story_ar = excluded.story_ar,
  badge_en = excluded.badge_en, badge_fr = excluded.badge_fr, badge_ar = excluded.badge_ar,
  image_url = excluded.image_url, active = true, updated_at = now();
insert into public.branch_menu_items (branch_slug, menu_item_id, price_cents, available, sort_order)
values ('ottawa', (select id from public.menu_items where slug = 'signature-mocktail'), 1195, true, 400)
on conflict (branch_slug, menu_item_id) do update set price_cents = excluded.price_cents,
  available = excluded.available, sort_order = excluded.sort_order;

insert into public.menu_items (id, category_id, slug, name_en, name_fr, name_ar,
  description_en, description_fr, description_ar,
  pronunciation_en, pronunciation_fr, pronunciation_ar,
  story_en, story_fr, story_ar, badge_en, badge_fr, badge_ar, image_url, active)
values ('a7a10000-0000-4000-8000-000000000138', (select id from public.menu_categories where slug = 'beverages'), 'mango-juice',
  'Mango Juice', 'Jus de mangue', 'عصير مانجو',
  'Sweet, refreshing mango juice prepared Yemeni style.', 'Jus de mangue doux et rafraîchissant, préparé à la yéménite.', 'عصير مانجو حلو ومنعش يُحضَّر على الطريقة اليمنية.',
  '', '', '',
  'Mangoes ripen along Yemen’s Red Sea plain, the Tihama, and are pressed into a cool, sweet drink.', 'Les mangues mûrissent sur la plaine côtière de la mer Rouge, la Tihama, et deviennent une boisson fraîche et douce.', 'ينضج المانجو في سهل تهامة على البحر الأحمر، ويُعصر شراباً بارداً حلو المذاق.', '', '', '', 'assets/dishes/mango-juice.jpg', true)
on conflict (slug) do update set category_id = excluded.category_id,
  name_en = excluded.name_en, name_fr = excluded.name_fr, name_ar = excluded.name_ar,
  description_en = excluded.description_en, description_fr = excluded.description_fr,
  description_ar = excluded.description_ar, pronunciation_en = excluded.pronunciation_en,
  pronunciation_fr = excluded.pronunciation_fr, pronunciation_ar = excluded.pronunciation_ar,
  story_en = excluded.story_en, story_fr = excluded.story_fr, story_ar = excluded.story_ar,
  badge_en = excluded.badge_en, badge_fr = excluded.badge_fr, badge_ar = excluded.badge_ar,
  image_url = excluded.image_url, active = true, updated_at = now();
insert into public.branch_menu_items (branch_slug, menu_item_id, price_cents, available, sort_order)
values ('ottawa', (select id from public.menu_items where slug = 'mango-juice'), 1195, true, 410)
on conflict (branch_slug, menu_item_id) do update set price_cents = excluded.price_cents,
  available = excluded.available, sort_order = excluded.sort_order;

insert into public.menu_items (id, category_id, slug, name_en, name_fr, name_ar,
  description_en, description_fr, description_ar,
  pronunciation_en, pronunciation_fr, pronunciation_ar,
  story_en, story_fr, story_ar, badge_en, badge_fr, badge_ar, image_url, active)
values ('a7a10000-0000-4000-8000-000000000139', (select id from public.menu_categories where slug = 'beverages'), 'lemon-mint-juice',
  'Lemon & Mint Juice', 'Jus citron-menthe', 'عصير ليمون ونعناع',
  'A refreshing blend of lemon and mint with a bright, zesty flavor.', 'Un mélange rafraîchissant de citron et de menthe, au goût vif et zesté.', 'مزيج منعش من الليمون والنعناع بنكهة زاهية وحمضية.',
  '', '', '',
  '', '', '', '', '', '', 'assets/dishes/lemon-mint-juice.jpg', true)
on conflict (slug) do update set category_id = excluded.category_id,
  name_en = excluded.name_en, name_fr = excluded.name_fr, name_ar = excluded.name_ar,
  description_en = excluded.description_en, description_fr = excluded.description_fr,
  description_ar = excluded.description_ar, pronunciation_en = excluded.pronunciation_en,
  pronunciation_fr = excluded.pronunciation_fr, pronunciation_ar = excluded.pronunciation_ar,
  story_en = excluded.story_en, story_fr = excluded.story_fr, story_ar = excluded.story_ar,
  badge_en = excluded.badge_en, badge_fr = excluded.badge_fr, badge_ar = excluded.badge_ar,
  image_url = excluded.image_url, active = true, updated_at = now();
insert into public.branch_menu_items (branch_slug, menu_item_id, price_cents, available, sort_order)
values ('ottawa', (select id from public.menu_items where slug = 'lemon-mint-juice'), 1195, true, 420)
on conflict (branch_slug, menu_item_id) do update set price_cents = excluded.price_cents,
  available = excluded.available, sort_order = excluded.sort_order;

insert into public.menu_items (id, category_id, slug, name_en, name_fr, name_ar,
  description_en, description_fr, description_ar,
  pronunciation_en, pronunciation_fr, pronunciation_ar,
  story_en, story_fr, story_ar, badge_en, badge_fr, badge_ar, image_url, active)
values ('a7a10000-0000-4000-8000-000000000140', (select id from public.menu_categories where slug = 'beverages'), 'ayran-yogurt-drink',
  'Ayran Yogurt Drink', 'Ayran (boisson au yaourt)', 'عيران (شراب زبادي)',
  'A traditional, refreshing yogurt drink served chilled.', 'Une boisson au yaourt traditionnelle et rafraîchissante, servie bien fraîche.', 'شراب زبادي تقليدي منعش يُقدَّم بارداً.',
  '', '', '',
  '', '', '', '', '', '', 'assets/dishes/ayran-yogurt-drink.jpg', true)
on conflict (slug) do update set category_id = excluded.category_id,
  name_en = excluded.name_en, name_fr = excluded.name_fr, name_ar = excluded.name_ar,
  description_en = excluded.description_en, description_fr = excluded.description_fr,
  description_ar = excluded.description_ar, pronunciation_en = excluded.pronunciation_en,
  pronunciation_fr = excluded.pronunciation_fr, pronunciation_ar = excluded.pronunciation_ar,
  story_en = excluded.story_en, story_fr = excluded.story_fr, story_ar = excluded.story_ar,
  badge_en = excluded.badge_en, badge_fr = excluded.badge_fr, badge_ar = excluded.badge_ar,
  image_url = excluded.image_url, active = true, updated_at = now();
insert into public.branch_menu_items (branch_slug, menu_item_id, price_cents, available, sort_order)
values ('ottawa', (select id from public.menu_items where slug = 'ayran-yogurt-drink'), 395, true, 430)
on conflict (branch_slug, menu_item_id) do update set price_cents = excluded.price_cents,
  available = excluded.available, sort_order = excluded.sort_order;

insert into public.menu_items (id, category_id, slug, name_en, name_fr, name_ar,
  description_en, description_fr, description_ar,
  pronunciation_en, pronunciation_fr, pronunciation_ar,
  story_en, story_fr, story_ar, badge_en, badge_fr, badge_ar, image_url, active)
values ('a7a10000-0000-4000-8000-000000000141', (select id from public.menu_categories where slug = 'beverages'), 'soft-drinks',
  'Soft Drinks', 'Boissons gazeuses', 'مشروبات غازية',
  'Choose from our selection of chilled soft drinks.', 'Choisissez parmi notre sélection de boissons gazeuses bien fraîches.', 'اختر من تشكيلتنا من المشروبات الغازية المبرّدة.',
  '', '', '',
  '', '', '', '', '', '', 'assets/dishes/soft-drinks.jpg', true)
on conflict (slug) do update set category_id = excluded.category_id,
  name_en = excluded.name_en, name_fr = excluded.name_fr, name_ar = excluded.name_ar,
  description_en = excluded.description_en, description_fr = excluded.description_fr,
  description_ar = excluded.description_ar, pronunciation_en = excluded.pronunciation_en,
  pronunciation_fr = excluded.pronunciation_fr, pronunciation_ar = excluded.pronunciation_ar,
  story_en = excluded.story_en, story_fr = excluded.story_fr, story_ar = excluded.story_ar,
  badge_en = excluded.badge_en, badge_fr = excluded.badge_fr, badge_ar = excluded.badge_ar,
  image_url = excluded.image_url, active = true, updated_at = now();
insert into public.branch_menu_items (branch_slug, menu_item_id, price_cents, available, sort_order)
values ('ottawa', (select id from public.menu_items where slug = 'soft-drinks'), 295, true, 440)
on conflict (branch_slug, menu_item_id) do update set price_cents = excluded.price_cents,
  available = excluded.available, sort_order = excluded.sort_order;

insert into public.menu_items (id, category_id, slug, name_en, name_fr, name_ar,
  description_en, description_fr, description_ar,
  pronunciation_en, pronunciation_fr, pronunciation_ar,
  story_en, story_fr, story_ar, badge_en, badge_fr, badge_ar, image_url, active)
values ('a7a10000-0000-4000-8000-000000000008', (select id from public.menu_categories where slug = 'beverages'), 'adeni-chai',
  'Adeni Chai', 'Thé adéni', 'شاي عدني',
  'Traditional Adeni tea brewed with black tea, milk, and aromatic Yemeni spices. Contains milk.', 'Thé adéni traditionnel infusé de thé noir, de lait et d’épices yéménites aromatiques. Contient du lait.', 'شاي عدني تقليدي يُطبخ من الشاي الأسود والحليب والبهارات اليمنية العطرية. يحتوي على الحليب.',
  'AH-deh-nee chai', 'A-dé-ni tchaï', '',
  'Aden’s tea: strong black tea with milk and warm spices, the way the port city starts and ends a meal.', 'Le thé d’Aden : un thé noir corsé au lait et aux épices douces, comme on commence et finit un repas dans la ville portuaire.', 'شاي عدن: شاي أسود ثقيل بالحليب والبهارات الدافئة، يُشرب في عدن قبل الأكل وبعده.', '', '', '', 'assets/dishes/adeni-chai.jpg', true)
on conflict (slug) do update set category_id = excluded.category_id,
  name_en = excluded.name_en, name_fr = excluded.name_fr, name_ar = excluded.name_ar,
  description_en = excluded.description_en, description_fr = excluded.description_fr,
  description_ar = excluded.description_ar, pronunciation_en = excluded.pronunciation_en,
  pronunciation_fr = excluded.pronunciation_fr, pronunciation_ar = excluded.pronunciation_ar,
  story_en = excluded.story_en, story_fr = excluded.story_fr, story_ar = excluded.story_ar,
  badge_en = excluded.badge_en, badge_fr = excluded.badge_fr, badge_ar = excluded.badge_ar,
  image_url = excluded.image_url, active = true, updated_at = now();
insert into public.branch_menu_items (branch_slug, menu_item_id, price_cents, available, sort_order)
values ('ottawa', (select id from public.menu_items where slug = 'adeni-chai'), 475, true, 450)
on conflict (branch_slug, menu_item_id) do update set price_cents = excluded.price_cents,
  available = excluded.available, sort_order = excluded.sort_order;

-- Operating hours, published form (weekday: 0 = Sunday … 6 = Saturday, America/Toronto).
insert into public.branch_hours (branch_slug, weekday, opens_local, closes_local, closed)
values ('ottawa', 0, time '12:00', time '21:00', false),
  ('ottawa', 1, time '11:00', time '21:00', false),
  ('ottawa', 2, time '11:00', time '21:00', false),
  ('ottawa', 3, time '11:00', time '21:00', false),
  ('ottawa', 4, time '11:00', time '21:00', false),
  ('ottawa', 5, time '11:00', time '21:00', false),
  ('ottawa', 6, time '12:00', time '22:00', false)
on conflict (branch_slug, weekday) do update set opens_local = excluded.opens_local,
  closes_local = excluded.closes_local, closed = false;

-- Retire the provisional-only dishes and the old sample namespace: those rows are not the
-- restaurant's menu. Orders reference menu_items with on delete restrict, so nothing is
-- deleted; they are simply withdrawn from every storefront and from ordering.
update public.menu_items set active = false, updated_at = now()
 where slug in ('lamb-haneeth', 'yemeni-fahsa', 'yemeni-saltah', 'sahawiq-fresh-bread', 'fresh-mango-juice')
    or id::text like 'a2a10000-0000-4000-8000-%';
update public.branch_menu_items set available = false
 where menu_item_id in (select id from public.menu_items
   where slug in ('lamb-haneeth', 'yemeni-fahsa', 'yemeni-saltah', 'sahawiq-fresh-bread', 'fresh-mango-juice'))
    or menu_item_id::text like 'a2a10000-0000-4000-8000-%';

-- Withdraw the scaffolding categories of the provisional and sample menus once they hold no active dish
-- (2026-12-01; on staging this was done by hand on 2026-11-30). Nothing is deleted, and a category that
-- still holds an active dish is left alone.
update public.menu_categories c set active = false
 where c.slug in ('rice', 'traditional', 'sides', 'drinks', 'stews', 'small-plates')
   and c.active
   and not exists (select 1 from public.menu_items mi where mi.category_id = c.id and mi.active);

commit;

-- ============================================================================
-- OPTION GROUPS — complete data from MENU-DATA.md, unchanged.
-- The current schema has no option-group tables (they arrive with T-21) and
-- place_order carries item + quantity only, so the groups live here as a
-- structured record, ready to lift into the option tables as-is.
-- Prices in cents. Group keys are reused across items.
--
-- [drink]  Drink — required, choose 1, +0.
--   EN "Drink" / FR "Boisson" / AR "المشروب"
--   Pepsi / Pepsi Zero / Coke / Coke Diet / 7up / Crush Orange / Canada Dry /
--   Fanta Orange (brand names identical in all three languages).
-- [top+]   Extra toppings — optional, max 3, +95 each.
--   EN "Extra toppings" / FR "Garnitures supplémentaires" / AR "إضافات علوية"
--   Fried Onions / Oignons frits / بصل مقلي ·
--   Sliced Almonds / Amandes effilées / لوز شرائح ·
--   Raisins / Raisins secs / زبيب
-- [top-]   Remove toppings — optional, free, multi-select.
--   EN "Remove toppings" / FR "Retirer des garnitures" / AR "إزالة إضافات"
--   Almonds / Amandes / لوز · Fried Onions / Oignons frits / بصل مقلي ·
--   Raisins / Raisins secs / زبيب
-- [sah]    Extra Sahawiq — optional, +95 each, max 10.
--   EN "Extra Sahawiq (hot sauce)" / FR "Sahawiq supplémentaire (sauce
--   piquante)" / AR "سحاوق إضافي (صلصة حارة)"
-- [bread]  Bread add-on — optional.
--   EN "Add bread" / FR "Ajouter du pain" / AR "إضافة خبز"
--   Yemeni Bread / Pain yéménite / خبز يمني +345 ·
--   Pita Bread / Pain pita / خبز بيتا +0
-- [extra]  Dessert extras — optional, max 2, +145 each (masoub, date-fatteh).
--   EN "Extra" / FR "Supplément" / AR "إضافة"
--   Cream (Qishta) / Crème (Qishta) / قشطة · Honey / Miel / عسل
--
-- Per item (size groups are required, choose 1):
--   lamb-mandi-special-deal, chicken-mandi-special-deal: [drink] [top+] [top-]
--   muqalqal-meat, liver, yemeni-dry-white-beans, beans-mudara, shakshuka,
--     yemeni-foul: [bread]
--   chicken-mandi: Size — Quarter +0 / Half +840 / Whole +3000
--     (FR: Quart / Moitié / Entier · AR: ربع / نصف / كامل); [top+] [top-] [sah]
--   lamb-mandi: Size — Single +0 / Double +840
--     (FR: Simple / Double · AR: فردي / مزدوج); [top+] [top-] [sah]
--   haneeth-lamb: Size — Single 250G +0 / Double +840
--     (FR: Simple 250 g / Double · AR: فردي 250 غرام / مزدوج); [top+] [top-]
--   family-lamb-mandi: Size — Small 2–3 +0 / Large 5–6 +6000
--     (FR: Petit 2–3 / Grand 5–6 · AR: صغير 2–3 / كبير 5–6); [top+] [top-] [sah]
--   family-mix-mandi: Size — Small 2–3 +0 / Large 5–6 +5160
--     (FR: Petit 2–3 / Grand 5–6 · AR: صغير 2–3 / كبير 5–6); [top+] [top-] [sah]
--   fahsa: [bread]; Extra Sahawiq +95 (single extra, no max recorded)
--   salta: [bread]
--   mandi-rice: Size — Single +0 / Double +240 / Family Small (2–3) +960 /
--     Family Large (4–5) +2760 (FR: Simple / Double / Familial petit (2–3) /
--     Familial grand (4–5) · AR: فردي / مزدوج / عائلي صغير (2–3) / عائلي
--     كبير (4–5)); [top+] [top-] [sah]
--   masoub, date-fatteh: [extra]
--   soft-drinks: [drink]
--   Every other item: no option groups.
-- ============================================================================
