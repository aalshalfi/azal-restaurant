// Sufra for N prototype (Claude): spread logic, markup and translations.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const src = fs.readFileSync(path.join(root, "script.js"), "utf8");
const menu = fs.readFileSync(path.join(root, "menu.html"), "utf8");
// sufraSpread now resolves dishes through the menu, which comes from the database. The spread is
// keyed by slug so it survives the menu being reordered, and it returns real database ids.
const MENU = JSON.parse(fs.readFileSync(path.join(root, "menu.json"), "utf8")).items;
const products = MENU.map((d) => ({ id: d.id, slug: d.slug }));
const fn = src.match(/function sufraSpread\(n\)\{[\s\S]*?\n\}/);
const sufraSpread = Function("products", `${fn[0]}; return sufraSpread;`)(products);
const productIds = new Set(products.map((p) => p.id));
const idOf = (slug) => { const p = products.find((x) => x.slug === slug); assert.ok(p, slug); return p.id; };

for (const n of [2, 4, 6, 8]) {
  test(`SFN spread for ${n} guests is complete and valid`, () => {
    const lines = sufraSpread(n);
    const qty = (id) => lines.find((l) => l.id === id)?.qty || 0;
    for (const l of lines) {
      assert.ok(productIds.has(l.id), `unknown dish id ${l.id}`);
      assert.ok(Number.isInteger(l.qty) && l.qty > 0, `bad qty for ${l.id}`);
    }
    assert.equal(qty(idOf("lamb-mandi")) + qty(idOf("chicken-mandi")), Math.ceil(n / 2), "one rice platter per two guests");
    assert.equal(qty(idOf("adeni-chai")), n, "one chai per guest");
    assert.ok(qty(idOf("yemeni-saltah")) >= 1, "at least one stew");
    assert.equal(qty(idOf("sahawiq-fresh-bread")), Math.ceil(n / 2), "bread and sahawiq per two guests");
    assert.ok(lines.length >= 5 && lines.length <= 7, "a full spread, not the whole menu");
  });
}

test("SFN clamps nonsense input", () => {
  assert.ok(sufraSpread(0).length > 0);
  assert.ok(sufraSpread(999).find((l) => l.id === idOf("adeni-chai")).qty <= 12);
});

test("SFN card is collapsed by default, accessible, above the dish list", () => {
  assert.match(menu, /<details class="sufra-n" id="sufraN">/);
  assert.ok(!/<details class="sufra-n"[^>]*\bopen\b/.test(menu), "card must start collapsed (calm Menu page)");
  assert.ok(menu.indexOf('id="sufraN"') < menu.indexOf('id="productGrid"'));
  for (const n of [2, 4, 6, 8]) assert.match(menu, new RegExp(`data-sfn-size="${n}" aria-pressed="false"`));
  assert.match(menu, /role="group" aria-labelledby="sfnGroupLabel"/);
});

test("SFN shows the illustrative note and never sends or charges", () => {
  assert.match(menu, /data-i18n="sfnNote"/);
  const block = src.slice(src.indexOf("function sufraSpread"));
  assert.ok(!/fetch\(|XMLHttpRequest|supabase/i.test(block), "prototype must not call any network");
});
