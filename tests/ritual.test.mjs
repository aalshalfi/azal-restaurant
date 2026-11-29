// Serving-ritual preview (Claude): rules from docs/serving-ritual.md, draft-labelled, inert.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const js = fs.readFileSync(path.join(root, "script.js"), "utf8");
// ritualKeys resolves ids through the menu, which comes from the database, and reasons in slugs so
// the ritual describes kinds of dish rather than depending on menu numbering.
const MENU = JSON.parse(fs.readFileSync(path.join(root, "menu.json"), "utf8")).items;
const products = MENU.map((d) => ({ id: d.id, slug: d.slug }));
const id = (slug) => { const p = products.find((x) => x.slug === slug); assert.ok(p, slug); return p.id; };
const keys = (() => {
  const fn = Function("products", `${js.match(/function ritualKeys\(ids\)\{[\s\S]*?\n\}/)[0]}; return ritualKeys;`)(products);
  // Tests name dishes, not numbers: pass slugs and let this map them to database ids.
  return (slugs) => fn(slugs.map(id));
})();

test("doc example: Sufra for 4 -> stew, platter, chai (bread skipped)", () => {
  assert.deepEqual(keys(["lamb-mandi", "chicken-mandi", "yemeni-saltah", "sahawiq-fresh-bread", "hummus", "adeni-chai"]), ["ritualStew", "ritualPlatter", "ritualChai"]);
});
test("platter + bread + chai -> platter, bread, chai", () => {
  assert.deepEqual(keys(["lamb-mandi", "sahawiq-fresh-bread", "adeni-chai"]), ["ritualPlatter", "ritualBread", "ritualChai"]);
});
test("no drink -> closing line; juice without chai -> juice line", () => {
  assert.deepEqual(keys(["lamb-haneeth"]), ["ritualPlatter", "ritualClose"]);
  assert.deepEqual(keys(["yemeni-fahsa", "fresh-mango-juice"]), ["ritualStew", "ritualJuice"]);
});
test("a single small item gets no guide (rule 5)", () => {
  assert.deepEqual(keys(["hummus"]), []);
  assert.deepEqual(keys(["adeni-chai"]), []);
  assert.deepEqual(keys(["hummus", "fresh-mango-juice"]), []);
});
test("never more than 3 lines", () => {
  for (const slugs of [["lamb-mandi", "chicken-mandi", "lamb-haneeth", "yemeni-fahsa", "yemeni-saltah", "sahawiq-fresh-bread", "hummus", "adeni-chai", "fresh-mango-juice"], ["lamb-mandi", "sahawiq-fresh-bread", "fresh-mango-juice"], ["yemeni-saltah", "sahawiq-fresh-bread", "adeni-chai"]]) assert.ok(keys(slugs).length <= 3);
});
test("shown as a draft, cleared with the preview message, no network/storage", () => {
  assert.match(js, /ritualDraft:"Draft serving guide, to be confirmed by our kitchen\."/);
  assert.equal((js.match(/checkoutMessage\.textContent="";if\(typeof clearRitual==="function"\)clearRitual\(\);/g) || []).length, 2);
  const block = js.slice(js.indexOf('/* "Eat it the Yemeni way"'));
  assert.ok(!/fetch\(|localStorage|sessionStorage|supabase/i.test(block));
});
