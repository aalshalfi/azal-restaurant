// Owner decisions of 2026-12-06 (from Muse's diagnostic report, sections 5 and 6). Content hidden from guests
// until the owner supplies replacements or the system behind it exists. Each check fails if the content returns.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const root = new URL("..", import.meta.url).pathname;
const menu = JSON.parse(readFileSync(root + "menu.json", "utf8"));
const bySlug = new Map(menu.items.map((d) => [d.slug, d]));

// Another shop's logo (Adeni tea), branded cans (soft drinks), a supplier mark (ayran), a plate that reads as
// chocolate sauce (knafeh). These dishes show the "photo coming soon" plate until real AZAL photos arrive.
const FLAGGED = ["adeni-chai", "soft-drinks", "ayran-yogurt-drink", "knafeh"];

test("the four flagged dish photos are not shown on the menu", () => {
  for (const slug of FLAGGED) {
    const dish = bySlug.get(slug);
    assert.ok(dish, `${slug} is still on the menu`);
    assert.equal(dish.image, "", `${slug} has no photo`);
  }
});

test("no shipped page or script points at a flagged photo file", () => {
  for (const f of ["menu.json", "menu-data.js", "script.js", "story-map.js", "index.html", "menu.html", "story.html", "supabase/seed/azal-menu-real.sql"]) {
    const src = readFileSync(root + f, "utf8");
    for (const slug of FLAGGED) assert.ok(!src.includes(`assets/dishes/${slug}.jpg`), `${f} references ${slug}.jpg`);
  }
});

test("the founders' +30% promise is not rendered, and its wording is kept", () => {
  const auth = readFileSync(root + "auth.js", "utf8");
  assert.match(auth, /const FOUNDER_BONUS_SHOWN = false;/);
  const uses = auth.match(/tr\("authFounderNote"\)/g) || [];
  const gated = auth.match(/showFounderNote\(st\) \? `<p class="auth-founder-note[^`]*`?\$\{esc\(tr\("authFounderNote"\)\)\}/g) || [];
  assert.ok(uses.length > 0 && gated.length === uses.length, "every authFounderNote render goes through showFounderNote");
  const script = readFileSync(root + "script.js", "utf8");
  assert.equal((script.match(/authFounderNote:/g) || []).length, 3, "EN, FR and AR wording kept for when the bonus is built");
});
