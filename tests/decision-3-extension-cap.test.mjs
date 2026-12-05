// Decision 3 (Request #42): the kitchen may extend an order's promised time only after acceptance and before Ready,
// "in +5/+10/+15 steps, cumulative cap +30 minutes per order, server-validated"; "beyond the cap the path is management
// escalation, not another extension".
// PR #185 named tests/sql/pause-ready-by-behaviour.sql as pinning the opposite (the 0027 setter's 1-240 minutes).
// Checked: that file asserts only 0 minutes refused and one 20-minute promise accepted; it never asserts that a later
// or larger move is allowed, so nothing there contradicts D3 and it is left untouched. The opposite lives in the code
// (0027), and what is missing is a test of the cap. This is that test, as an honest spec.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const dir = path.join(root, "supabase/migrations");
const defs = fs.readdirSync(dir).filter((f) => f.endsWith(".sql")).sort()
  .filter((f) => /create or replace function public\.azal_kitchen_set_ready_by\b/i.test(fs.readFileSync(path.join(dir, f), "utf8")));
const latest = fs.readFileSync(path.join(dir, defs.at(-1)), "utf8");
const body = latest.slice(latest.search(/create or replace function public\.azal_kitchen_set_ready_by\b/i)).split(/\$\w*\$;/)[0];

test("D3 foundation: the setter still refuses 0 minutes and is staff-only (unchanged by D3)", () => {
  assert.match(body, /p_minutes < 1/);
  assert.match(latest, /revoke all on function public\.azal_kitchen_set_ready_by/i);
});

test("D3 spec: the ready-by setter cannot move an already promised time by up to 240 minutes (cap +30 per order)", { todo: "NOT BUILT: Request #42. The latest azal_kitchen_set_ready_by (0027) accepts any 1-240 minutes, as often as the kitchen likes: the open bypass of the +30 cap." }, () => {
  assert.ok(!/p_minutes\s*>\s*240/.test(body), "no 240-minute bound on a re-promise");
});
