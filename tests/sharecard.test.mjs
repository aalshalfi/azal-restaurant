import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
const require = createRequire(import.meta.url);
const C = require("../sharecard.js");
const names = { 1: "Lamb Mandi", 6: "Sahawiq & Fresh Bread" };

test("card lines come from the cart only; quantities summed; more than 9 dishes folds into '+N'", () => {
  const r = C.cardLines(new Map([[1, 2], [6, 1], [99, 3]]), (id) => (names[id] ? { name: names[id] } : null), "en");
  assert.deepEqual(r.shown, [{ qty: 2, name: "Lamb Mandi" }, { qty: 1, name: "Sahawiq & Fresh Bread" }]);
  assert.equal(r.count, 3);
  const many = C.cardLines(new Map(Array.from({ length: 12 }, (_, i) => [i + 1, 1])), (id) => ({ name: "D" + id }), "en");
  assert.equal(many.shown.length, 9); assert.equal(many.more, 3);
});

test("nothing is sent anywhere: no fetch/XHR/beacon in the module; no innerHTML", () => {
  const src = readFileSync(new URL("../sharecard.js", import.meta.url), "utf8");
  assert.doesNotMatch(src, /fetch\(|XMLHttpRequest|sendBeacon|innerHTML/);
});

test("long dish names wrap to a second line instead of being squeezed (EN/FR/AR)", () => {
  const m = (t) => t.length * 10; // 10px per character
  assert.deepEqual(C.wrapName("Mandi", 100, m), ["Mandi"]);
  assert.deepEqual(C.wrapName("Agneau mandi lentement fumé du Hadramaout", 200, m), ["Agneau mandi", "lentement fumé du Hadramaout"]);
  assert.deepEqual(C.wrapName("مندي لحم ضأن مدخّن على الطريقة الحضرمية", 200, m), ["مندي لحم ضأن مدخّن", "على الطريقة الحضرمية"]);
  assert.deepEqual(C.wrapName("Supercalifragilistic", 100, m), ["Supercalifragilistic"], "one long word stays whole");
});
test("every language says the tray is a draft, not ordered (ChatGPT #44: FR lacked it)", () => {
  const src = readFileSync(new URL("../sharecard.js", import.meta.url), "utf8");
  assert.ok(src.includes("not ordered yet") && src.includes("pas encore commandé") && src.includes("لم تُطلب بعد"));
});

test("v2 tray link: slugs, EXACT round trip; nothing clamped, sliced or merged in silence", () => {
  // A share link carries dish slugs. A database uuid would make the URL unusable, and the old small
  // integers stopped naming anything when the menu moved into the database.
  const slugs = Array.from({ length: 40 }, (_, i) => `dish-${i + 1}`);
  const slugOf = (id) => (slugs.includes(String(id)) ? String(id) : "");
  const idOf = (slug) => (slugs.includes(slug) ? slug : "");
  const rt = (entries) => C.parseTray("#tray=" + C.encodeTray(entries, slugOf), idOf);
  assert.equal(C.encodeTray([["dish-1", 2], ["dish-6", 1], ["dish-8", 2]], slugOf), "v2.dish-1x2.dish-6x1.dish-8x2");
  // 13 lines, qty 21 and 50: exact
  const thirteen = Array.from({ length: 13 }, (_, i) => [`dish-${i + 1}`, i === 0 ? 21 : i === 1 ? 50 : 1]);
  assert.deepEqual(rt(thirteen), { ok: true, lines: thirteen.map(([id, qty]) => ({ id, qty })), retired: 0 }, "13 lines, qty 21/50 survive exactly");
  const thirty = Array.from({ length: 30 }, (_, i) => [`dish-${i + 1}`, 50]);
  assert.equal(rt(thirty).lines.length, 30, "30 lines at qty 50 is the ceiling and still exact");
  // beyond the limits: NO link (never a truncated one)
  assert.equal(C.encodeTray([["dish-1", 51]], slugOf), "", "qty 51: no link");
  assert.equal(C.encodeTray(Array.from({ length: 31 }, (_, i) => [`dish-${i + 1}`, 1]), slugOf), "", "31 lines: no link");
  assert.equal(C.encodeTray([["dish-1", 2], ["dish-1", 3]], slugOf), "", "the same dish twice: no link");
  assert.equal(C.encodeTray([], slugOf), "");
  assert.equal(C.encodeTray([["a7a10000-0000-4000-8000-000000000001", 2]], (id) => id), "", "a raw uuid is refused: links carry slugs");
  // links outside the format are refused, never repaired
  for (const bad of ["#tray=", "#tray=v2.dish-1x0", "#tray=v2.dish-1x51", "#tray=v2.dish-1x15.dish-1x15", "#tray=v2.dish-1x2.<script>", "#tray=v2.DISH-1x2", "#tray=v2.dish-1x2.", "#tray=v3.dish-1x1", "#tray=v2." + Array.from({ length: 31 }, (_, i) => `dish-${i + 1}x1`).join(".")])
    assert.deepEqual(C.parseTray(bad, idOf), { ok: false }, bad.slice(0, 40));
  assert.equal(C.parseTray("#menu", idOf), null, "other fragments are not trays");
  assert.deepEqual(C.parseTray("#tray=v2.dish-1x2.gone-dishx1", idOf), { ok: true, lines: [{ id: "dish-1", qty: 2 }], retired: 1 }, "retired dish disclosed, not dropped silently");
  // A link made before the menu moved into the database names nothing now: every line is reported as
  // retired, so the guest is told rather than shown a wrong tray or a bare "not valid".
  assert.deepEqual(C.parseTray("#tray=v1.1x2.6x1", idOf), { ok: true, lines: [], retired: 2 }, "a pre-database link degrades to retired lines");
});
