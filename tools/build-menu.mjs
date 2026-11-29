#!/usr/bin/env node
// Generate menu.json — the storefront's copy of the menu — from the same source as the database seed.
//
// The database is the single source of truth. This file exists so the page paints the menu with no
// network round-trip (instant on a phone, and the storefront never goes blank because Supabase is
// slow or unreachable). menu-source.js then refreshes availability and price from the database in the
// background, so a Sold Out switch in the management screen still shows up within seconds.
//
// The ids here are the REAL database uuids from supabase/seed/azal-menu-provisional.sql, so the cart
// and place_order carry database ids and nothing has to be mapped. tests/menu-source.test.mjs
// asserts this file and the seed agree, so hand-editing either one fails CI.
//
// Usage: node tools/build-menu.mjs            (writes menu.json)
//        node tools/build-menu.mjs --check    (exit 1 if menu.json is stale)
import { readFileSync, writeFileSync } from "node:fs";

const root = new URL("..", import.meta.url).pathname;
const seed = readFileSync(root + "supabase/seed/azal-menu-provisional.sql", "utf8");

// Read the seed's own inserts, so this generator cannot drift from what the database will hold.
const unq = (s) => s.slice(1, -1).replace(/''/g, "'");
const fields = (row) => {
  const out = [];
  let i = 0;
  while (i < row.length) {
    if (row[i] === "'") { let j = i + 1; while (j < row.length) { if (row[j] === "'" && row[j + 1] === "'") j += 2; else if (row[j] === "'") break; else j++; } out.push(unq(row.slice(i, j + 1))); i = j + 1; }
    else if (/[,\s]/.test(row[i])) i++;
    else { let j = i; while (j < row.length && !/[,\s]/.test(row[j])) j++; out.push(row.slice(i, j)); i = j; }
  }
  return out;
};

const categories = new Map();
for (const m of seed.matchAll(/insert into public\.menu_categories[\s\S]*?\)\nvalues \(([\s\S]*?)\)\non conflict/g)) {
  const [slug, en, fr, ar, sort] = fields(m[1]);
  categories.set(slug, { slug, name: { en, fr, ar }, sortOrder: Number(sort) });
}

const items = [];
for (const m of seed.matchAll(/insert into public\.menu_items \(([\s\S]*?)\)\nvalues \(([\s\S]*?)\)\non conflict/g)) {
  const cols = m[1].split(",").map((c) => c.trim());
  const vals = fields(m[2].replace(/\(select id from public\.menu_categories where slug = ('(?:[^']|'')*')\)/, "$1"));
  const row = Object.fromEntries(cols.map((c, i) => [c, vals[i]]));
  items.push(row);
}

const prices = new Map();
for (const m of seed.matchAll(/insert into public\.branch_menu_items[\s\S]*?values \('ottawa', \(select id from public\.menu_items where slug = ('(?:[^']|'')*')\), (\d+), (\w+), (\d+)\)/g))
  prices.set(unq(m[1]), { priceCents: Number(m[2]), available: m[3] === "true", sortOrder: Number(m[4]) });

const lang = (row, key) => ({ en: row[key + "_en"], fr: row[key + "_fr"], ar: row[key + "_ar"] });
const menu = {
  generated: "tools/build-menu.mjs from supabase/seed/azal-menu-provisional.sql — do not edit by hand",
  branch: "ottawa",
  currency: "CAD",
  provisionalPrices: true,
  categories: [...categories.values()].sort((a, b) => a.sortOrder - b.sortOrder),
  items: items.map((row) => {
    const p = prices.get(row.slug);
    if (!p) throw new Error("no ottawa price for " + row.slug);
    return {
      id: row.id, slug: row.slug, category: row.category_id,
      priceCents: p.priceCents, available: p.available, sortOrder: p.sortOrder,
      image: row.image_url,
      name: lang(row, "name"), description: lang(row, "description"),
      story: lang(row, "story"), badge: lang(row, "badge"), say: lang(row, "pronunciation"),
    };
  }).sort((a, b) => a.sortOrder - b.sortOrder),
};

const text = JSON.stringify(menu, null, 1) + "\n";
if (process.argv.includes("--check")) {
  const current = readFileSync(root + "menu.json", "utf8");
  if (current !== text) { console.error("menu.json is stale: run node tools/build-menu.mjs"); process.exit(1); }
  console.log("menu.json matches the seed");
} else {
  writeFileSync(root + "menu.json", text);
  console.log(`menu.json written: ${menu.items.length} dishes, ${menu.categories.length} categories`);
}
