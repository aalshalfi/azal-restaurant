-- AZAL provisional menu seed, generated from the trilingual content that already shipped in
-- script.js (Claude, 2026-11-29). Re-runnable: every statement keys on the slug or the primary key.
--
-- PRICES AND DISHES ARE PROVISIONAL. They are the same illustrative figures the site has shown all
-- along, moved into the database so there is one source instead of two. The owner replaces them from
-- the management screen, or by editing and re-running this file. Nothing here is a final AZAL price.
--
-- Photography is the same stock imagery, still not AZAL's own. Real photographs replace image_url.
--
-- Run after 0020. Safe to run more than once.

begin;

insert into public.branches (slug, name_en, name_fr, city, timezone, tax_rate_bps)
values ('ottawa', 'AZAL Ottawa', 'AZAL Ottawa', 'Ottawa', 'America/Toronto', 1300)
on conflict (slug) do nothing;

insert into public.menu_categories (slug, name_en, name_fr, name_ar, sort_order, active)
values ('rice', 'Rice', 'Riz et viandes', 'أرز ولحم', 10, true)
on conflict (slug) do update set name_en = excluded.name_en, name_fr = excluded.name_fr,
  name_ar = excluded.name_ar, sort_order = excluded.sort_order, active = true;
insert into public.menu_categories (slug, name_en, name_fr, name_ar, sort_order, active)
values ('traditional', 'Traditional', 'Traditionnel', 'أطباق تقليدية', 20, true)
on conflict (slug) do update set name_en = excluded.name_en, name_fr = excluded.name_fr,
  name_ar = excluded.name_ar, sort_order = excluded.sort_order, active = true;
insert into public.menu_categories (slug, name_en, name_fr, name_ar, sort_order, active)
values ('sides', 'Sides', 'Accompagnements', 'مقبّلات', 30, true)
on conflict (slug) do update set name_en = excluded.name_en, name_fr = excluded.name_fr,
  name_ar = excluded.name_ar, sort_order = excluded.sort_order, active = true;
insert into public.menu_categories (slug, name_en, name_fr, name_ar, sort_order, active)
values ('drinks', 'Drinks', 'Boissons', 'مشروبات', 40, true)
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
values ('a7a10000-0000-4000-8000-000000000001', (select id from public.menu_categories where slug = 'rice'), 'lamb-mandi',
  'Lamb Mandi', 'Mandi d’agneau', 'مندي لحم',
  'Lamb and rice cooked together until the meat is tender and the rice holds its flavour.', 'Agneau et riz cuits ensemble jusqu’à ce que la viande soit fondante et le riz bien parfumé.', 'يُطهى اللحم والأرز معًا حتى يطرى اللحم ويتشرّب الأرز نكهته.',
  'MAN-dee', 'MANN-di', '',
  'Born in Hadramaut: lamb and rice cooked together, the meat''s juices falling into the fragrant rice below.', 'Née dans l’Hadramaout : l’agneau et le riz cuisent ensemble, les sucs de la viande parfumant le riz en dessous.', 'أصله من حضرموت: يُطهى اللحم والأرز معًا، فتتساقط عصارة اللحم على الأرز المعطّر تحته.',
  'Signature', 'Spécialité', 'مميّز', 'https://images.unsplash.com/photo-1512058564366-18510be2db19?auto=format&fit=crop&w=900&q=80', true)
on conflict (slug) do update set category_id = excluded.category_id,
  name_en = excluded.name_en, name_fr = excluded.name_fr, name_ar = excluded.name_ar,
  description_en = excluded.description_en, description_fr = excluded.description_fr,
  description_ar = excluded.description_ar, pronunciation_en = excluded.pronunciation_en,
  pronunciation_fr = excluded.pronunciation_fr, pronunciation_ar = excluded.pronunciation_ar,
  story_en = excluded.story_en, story_fr = excluded.story_fr, story_ar = excluded.story_ar,
  badge_en = excluded.badge_en, badge_fr = excluded.badge_fr, badge_ar = excluded.badge_ar,
  image_url = excluded.image_url, active = true, updated_at = now();
