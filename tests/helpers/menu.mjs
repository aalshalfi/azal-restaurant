// Shared menu facts for the browser suites.
//
// The menu lives in the database; menu.json is generated from the same seed the database is loaded
// from, and the storefront's cart keys are the real database ids. These suites were written when the
// storefront numbered its own dishes, so they name dishes by slug now and get the id from here.
// Nothing in the test tree may hardcode an id: that is what tests/menu-source.test.mjs guards.
import { readFileSync } from "node:fs";

export const MENU = JSON.parse(readFileSync(new URL("../../menu.json", import.meta.url), "utf8"));
export const ITEMS = MENU.items;

export function dishId(slug) {
  const dish = ITEMS.find((d) => d.slug === slug);
  if (!dish) throw new Error(`no dish "${slug}" in menu.json`);
  return dish.id;
}

export const priceCents = (slug) => ITEMS.find((d) => d.slug === slug).priceCents;

// A cart as the storefront saves it: [[databaseId, quantity], …]
export const cartOf = (pairs) => pairs.map(([slug, qty]) => [dishId(slug), qty]);
export const cartJson = (pairs) => JSON.stringify(cartOf(pairs));

// The dishes these suites reach for, by name rather than by position.
export const MANDI = "lamb-mandi";
export const CHICKEN = "chicken-mandi";
export const HANEETH = "lamb-haneeth";
export const FAHSA = "yemeni-fahsa";
export const SALTAH = "yemeni-saltah";
export const BREAD = "sahawiq-fresh-bread";
export const HUMMUS = "hummus";
export const CHAI = "adeni-chai";
export const JUICE = "fresh-mango-juice";

// Compare a cart read out of the page with the dishes a test means, order-independently. Cart keys
// are uuids now, so the old numeric sort these suites used would have produced NaN comparisons.
const key = (pair) => [String(pair[0]), pair[1]];
const norm = (pairs) => JSON.stringify(pairs.map(key).sort((a, b) => a[0].localeCompare(b[0])));
export const sameCart = (entries, pairs) => norm([...entries]) === norm(cartOf(pairs));
