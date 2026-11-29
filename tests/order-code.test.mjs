import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

const sql = fs.readFileSync(new URL("../supabase/migrations/0019_order_code.sql", import.meta.url), "utf8");
const shipped = ["checkout.js", "staff.js", "member-history.js", "pulse.js", "admin.js", "admin-team.js"];

test("T-24: no shipped script derives the guest order code from the UUID", () => {
  for (const f of shipped) {
    const src = fs.readFileSync(new URL("../" + f, import.meta.url), "utf8");
    assert.doesNotMatch(src, /slice\(\s*0\s*,\s*6\s*\)/, f + " must read order_code, not a UUID prefix");
  }
});

test("T-24: 0019 makes order_code unique, six digits, server-assigned and immutable", () => {
  assert.match(sql, /add column if not exists order_code integer/);
  assert.match(sql, /check \(order_code between 100000 and 999999\)/);
  assert.match(sql, /unique \(order_code\)/);
  assert.match(sql, /alter column order_code set not null/);
  assert.match(sql, /before insert on public\.orders[\s\S]*azal_assign_order_code/);
  assert.match(sql, /order_code_immutable/);
  assert.match(sql, /order_code_space_exhausted/);
  assert.match(sql, /where order_code is null order by placed_at, id/);
  assert.match(sql, /\$azal_assign\$[\s\S]*new\.order_code := public\.azal_draw_order_code\(\)/, "caller-supplied value is overwritten");
});

test("T-24: 0019 place_order returns order_code on both paths and differs from 0010 only by those lines", () => {
  const grab = (s) => s.slice(s.indexOf("create or replace function public.place_order("), s.indexOf("$azal_place_order$;", s.indexOf("create or replace function public.place_order(")));
  const old = fs.readFileSync(new URL("../supabase/migrations/0010_order_contact_phone.sql", import.meta.url), "utf8");
  const a = grab(old).split("\n"), b = grab(sql).split("\n");
  const added = b.filter((l) => !a.includes(l)), removed = a.filter((l) => !b.includes(l));
  assert.equal(removed.length, 2);
  assert.equal(added.length, 4);
  for (const r of removed) assert.ok(added.some((l) => l === r.replace(/\);$/, ",")), "edited line keeps its original content");
  assert.equal(added.filter((l) => l.includes("'order_code'")).length, 2);
});

test("T-24: manager branch list returns order_code", () => {
  assert.match(sql, /select o\.id,o\.order_code,o\.branch_slug/);
});

test("T-24: the sigil is gone; the numeric code alone is the order identity", () => {
  assert.equal(fs.existsSync(new URL("../sigil.js", import.meta.url)), false);
  for (const f of [...shipped, "styles.css", "staff.html", "index.html", "menu.html", "member.html", "story.html", "404.html"]) {
    assert.doesNotMatch(fs.readFileSync(new URL("../" + f, import.meta.url), "utf8"), /sigil/i, f);
  }
});
