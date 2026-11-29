import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";

const root = new URL("..", import.meta.url).pathname;
const menu = JSON.parse(readFileSync(root + "menu.json", "utf8"));
const seed = readFileSync(root + "supabase/seed/azal-menu-provisional.sql", "utf8");
const script = readFileSync(root + "script.js", "utf8");
const checkout = readFileSync(root + "checkout.js", "utf8");

test("menu.json is generated from the seed and is not stale", () => {
  // The database is the single source. This is the guard that keeps it that way: hand-editing
  // menu.json, or changing the seed without regenerating, fails here instead of shipping two menus.
  execFileSync(process.execPath, [root + "tools/build-menu.mjs", "--check"], { stdio: "pipe" });
});

test("every dish carries the real database id, never a derived one", () => {
  for (const item of menu.items) {
    assert.match(item.id, /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/, item.slug);
    assert.ok(seed.includes(`'${item.id}'`), `${item.slug}: id is not the one the seed inserts`);
    assert.ok(seed.includes(`'${item.slug}'`), `${item.slug}: slug is not in the seed`);
  }
  assert.equal(new Set(menu.items.map((i) => i.id)).size, menu.items.length, "duplicate ids");
});

test("the retired synthetic id mapping is gone from the client", () => {
  // checkout.js used to build a menu_item_id as "a2a10000-0000-4000-8000-" + padded integer, so the
  // storefront's own numbering pretended to be database rows. Nothing may rebuild an id again.
  for (const [name, src] of [["checkout.js", checkout], ["script.js", script]]) {
    assert.doesNotMatch(src, /a2a10000/, name);
    assert.doesNotMatch(src, /itemUuid/, name);
    assert.doesNotMatch(src, /padStart\(12/, name);
  }
});

test("prices are whole cents and only ever stated in cents", () => {
  for (const item of menu.items) {
    assert.ok(Number.isInteger(item.priceCents) && item.priceCents > 0, item.slug);
    assert.ok(item.priceCents < 100000, `${item.slug}: implausible price`);
  }
});

test("every dish is complete in all three languages", () => {
  for (const item of menu.items)
    for (const field of ["name", "description"])
      for (const lang of ["en", "fr", "ar"])
        assert.ok(item[field][lang] && item[field][lang].trim(), `${item.slug}.${field}.${lang} is empty`);
  for (const c of menu.categories)
    for (const lang of ["en", "fr", "ar"]) assert.ok(c.name[lang].trim(), `category ${c.slug}.${lang}`);
});

test("Arabic dish names are Arabic, not an untranslated fallback", () => {
  // A silent English fallback in the Arabic menu is the defect this catches: it renders, it looks
  // deliberate, and only a reader of Arabic notices.
  for (const item of menu.items)
    assert.match(item.name.ar, /[؀-ۿ]/, `${item.slug}: name.ar has no Arabic letters`);
});

test("the pronunciation hint is per language, because EN and FR differ", () => {
  const mandi = menu.items.find((i) => i.slug === "lamb-mandi");
  assert.equal(mandi.say.en, "MAN-dee");
  assert.equal(mandi.say.fr, "MANN-di");
});

test("every dish belongs to a declared category, and categories are ordered", () => {
  const slugs = new Set(menu.categories.map((c) => c.slug));
  for (const item of menu.items) assert.ok(slugs.has(item.category), `${item.slug} -> ${item.category}`);
  const orders = menu.categories.map((c) => c.sortOrder);
  assert.deepEqual(orders, [...orders].sort((a, b) => a - b), "categories are not in sort order");
});
