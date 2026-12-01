// Say it right (Claude): every Yemeni dish has an EN and FR pronunciation line; text only, no audio.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const js = fs.readFileSync(path.join(root, "script.js"), "utf8");

test("the dishes with a hint carry it in EN and FR, and they may differ", () => {
  // The hints come from the database now (menu.json is generated from its seed), and they are per
  // language: "MAN-dee" in English against "MANN-di" in French. One shared column would lose that.
  const menu = JSON.parse(fs.readFileSync(path.join(root, "menu.json"), "utf8"));
  // The real menu (45 dishes) carries the hints the site already published, on the seven dishes they were
  // written for. The rest stay empty until the restaurant writes them: none is invented here.
  const hinted = menu.items.filter((d) => d.say.en.trim()).map((d) => d.slug).sort();
  assert.deepEqual(hinted, ["adeni-chai", "chicken-mandi", "fahsa", "haneeth-lamb", "hummus", "lamb-mandi", "salta"]);
  for (const dish of menu.items) assert.equal(Boolean(dish.say.fr.trim()), Boolean(dish.say.en.trim()), `FR say for ${dish.slug}`);
  const mandi = menu.items.find((d) => d.slug === "lamb-mandi");
  assert.notEqual(mandi.say.en, mandi.say.fr, "the English and French hints are not the same string");
});

test("the Say it label stays translated (the compact menu rows of the approved concept do not show the hint)", () => {
  assert.match(js, /sayIt:"Say it"/);
  assert.match(js, /sayIt:"Prononcez"/);
});

test("no audio, no network", () => {
  assert.ok(!/new Audio|<audio|speechSynthesis/.test(js));
});
