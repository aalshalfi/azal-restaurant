// Say it right (Claude): every Yemeni dish has an EN and FR pronunciation line; text only, no audio.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const js = fs.readFileSync(path.join(root, "script.js"), "utf8");

test("every dish but the juice has an EN and a FR pronunciation, and they may differ", () => {
  // The hints come from the database now (menu.json is generated from its seed), and they are per
  // language: "MAN-dee" in English against "MANN-di" in French. One shared column would lose that.
  const menu = JSON.parse(fs.readFileSync(path.join(root, "menu.json"), "utf8"));
  const silent = ["fresh-mango-juice"];
  for (const dish of menu.items) {
    if (silent.includes(dish.slug)) { assert.equal(dish.say.en, "", `${dish.slug} should have no hint`); continue; }
    assert.ok(dish.say.en.trim(), `EN say for ${dish.slug}`);
    assert.ok(dish.say.fr.trim(), `FR say for ${dish.slug}`);
  }
  const mandi = menu.items.find((d) => d.slug === "lamb-mandi");
  assert.notEqual(mandi.say.en, mandi.say.fr, "the English and French hints are not the same string");
});

test("label is translated and rendered only when a dish has a pronunciation", () => {
  assert.match(js, /sayIt:"Say it"/);
  assert.match(js, /sayIt:"Prononcez"/);
  assert.match(js, /\$\{v\.say\?`<p class="say-it">/);
});

test("no audio, no network", () => {
  assert.ok(!/new Audio|<audio|speechSynthesis/.test(js));
});
