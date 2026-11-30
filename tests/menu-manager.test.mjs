// Phase 1b menu manager (0024): pure helpers, the storefront's "Sold out today" read, and static guards.
// Run: node --test tests/menu-manager.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const root = new URL("..", import.meta.url).pathname;
const read = (f) => readFileSync(root + f, "utf8");
const M = require("../admin-menu.js");

test("a dish's state is what the guest sees now", () => {
  const now = Date.parse("2026-11-29T20:00:00Z");
  const base = { active: true, on_branch: true, available: true, sold_out_until: null };
  assert.equal(M.stateOf(base, now), "available");
  assert.equal(M.stateOf({ ...base, available: false }, now), "off");
  assert.equal(M.stateOf({ ...base, sold_out_until: "2026-11-30T05:00:00Z" }, now), "sold_out_today");
  assert.equal(M.stateOf({ ...base, sold_out_until: "2026-11-29T05:00:00Z" }, now), "available", "a pause in the past is over");
  assert.equal(M.stateOf({ ...base, active: false }, now), "retired");
  assert.equal(M.stateOf({ ...base, on_branch: false }, now), "absent");
});

test("prices are typed as dollars and stored as integer cents", () => {
  assert.equal(M.toCents("24.99"), 2499);
  assert.equal(M.toCents("24,5"), 2450);
  assert.equal(M.toCents("7"), 700);
  assert.equal(M.toCents(" 0.05 "), 5);
  for (const bad of ["", "-1", "1.999", "abc", "1e3", "12345"]) assert.equal(M.toCents(bad), null, bad);
});

test("the storefront treats a future sold_out_until as sold out, and still works on a database without 0024", async () => {
  delete require.cache[require.resolve("../menu-source.js")];
  const calls = [];
  const rows = [
    { menu_item_id: "a", price_cents: 100, available: true, sold_out_until: new Date(Date.now() + 3600e3).toISOString() },
    { menu_item_id: "b", price_cents: 200, available: true, sold_out_until: new Date(Date.now() - 60e3).toISOString() }];
  let without0024 = false;
  globalThis.AZAL_SUPABASE = { url: "https://fake.supabase.co", anonKey: "anon" };
  globalThis.AZAL_MENU_LIVE = true;
  globalThis.fetch = async (url) => { calls.push(url);
    if (without0024 && url.includes("sold_out_until")) return { ok: false, status: 400, json: async () => ({}) };
    return { ok: true, status: 200, json: async () => rows.map((r) => without0024 ? { ...r, sold_out_until: undefined } : r) }; };
  const S = require("../menu-source.js");
  S.prime({ categories: [], items: [{ id: "a", slug: "a", priceCents: 100, available: true, sortOrder: 1 }, { id: "b", slug: "b", priceCents: 200, available: true, sortOrder: 2 }] });
  await S.refresh();
  // 0027 reads the branch's pause alongside; these checks are about the menu read.
  const menuCalls = () => calls.filter((u) => u.includes("/branch_menu_items"));
  assert.match(menuCalls()[0], /select=menu_item_id,price_cents,available,sold_out_until/);
  assert.equal(S.byId("a").available, false, "paused until later today: sold out");
  assert.equal(S.byId("b").available, true, "the pause is over: available again");
  without0024 = true; calls.length = 0;
  await S.refresh();
  assert.equal(menuCalls().length, 2, "a 400 for the new column is retried without it");
  assert.equal(S.byId("a").available, true, "without 0024 the plain switch still drives the page");
  delete globalThis.AZAL_SUPABASE; delete globalThis.AZAL_MENU_LIVE; delete globalThis.fetch;
});

test("0024: every write is role-checked on the server and audited; nothing is deleted", () => {
  const sql = read("supabase/migrations/0024_menu_manager.sql");
  for (const fn of ["azal_admin_menu", "azal_admin_menu_set_availability", "azal_admin_menu_update_item", "azal_admin_menu_set_active"]) {
    const body = sql.slice(sql.indexOf("function public." + fn + "("));
    assert.match(body.slice(0, 1200), /security definer\s+set search_path = ''/, fn);
    assert.match(body.slice(0, 1600), /raise exception 'not_allowed' using errcode = '42501'/, fn + " checks the role first");
    assert.match(sql, new RegExp("revoke all on function public\\." + fn + "\\([^)]*\\) from public, anon;"), fn + " is closed to anon");
  }
  assert.equal((sql.match(/insert into public\.admin_audit_log/g) || []).length, 3, "three writers, three audit inserts");
  assert.doesNotMatch(sql, /\bdelete from\b|\bdrop table\b|\btruncate\b/i);
  assert.match(sql, /before insert on public\.order_items/, "the pause is enforced inside place_order's transaction");
});

test("the admin page loads the menu screen before the shell that places it", () => {
  const html = read("admin.html");
  assert.ok(html.indexOf("admin-menu.js?v=") > 0 && html.indexOf("admin-menu.js?v=") < html.indexOf("admin-shell.js?v="));
  assert.doesNotMatch(read("admin-menu.js"), /innerHTML|insertAdjacentHTML|document\.write/);
});