insert into public.branch_menu_items (branch_slug, menu_item_id, price_cents, available, sort_order)
values ('ottawa', (select id from public.menu_items where slug = 'lamb-mandi'), 2499, true, 10)
on conflict (branch_slug, menu_item_id) do update set price_cents = excluded.price_cents,
  available = excluded.available, sort_order = excluded.sort_order;

insert into public.menu_items (id, category_id, slug, name_en, name_fr, name_ar,
  description_en, description_fr, description_ar,
  pronunciation_en, pronunciation_fr, pronunciation_ar,
  story_en, story_fr, story_ar, badge_en, badge_fr, badge_ar, image_url, active)
values ('a7a10000-0000-4000-8000-000000000002', (select id from public.menu_categories where slug = 'rice'), 'chicken-mandi',
  'Chicken Mandi', 'Mandi au poulet', 'مندي دجاج',
  'Spiced chicken over mandi rice, roasted until golden.', 'Poulet épicé sur riz mandi, rôti jusqu’à être doré.', 'دجاج متبّل على أرز المندي، يُشوى حتى يصبح ذهبياً.',
  'MAN-dee', 'MANN-di', '',
  'The same slow, smoky mandi method, lighter with chicken and a favourite for sharing.', 'La même cuisson lente et fumée du mandi, plus légère avec le poulet, idéale à partager.', 'المندي نفسه بطبخه البطيء ونكهة دخانه، أخفّ مع الدجاج ويحلو تقاسمه.',
  'Popular', 'Populaire', 'الأكثر طلبًا', 'https://images.unsplash.com/photo-1603894584373-5ac82b2ae398?auto=format&fit=crop&w=900&q=80', true)
on conflict (slug) do update set category_id = excluded.category_id,
  name_en = excluded.name_en, name_fr = excluded.name_fr, name_ar = excluded.name_ar,
  description_en = excluded.description_en, description_fr = excluded.description_fr,
  description_ar = excluded.description_ar, pronunciation_en = excluded.pronunciation_en,
  pronunciation_fr = excluded.pronunciation_fr, pronunciation_ar = excluded.pronunciation_ar,
  story_en = excluded.story_en, story_fr = excluded.story_fr, story_ar = excluded.story_ar,
  badge_en = excluded.badge_en, badge_fr = excluded.badge_fr, badge_ar = excluded.badge_ar,
  image_url = excluded.image_url, active = true, updated_at = now();
insert into public.branch_menu_items (branch_slug, menu_item_id, price_cents, available, sort_order)
values ('ottawa', (select id from public.menu_items where slug = 'chicken-mandi'), 1899, true, 20)
on conflict (branch_slug, menu_item_id) do update set price_cents = excluded.price_cents,
  available = excluded.available, sort_order = excluded.sort_order;

insert into public.menu_items (id, category_id, slug, name_en, name_fr, name_ar,
  description_en, description_fr, description_ar,
  pronunciation_en, pronunciation_fr, pronunciation_ar,
  story_en, story_fr, story_ar, badge_en, badge_fr, badge_ar, image_url, active)
values ('a7a10000-0000-4000-8000-000000000003', (select id from public.menu_categories where slug = 'rice'), 'lamb-haneeth',
  'Lamb Haneeth', 'Haneeth d’agneau', 'حنيذ لحم',
  'Lamb slow-roasted on the bone, simply seasoned.', 'Agneau rôti lentement sur l’os, simplement assaisonné.', 'لحم ضأن يُشوى على العظم على مهل، بتتبيلة بسيطة.',
  'ha-NEETH', 'ha-NIZ', '',
  'Lamb roasted slowly in a sealed oven until it falls off the bone, seasoned simply so the meat speaks.', 'Agneau rôti lentement en four fermé jusqu’à ce qu’il se détache de l’os, assaisonné simplement pour laisser parler la viande.', 'لحم يُشوى ببطء في فرن مغلق حتى ينفصل عن العظم، بتتبيلة بسيطة تترك للحم طعمه.',
  'Traditional', 'Traditionnel', 'تقليدي', 'https://images.unsplash.com/photo-1544025162-d76694265947?auto=format&fit=crop&w=900&q=80', true)
