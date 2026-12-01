// C-DES v3 final (Claude, ruled 00:52): calm Menu, one type scale, placed links.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (f) => fs.readFileSync(path.join(root, f), "utf8");
const menu = read("menu.html"), home = read("index.html"), css = read("styles.css"), js = read("script.js");

test("1: full menu (owner-approved concept 2026-12-01): search, then the section bar, then the dishes; the mood guide is retired", () => {
  // The mood guide filtered by the sample menu's ad-hoc categories (Rice / Traditional / Sides), which the real
  // menu does not have; the approved concept replaces it with the menu's own seven sections.
  assert.ok(!menu.includes('id="sufra-guide"'), "retired mood guide is back on the menu page");
  assert.ok(menu.indexOf('id="menuSearch"') < menu.indexOf('id="categoryTabs"'));
  assert.ok(menu.indexOf('id="categoryTabs"') < menu.indexOf('id="productGrid"'));
  assert.match(menu, /<nav class="category-tabs menu-rail" id="categoryTabs" aria-label="Menu sections" data-i18n-aria-label="menuSectionsLabel"><\/nav>/);
  assert.match(js, /querySelectorAll\("\[data-i18n-title\]"\)/);
});

test("2: menu body type tiers are 12/14/16 with one display step for dish names", () => {
  assert.match(css, /\.menu-section \.product-info h3\{font-size:21px\}/);
  assert.match(css, /\.menu-section \.menu-intro\{font-size:16px\}/);
});

test("3: real prices are stated as such: CAD before tax under the title, no 'example prices' badge", () => {
  // The menu is the restaurant's actual menu now (MENU-DATA.md), so the example-price badge would be false.
  // The test-payment notice stays: checkout.js swaps menuIntro for menuIntroTest while payments are in test mode.
  assert.match(menu, /<p class="menu-intro" data-i18n="menuIntro">Pickup in Ottawa\. Prices in CAD, before tax\.<\/p>/);
  assert.ok(!menu.includes('data-i18n="demoLabel"'));
  assert.match(js, /menuIntroTest:"Pickup in Ottawa\. Prices in CAD, before tax\. Test mode: pay with a test card/);
  assert.match(css, /\.menu-top\{display:block\}/);
});

test("4: 'Read our story' lives inside The idea", () => {
  assert.match(home, /<div class="welcome-copy"><p data-i18n="storyText">[^<]*<\/p><div class="story-teaser-link"><a class="text-link dark-link" href="story\.html"/);
});

test("5: Visit is one column while the card is hidden", () => {
  assert.match(css, /\.visit:has\(\.visit-card\[hidden\]\)\{grid-template-columns:1fr\}/);
});
