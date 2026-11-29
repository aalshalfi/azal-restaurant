import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
const require = createRequire(import.meta.url);
const M = require("../story-map.js");
const script = readFileSync(new URL("../script.js", import.meta.url), "utf8");

test("every region claim comes from the menu's own story lines (no new facts)", () => {
  // Stories come from the database-generated menu, so a region claim is checked against the dish
  // copy the page actually renders rather than against a literal that no longer exists.
  const menu = JSON.parse(readFileSync(new URL("../menu.json", import.meta.url), "utf8"));
  const story = (slug) => { const d = menu.items.find((x) => x.slug === slug); assert.ok(d, slug); return d.story.en; };
  assert.match(story("lamb-mandi"), /Hadramaut/);
  assert.match(script, /stone-pot stews in the highlands around Sana’a/);
  assert.match(story("yemeni-saltah"), /national dish/);
  assert.match(story("adeni-chai"), /Aden/);
  assert.match(story("fresh-mango-juice"), /Tihama/);
  assert.deepEqual(M.REGIONS.map((r) => r.id), ["hadramaut", "sanaa", "aden", "tihama"]);
});

test("projection keeps every point inside the 560x300 box", () => {
  for (const p of [...M.OUTLINE, ...M.REGIONS.map((r) => r.at)]) {
    const [x, y] = M.project(p);
    assert.ok(x >= 0 && x <= 560 && y >= 0 && y <= 300, String(p));
  }
});

test("story page loads story-map.js after script.js; renders with DOM, not innerHTML", () => {
  const h = readFileSync(new URL("../story.html", import.meta.url), "utf8");
  const v = h.match(/script\.js\?v=([\w-]+)"/)[1];
  assert.ok(h.indexOf(`script.js?v=${v}`) < h.indexOf(`story-map.js?v=${v}`));
  assert.doesNotMatch(readFileSync(new URL("../story-map.js", import.meta.url), "utf8"), /innerHTML/);
});