on conflict (slug) do update set category_id = excluded.category_id,
  name_en = excluded.name_en, name_fr = excluded.name_fr, name_ar = excluded.name_ar,
  description_en = excluded.description_en, description_fr = excluded.description_fr,
  description_ar = excluded.description_ar, pronunciation_en = excluded.pronunciation_en,
  pronunciation_fr = excluded.pronunciation_fr, pronunciation_ar = excluded.pronunciation_ar,
  story_en = excluded.story_en, story_fr = excluded.story_fr, story_ar = excluded.story_ar,
  badge_en = excluded.badge_en, badge_fr = excluded.badge_fr, badge_ar = excluded.badge_ar,
  image_url = excluded.image_url, active = true, updated_at = now();
insert into public.branch_menu_items (branch_slug, menu_item_id, price_cents, available, sort_order)
values ('ottawa', (select id from public.menu_items where slug = 'lamb-haneeth'), 2699, true, 30)
on conflict (branch_slug, menu_item_id) do update set price_cents = excluded.price_cents,
  available = excluded.available, sort_order = excluded.sort_order;

insert into public.menu_items (id, category_id, slug, name_en, name_fr, name_ar,
  description_en, description_fr, description_ar,
  pronunciation_en, pronunciation_fr, pronunciation_ar,
  story_en, story_fr, story_ar, badge_en, badge_fr, badge_ar, image_url, active)
values ('a7a10000-0000-4000-8000-000000000004', (select id from public.menu_categories where slug = 'traditional'), 'yemeni-fahsa',
  'Yemeni Fahsa', 'Fahsa yéménite', 'فحسة يمنية',
  'Shredded meat stew served bubbling, with bread for scooping.', 'Ragoût de viande effilochée servi bouillant, avec du pain pour saucer.', 'مرق لحم مفتّت يُقدَّم وهو يفور، ومعه خبز تغرف به.',
  'FAH-sah', 'FAH-sa', '',
  'A shredded-meat stew served sizzling in a stone pot, eaten by scooping it up with warm bread.', 'Un ragoût de viande effilochée servi bouillant dans une marmite en pierre, à saisir avec du pain chaud.', 'مرق لحم مفتّت يُقدَّم وهو يفور في مقلى حجري، ويُغرف بالخبز الساخن.',
  '', '', '', 'https://commons.wikimedia.org/wiki/Special:FilePath/%D8%AE%D8%A8%D8%B2_%D9%85%D9%84%D9%88%D8%AD.jpg?width=900', true)
on conflict (slug) do update set category_id = excluded.category_id,
  name_en = excluded.name_en, name_fr = excluded.name_fr, name_ar = excluded.name_ar,
  description_en = excluded.description_en, description_fr = excluded.description_fr,
  description_ar = excluded.description_ar, pronunciation_en = excluded.pronunciation_en,
  pronunciation_fr = excluded.pronunciation_fr, pronunciation_ar = excluded.pronunciation_ar,
  story_en = excluded.story_en, story_fr = excluded.story_fr, story_ar = excluded.story_ar,
  badge_en = excluded.badge_en, badge_fr = excluded.badge_fr, badge_ar = excluded.badge_ar,
  image_url = excluded.image_url, active = true, updated_at = now();
insert into public.branch_menu_items (branch_slug, menu_item_id, price_cents, available, sort_order)
values ('ottawa', (select id from public.menu_items where slug = 'yemeni-fahsa'), 1999, true, 40)
on conflict (branch_slug, menu_item_id) do update set price_cents = excluded.price_cents,
  available = excluded.available, sort_order = excluded.sort_order;

insert into public.menu_items (id, category_id, slug, name_en, name_fr, name_ar,
  description_en, description_fr, description_ar,
  pronunciation_en, pronunciation_fr, pronunciation_ar,
  story_en, story_fr, story_ar, badge_en, badge_fr, badge_ar, image_url, active)
