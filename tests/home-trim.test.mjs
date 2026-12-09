// Home trim (Claude): one menu button, compact signature rows, visit card hidden until owner facts exist.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const home = fs.readFileSync(path.join(root, "index.html"), "utf8");
const css = fs.readFileSync(path.join(root, "styles.css"), "utf8");
const js = fs.readFileSync(path.join(root, "script.js"), "utf8");

// Site look 2026-12 (owner-approved concept): the hero has exactly two actions, Order pickup and Book a table.
test("Home hero: one Order pickup button to the menu and one Book a table button", () => {
  const hero = home.slice(home.indexOf('<section class="hero hero-v2"'), home.indexOf("</section>", home.indexOf('<section class="hero hero-v2"')));
  assert.equal((hero.match(/<a class="button /g) || []).length, 2);
  assert.match(hero, /<a class="button button-gold" href="menu\.html" data-i18n="heroOrder">/);
  assert.match(hero, /<a class="button button-ghost" href="reserve\.html" data-i18n="heroReserve">/);
  assert.match(home, /class="picks-more" href="menu\.html" data-i18n="picksMore"/);
});

test("visit card stays hidden while facts are 'coming soon'; hours line shown", () => {
  assert.match(home, /<div class="visit-card visit-map-wrap" hidden data-show-when="owner-facts">/);
  assert.match(home, /<p class="visit-hours"><span data-i18n="hoursLabel">Hours<\/span> <strong data-i18n="hoursWeek">/);
  assert.ok(!/data-i18n="hoursLabel">Hours<\/span><strong data-i18n="toAnnounce"/.test(home), "hours row must not say 'Address coming soon'");
});

test("Start here picks scroll sideways on a phone instead of stacking", () => {
  assert.match(css, /\.picks-grid\{grid-template-columns:none;grid-auto-flow:column;/);
});

test("live region is cleared on language switch", () => {
  const fn = js.slice(js.indexOf("function applyLanguage(){"), js.indexOf("function applyLanguage(){") + 1500);
  assert.match(fn, /getElementById\("cartStatus"\);if\(liveRegion\)liveRegion\.textContent=""/);
});
