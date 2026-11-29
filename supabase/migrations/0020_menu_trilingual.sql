-- AZAL 0020: the menu becomes the site's single source of truth, in all three languages (Claude).
-- Apply after 0019. Idempotent. Lead/owner only; never applied from a branch.
--
-- Why: the storefront menu lived as a hardcoded array in script.js, with a synthetic id formula
-- ("a2a10000-0000-4000-8000-" + padded id) pretending those ids were database rows. Any real menu
-- broke that mapping. The schema already carried per-branch price_cents, available (the Sold Out
-- switch), sort_order, image_url, categories, option groups and public read policies for anonymous
-- visitors. The only gap was language: menu_items held name_en and name_fr while the site is
-- EN/FR/AR, and the storefront's pronunciation, story and badge had nowhere to live. This closes
-- that gap so one row serves every language and the management screen can edit it.
--
-- No data is deleted and no existing column changes type or nullability.

alter table public.menu_items
  add column if not exists name_ar text not null default '',
  add column if not exists description_ar text not null default '',
  -- The pronunciation hint shown beside the name. It is per language, not shared: the English hint
  -- for Lamb Mandi is "MAN-dee" and the French is "MANN-di". Arabic needs none, since the script
  -- already carries it, so that column normally stays empty.
  add column if not exists pronunciation_en text not null default '',
  add column if not exists pronunciation_fr text not null default '',
  add column if not exists pronunciation_ar text not null default '',
  add column if not exists story_en text not null default '',
  add column if not exists story_fr text not null default '',
  add column if not exists story_ar text not null default '',
  -- The small card label: Signature / Popular / Traditional. Empty means no badge.
  add column if not exists badge_en text not null default '',
  add column if not exists badge_fr text not null default '',
  add column if not exists badge_ar text not null default '';

alter table public.menu_categories
  add column if not exists name_ar text not null default '';

-- An item may not be shown to guests in a language it has no name in. The storefront falls back to
-- English rather than printing an empty card, but an active item with no Arabic name is a content
-- gap the management screen should surface, so record the intent here as a comment rather than a
-- constraint that would block the owner from saving a half-finished item.
comment on column public.menu_items.name_ar is
  'Arabic dish name. Empty means the storefront falls back to name_en for Arabic visitors.';
comment on column public.branch_menu_items.available is
  'False is the Sold Out switch: the item stays listed and visible but cannot be ordered.';

-- menu_items.active and branch_menu_items.available both default to false, so a newly seeded item is
-- invisible until someone turns it on. That is the right default and is left alone.

-- Sold Out must mean "shown, greyed out and not orderable", not "vanished".
--
-- The baseline policy exposed a branch_menu_items row only while `available` was true, so turning a
-- dish Sold Out deleted it from the storefront: a guest who saw Hummus yesterday finds no trace of it
-- today and cannot tell whether it is sold out or gone for good. That also makes the management
-- Sold Out switch useless as a switch, since the only visible effect is disappearance.
--
-- A price and an availability flag are not secrets, so the row is now readable either way and the
-- storefront renders an unavailable dish greyed out with a Sold Out label. Nothing about ordering
-- relaxes: place_order still refuses an unavailable item server-side (0004, `invalid_items`), which
-- tests/sql/menu-source-behaviour.sql pins, so the page cannot be tricked into ordering one.
drop policy if exists branch_menu_public_available on public.branch_menu_items;
drop policy if exists branch_menu_public_listed on public.branch_menu_items;
create policy branch_menu_public_listed on public.branch_menu_items
  for select to anon, authenticated using (
    exists (select 1 from public.branches b where b.slug = branch_slug and b.active)
  );