values ('a7a10000-0000-4000-8000-000000000005', (select id from public.menu_categories where slug = 'traditional'), 'yemeni-saltah',
  'Yemeni Saltah', 'Saltah yéménite', 'سلتة يمنية',
  'A hot stew finished with whipped fenugreek, eaten with bread.', 'Un ragoût chaud nappé de fenugrec fouetté, à manger avec du pain.', 'مرق ساخن تعلوه الحلبة المخفوقة، يؤكل بالخبز.',
  'SAL-tah', 'SAL-ta', '',
  'Often called Yemen’s national dish: a bubbling stew topped with whipped fenugreek, the table’s centrepiece.', 'Souvent appelé le plat national du Yémen : un ragoût mijoté couronné d’une mousse de fenugrec, au centre de la table.', 'كثيراً ما تُسمّى طبق اليمن الوطني: مرق يفور تعلوه الحلبة المخفوقة، وهي قلب السفرة.',
  '', '', '', 'https://images.unsplash.com/photo-1547592166-23ac45744acd?auto=format&fit=crop&w=900&q=80', true)
on conflict (slug) do update set category_id = excluded.category_id,
  name_en = excluded.name_en, name_fr = excluded.name_fr, name_ar = excluded.name_ar,
  description_en = excluded.description_en, description_fr = excluded.description_fr,
  description_ar = excluded.description_ar, pronunciation_en = excluded.pronunciation_en,
  pronunciation_fr = excluded.pronunciation_fr, pronunciation_ar = excluded.pronunciation_ar,
  story_en = excluded.story_en, story_fr = excluded.story_fr, story_ar = excluded.story_ar,
  badge_en = excluded.badge_en, badge_fr = excluded.badge_fr, badge_ar = excluded.badge_ar,
  image_url = excluded.image_url, active = true, updated_at = now();
insert into public.branch_menu_items (branch_slug, menu_item_id, price_cents, available, sort_order)
values ('ottawa', (select id from public.menu_items where slug = 'yemeni-saltah'), 1799, true, 50)
on conflict (branch_slug, menu_item_id) do update set price_cents = excluded.price_cents,
  available = excluded.available, sort_order = excluded.sort_order;

insert into public.menu_items (id, category_id, slug, name_en, name_fr, name_ar,
  description_en, description_fr, description_ar,
  pronunciation_en, pronunciation_fr, pronunciation_ar,
  story_en, story_fr, story_ar, badge_en, badge_fr, badge_ar, image_url, active)
values ('a7a10000-0000-4000-8000-000000000006', (select id from public.menu_categories where slug = 'sides'), 'sahawiq-fresh-bread',
  'Sahawiq & Fresh Bread', 'Sahawiq et pain frais', 'سحاوق وخبز طازج',
  'Warm bread with fresh chilli, tomato and garlic relish.', 'Pain chaud et sauce fraîche au piment, tomate et ail.', 'خبز دافئ مع صلصة طازجة من الفلفل والطماطم والثوم.',
  'sa-HA-wik', 'sa-HA-wik', '',
  'A fresh chilli, tomato and garlic relish that sits beside nearly every Yemeni meal, made for tearing bread into.', 'Une sauce fraîche de piment, tomate et ail présente à presque tous les repas yéménites, faite pour y tremper le pain.', 'صلصة طازجة من الفلفل والطماطم والثوم، لا تكاد تغيب عن وجبة يمنية، ويُغمس فيها الخبز.',
  '', '', '', 'https://images.unsplash.com/photo-1549931319-a545dcf3bc73?auto=format&fit=crop&w=900&q=80', true)
on conflict (slug) do update set category_id = excluded.category_id,
  name_en = excluded.name_en, name_fr = excluded.name_fr, name_ar = excluded.name_ar,
  description_en = excluded.description_en, description_fr = excluded.description_fr,
  description_ar = excluded.description_ar, pronunciation_en = excluded.pronunciation_en,
  pronunciation_fr = excluded.pronunciation_fr, pronunciation_ar = excluded.pronunciation_ar,
  story_en = excluded.story_en, story_fr = excluded.story_fr, story_ar = excluded.story_ar,
  badge_en = excluded.badge_en, badge_fr = excluded.badge_fr, badge_ar = excluded.badge_ar,
  image_url = excluded.image_url, active = true, updated_at = now();
