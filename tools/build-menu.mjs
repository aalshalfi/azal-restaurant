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

// Options and extras (0023): supabase/seed/azal-menu-options.sql is their source, keyed on the dish slug.
// The storefront needs them to show the choices and an honest running price; place_order still prices
// every option from the database and refuses any choice the dish does not offer.
const optionSeed = readFileSync(root + "supabase/seed/azal-menu-options.sql", "utf8");
const groupsBySlug = new Map(), groupsById = new Map();
for (const m of optionSeed.matchAll(/insert into public\.menu_item_option_groups [^\n]*\nselect ([^\n]*)\nfrom public\.menu_items mi where mi\.slug = ('(?:[^']|'')*')/g)) {
  const [id, , en, fr, ar, required, min, max, sort] = fields(m[1]);
  const g = { id, name: { en, fr, ar }, required: required === "true", min: Number(min), max: Number(max), sortOrder: Number(sort), choices: [] };
  const slug = unq(m[2]);
  if (!groupsBySlug.has(slug)) groupsBySlug.set(slug, []);
  groupsBySlug.get(slug).push(g); groupsById.set(id, g);
}
const choicesById = new Map();
for (const m of optionSeed.matchAll(/insert into public\.menu_item_options [^\n]*\nselect ([^\n]*)\nfrom public\.menu_item_option_groups g where g\.id = ('(?:[^']|'')*')/g)) {
  const [id, , en, fr, ar, maxQty, active, sort] = fields(m[1]);
  const g = groupsById.get(unq(m[2]));
  if (!g) throw new Error("option " + id + " names an unknown group");
  if (active !== "true") continue;
  const c = { id, name: { en, fr, ar }, maxQty: Number(maxQty), deltaCents: null, sortOrder: Number(sort) };
  g.choices.push(c); choicesById.set(id, c);
}
for (const m of optionSeed.matchAll(/select 'ottawa', o\.id, (-?\d+) from public\.menu_item_options o where o\.id = ('(?:[^']|'')*')/g)) {
  const c = choicesById.get(unq(m[2]));
  if (c) c.deltaCents = Number(m[1]);
}
for (const c of choicesById.values()) if (c.deltaCents === null) throw new Error("no ottawa price for option " + c.id);
const optionsOf = (slug) => (groupsBySlug.get(slug) || []).slice().sort((a, b) => a.sortOrder - b.sortOrder)
  .map((g) => ({ ...g, choices: g.choices.slice().sort((a, b) => a.sortOrder - b.sortOrder) }));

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
      ...(optionsOf(row.slug).length ? { options: optionsOf(row.slug) } : {}),
    };
  }).sort((a, b) => a.sortOrder - b.sortOrder),
};

const text = JSON.stringify(menu, null, 1) + "\n";
// menu-data.js carries the same document inline, so the page has the menu with its first paint:
// no fetch, no flash of a loading line, and it still works with no network. menu.json stays for
// tooling and the test suites. Both are generated here; neither is edited by hand.
const inline = `/* Generated by tools/build-menu.mjs from supabase/seed/azal-menu-provisional.sql.
   Do not edit: run \`node tools/build-menu.mjs\`. The database is the menu's source of truth; this
   file is how the storefront gets it without waiting for the network. */
window.AZAL_MENU_DOC = ${text.trimEnd()};
`;
const outputs = [["menu.json", text], ["menu-data.js", inline]];
if (process.argv.includes("--check")) {
  const stale = outputs.filter(([name, want]) => readFileSync(root + name, "utf8") !== want).map(([name]) => name);
  if (stale.length) { console.error(`stale, run node tools/build-menu.mjs: ${stale.join(", ")}`); process.exit(1); }
  console.log("menu.json and menu-data.js match the seed");
} else {
  for (const [name, body] of outputs) writeFileSync(root + name, body);
  console.log(`menu.json + menu-data.js written: ${menu.items.length} dishes, ${menu.categories.length} categories`);
}