insert into public.branch_menu_items (branch_slug, menu_item_id, price_cents, available, sort_order)
values ('ottawa', (select id from public.menu_items where slug = 'sahawiq-fresh-bread'), 599, true, 60)
on conflict (branch_slug, menu_item_id) do update set price_cents = excluded.price_cents,
  available = excluded.available, sort_order = excluded.sort_order;

insert into public.menu_items (id, category_id, slug, name_en, name_fr, name_ar,
  description_en, description_fr, description_ar,
  pronunciation_en, pronunciation_fr, pronunciation_ar,
  story_en, story_fr, story_ar, badge_en, badge_fr, badge_ar, image_url, active)
values ('a7a10000-0000-4000-8000-000000000007', (select id from public.menu_categories where slug = 'sides'), 'hummus',
  'Hummus', 'Houmous', 'حمّص',
  'Smooth chickpea purée with olive oil.', 'Purée de pois chiches onctueuse à l’huile d’olive.', 'حمّص ناعم مهروس بزيت الزيتون.',
  'HOOM-moos', 'HOU-mous', '',
  'A dish many cuisines share, here a gentle starter to the table beside the Yemeni plates.', 'Un plat que se partagent bien des cuisines ; ici, une entrée douce aux côtés des plats yéménites.', 'طبق تعرفه مطابخ كثيرة، وهو هنا مقبّلة خفيفة إلى جانب الأطباق اليمنية.',
  '', '', '', 'https://commons.wikimedia.org/wiki/Special:FilePath/HummusLebanese.jpg?width=900', true)
on conflict (slug) do update set category_id = excluded.category_id,
  name_en = excluded.name_en, name_fr = excluded.name_fr, name_ar = excluded.name_ar,
  description_en = excluded.description_en, description_fr = excluded.description_fr,
  description_ar = excluded.description_ar, pronunciation_en = excluded.pronunciation_en,
  pronunciation_fr = excluded.pronunciation_fr, pronunciation_ar = excluded.pronunciation_ar,
  story_en = excluded.story_en, story_fr = excluded.story_fr, story_ar = excluded.story_ar,
  badge_en = excluded.badge_en, badge_fr = excluded.badge_fr, badge_ar = excluded.badge_ar,
  image_url = excluded.image_url, active = true, updated_at = now();
insert into public.branch_menu_items (branch_slug, menu_item_id, price_cents, available, sort_order)
values ('ottawa', (select id from public.menu_items where slug = 'hummus'), 799, true, 70)
on conflict (branch_slug, menu_item_id) do update set price_cents = excluded.price_cents,
  available = excluded.available, sort_order = excluded.sort_order;

insert into public.menu_items (id, category_id, slug, name_en, name_fr, name_ar,
  description_en, description_fr, description_ar,
  pronunciation_en, pronunciation_fr, pronunciation_ar,
  story_en, story_fr, story_ar, badge_en, badge_fr, badge_ar, image_url, active)
values ('a7a10000-0000-4000-8000-000000000008', (select id from public.menu_categories where slug = 'drinks'), 'adeni-chai',
  'Adeni Chai', 'Thé adéni', 'شاي عدني',
  'Black tea brewed with milk and warm spices.', 'Thé noir infusé au lait et aux épices douces.', 'شاي أسود يُطبخ مع الحليب والبهارات الدافئة.',
  'AH-deh-nee chai', 'A-dé-ni tchaï', '',
  'Aden’s tea: strong black tea with milk and warm spices, the way the port city starts and ends a meal.', 'Le thé d’Aden : un thé noir corsé au lait et aux épices douces, comme on commence et finit un repas dans la ville portuaire.', 'شاي عدن: شاي أسود ثقيل بالحليب والبهارات الدافئة، يُشرب في عدن قبل الأكل وبعده.',
  '', '', '', 'https://commons.wikimedia.org/wiki/Special:FilePath/Chai_In_Sakora.jpg?width=900', true)
on conflict (slug) do update set category_id = excluded.category_id,
  name_en = excluded.name_en, name_fr = excluded.name_fr, name_ar = excluded.name_ar,
  description_en = excluded.description_en, description_fr = excluded.description_fr,
  description_ar = excluded.description_ar, pronunciation_en = excluded.pronunciation_en,
  pronunciation_fr = excluded.pronunciation_fr, pronunciation_ar = excluded.pronunciation_ar,
  story_en = excluded.story_en, story_fr = excluded.story_fr, story_ar = excluded.story_ar,
  badge_en = excluded.badge_en, badge_fr = excluded.badge_fr, badge_ar = excluded.badge_ar,
  image_url = excluded.image_url, active = true, updated_at = now();
insert into public.branch_menu_items (branch_slug, menu_item_id, price_cents, available, sort_order)
values ('ottawa', (select id from public.menu_items where slug = 'adeni-chai'), 399, true, 80)
on conflict (branch_slug, menu_item_id) do update set price_cents = excluded.price_cents,
  available = excluded.available, sort_order = excluded.sort_order;

insert into public.menu_items (id, category_id, slug, name_en, name_fr, name_ar,
  description_en, description_fr, description_ar,
  pronunciation_en, pronunciation_fr, pronunciation_ar,
  story_en, story_fr, story_ar, badge_en, badge_fr, badge_ar, image_url, active)
values ('a7a10000-0000-4000-8000-000000000009', (select id from public.menu_categories where slug = 'drinks'), 'fresh-mango-juice',
  'Fresh Mango Juice', 'Jus de mangue frais', 'عصير مانجو طازج',
  'Ripe mango, pressed and served cold.', 'Mangue mûre pressée, servie bien froide.', 'مانجو ناضجة تُعصر وتُقدَّم باردة.',
  '', '', '',
  'Mangoes ripen along Yemen’s Red Sea plain, the Tihama, and are pressed into a cool, sweet drink.', 'Les mangues mûrissent sur la plaine côtière de la mer Rouge, la Tihama, et deviennent une boisson fraîche et douce.', 'ينضج المانجو في سهل تهامة على البحر الأحمر، ويُعصر شراباً بارداً حلو المذاق.',
  '', '', '', 'https://commons.wikimedia.org/wiki/Special:FilePath/Mango_juice.JPG?width=900', true)
on conflict (slug) do update set category_id = excluded.category_id,
  name_en = excluded.name_en, name_fr = excluded.name_fr, name_ar = excluded.name_ar,
  description_en = excluded.description_en, description_fr = excluded.description_fr,
  description_ar = excluded.description_ar, pronunciation_en = excluded.pronunciation_en,
  pronunciation_fr = excluded.pronunciation_fr, pronunciation_ar = excluded.pronunciation_ar,
  story_en = excluded.story_en, story_fr = excluded.story_fr, story_ar = excluded.story_ar,
  badge_en = excluded.badge_en, badge_fr = excluded.badge_fr, badge_ar = excluded.badge_ar,
  image_url = excluded.image_url, active = true, updated_at = now();
insert into public.branch_menu_items (branch_slug, menu_item_id, price_cents, available, sort_order)
values ('ottawa', (select id from public.menu_items where slug = 'fresh-mango-juice'), 549, true, 90)
on conflict (branch_slug, menu_item_id) do update set price_cents = excluded.price_cents,
  available = excluded.available, sort_order = excluded.sort_order;

-- Retire the old sample namespace: those rows pretended to be the menu via the synthetic id
-- formula in checkout.js. Orders reference menu_items with on delete restrict, so nothing is
-- deleted; they are simply withdrawn from every storefront and from ordering.
update public.menu_items set active = false, updated_at = now()
 where id::text like 'a2a10000-0000-4000-8000-%';
update public.branch_menu_items set available = false
 where menu_item_id::text like 'a2a10000-0000-4000-8000-%';

commit;
