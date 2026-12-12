import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
const require = createRequire(import.meta.url);
const T = require("../staff.js");
const CFG = { url: "https://x.supabase.co", anonKey: "anon" };

test("next action per status: accept -> ready -> hand over; closed orders have none", () => {
  assert.deepEqual(T.NEXT, { placed: "accept", accepted: "ready", preparing: "ready", ready: "hand_over" });
  assert.equal(T.code({ order_code: "123456" }), "123456");
  assert.equal(T.code({ id: "9f3c2a10-0000", order_code: 482913 }), "482913");
  assert.equal(T.code({ id: "9f3c2a10-0000" }), "", "no persisted code: show nothing, never a UUID prefix");
});

test("list asks only for PAID, open orders of the branch, by pickup slot, with items", async () => {
  const calls = [];
  const s = T.createStaff({ config: CFG, getToken: async () => "STAFF", fetch: async (u, o) => { calls.push([u, o]); return { ok: true, json: async () => [] }; } });
  await s.list();
  const u = decodeURIComponent(calls[0][0]);
  assert.match(u, /\/rest\/v1\/orders\?/);
  assert.match(u, /payment_status=eq\.paid/);
  assert.match(u, /fulfilment_status=not\.in\.\(handed_over,cancelled\)/);
  assert.match(u, /branch_slug=eq\.ottawa/);
  assert.match(u, /select=id,order_code,user_id,/, "user_id marks a guest order (null) for the reject call-note; the guest's name is never selected");
  // 0023: the kitchen also gets each dish's options (size, extras, what to leave off).
  assert.match(u, /order_items\(quantity,item_name_en_snapshot,item_name_fr_snapshot(,[a-z_]+)*,order_item_options\(quantity,option_name_en_snapshot,option_name_fr_snapshot\)\)/);
  assert.match(u, /limit=500/);
  assert.match(u, /offset=0/);
  assert.match(u, /order=pickup_slot.asc.nullslast,placed_at.asc,id.asc/);
  assert.equal(calls[0][1].headers.Authorization, "Bearer STAFF");
});

test("T-28 active Queue paginates beyond 1,000 rows without losing tickets", async () => {
  const calls = [];
  const s = T.createStaff({ config: CFG, getToken: async () => "STAFF", fetch: async url => {
    calls.push(new URL(url));
    const u = new URL(url), offset = Number(u.searchParams.get("offset")), limit = Number(u.searchParams.get("limit"));
    const count = offset === 1000 ? 200 : limit;
    return { ok: true, json: async () => Array.from({ length: count }, (_, i) => ({ id: "active-" + (offset + i) })) };
  }});
  const rows = await s.list();
  assert.equal(rows.length, 1200);
  assert.equal(calls.length, 3);
  assert.deepEqual(calls.map(u => u.searchParams.get("offset")), ["0", "500", "1000"]);
});

test("T-28 active Queue fails explicitly beyond 10,000 rows instead of silently truncating", async () => {
  const calls = [];
  const s = T.createStaff({ config: CFG, getToken: async () => "STAFF", fetch: async url => {
    const u = new URL(url), offset = Number(u.searchParams.get("offset")), limit = Number(u.searchParams.get("limit"));
    calls.push(u);
    return { ok: true, json: async () => Array.from({ length: offset === 10000 ? 1 : limit }, (_, i) => ({ id: "active-" + (offset + i) })) };
  }});
  await assert.rejects(s.list(), { code: "queue_limit_reached" });
  assert.equal(calls.length, 21);
  assert.equal(calls.at(-1).searchParams.get("limit"), "1");
});

test("act goes only through staff_update_order with a known action", async () => {
  const calls = [];
  const s = T.createStaff({ config: CFG, getToken: async () => "STAFF", fetch: async (u, o) => { calls.push([u, JSON.parse(o.body)]); return { ok: true, json: async () => ({}) }; } });
  await s.act("o1", "hand_over");
  assert.deepEqual(calls[0], ["https://x.supabase.co/rest/v1/rpc/staff_update_order", { p_order: "o1", p_action: "hand_over" }]);
  await assert.rejects(s.act("o1", "mark_paid"), { code: "bad_transition" });
  assert.equal(calls.length, 1);
});

test("reject requires a nonblank reason and sends the trimmed reason to the guarded RPC", async () => {
  const calls = [];
  const s = T.createStaff({ config: CFG, getToken: async () => "STAFF", fetch: async (u, o) => { calls.push(JSON.parse(o.body)); return { ok: true, json: async () => ({}) }; } });
  for (const reason of [undefined, "", " \t\n "]) await assert.rejects(s.act("o1", "reject", reason), { code: "reason_required" });
  await assert.rejects(s.act("o1", "reject", "x".repeat(501)), { code: "reason_too_long" });
  assert.equal(calls.length, 0);
  await s.act("o1", "reject", "  Sold out  ");
  assert.deepEqual(calls, [{ p_order: "o1", p_action: "reject", p_reason: "Sold out" }]);
});

test("signed out and server errors surface as codes", async () => {
  const s = T.createStaff({ config: CFG, getToken: async () => null, fetch: async () => ({ ok: true, json: async () => [] }) });
  await assert.rejects(s.list(), { code: "signed_out" });
  const e = T.createStaff({ config: CFG, getToken: async () => "T", fetch: async () => ({ ok: false, status: 400, json: async () => ({ message: "bad_transition" }) }) });
  await assert.rejects(e.act("o", "ready"), { code: "bad_transition" });
});

test("staff page is not indexed, not in the nav, inert with shipped config", () => {
  const h = readFileSync(new URL("../staff.html", import.meta.url), "utf8");
  assert.match(h, /<meta name="robots" content="noindex, nofollow">/);
  assert.match(h, /auth\.js\?v=([\w-]+)" defer><\/script><script src="staff\.js\?v=\1" defer><\/script>/);
  // T-28 / Copilot-3 scope: the kitchen surface carries no customer shopping chrome and no checkout script
  for (const bad of [/id="cartOpen"/, /id="cartDrawer"/, /id="checkoutModal"/, /id="cartStatus"/, /id="primary-navigation"/, /class="nav"/, /menu-toggle/, /href="(index|menu|story|reserve|member)\.html/, /checkout\.js/]) assert.doesNotMatch(h, bad);
  assert.match(h, /id="staffHeaderProfile"/);
  for (const p of ["index", "menu", "member", "reserve", "story", "404"]) assert.doesNotMatch(readFileSync(new URL(`../${p}.html`, import.meta.url), "utf8"), /href="staff\.html"/);
  assert.equal(T.createStaff({ config: { url: null, anonKey: null }, fetch: async () => {} }).enabled, false);
});


test("T-14 kitchen branch list comes from server assignments and cannot be switched outside scope", async () => {
  const calls=[];
  const s=T.createStaff({config:CFG,getToken:async()=>"STAFF",fetch:async(u,o)=>{
    calls.push([u,o]);
    if(u.includes("azal_staff_my_branches"))return {ok:true,json:async()=>["second","ottawa"]};
    if(u.includes("azal_staff_can_access"))return {ok:true,json:async()=>true};
    return {ok:true,json:async()=>[]};
  }});
  assert.deepEqual(await s.branches(),["second","ottawa"]);
  assert.equal(s.setBranch("second"),"second");
  assert.equal(s.currentBranch(),"second");
  await s.isStaff();
  await s.list();
  assert.ok(calls.some(([u])=>u.includes("branch_slug=eq.second")));
  assert.throws(()=>s.setBranch("other"),{code:"bad_branch"});
});


test("T-26 today summary is fetched through the staff-only RPC for the selected branch", async () => {
  const calls = [];
  const s = T.createStaff({ config: CFG, getToken: async () => "STAFF", fetch: async (url, options) => {
    calls.push([url, JSON.parse(options.body)]);
    return { ok: true, json: async () => ({ branch_slug: "ottawa", net_collected_cents: 1234 }) };
  }});
  const result = await s.todaySummary();
  assert.equal(result.net_collected_cents, 1234);
  assert.equal(calls[0][0], "https://x.supabase.co/rest/v1/rpc/azal_staff_today_summary");
  assert.deepEqual(calls[0][1], { p_branch_slug: "ottawa" });
});


test("T-28 History paginates every completed branch order with stable ordering", async () => {
  const calls = [];
  const s = T.createStaff({ config: CFG, getToken: async () => "STAFF", fetch: async (url) => {
    calls.push(url);
    const u = new URL(url);
    const offset = Number(u.searchParams.get("offset"));
    const limit = Number(u.searchParams.get("limit"));
    return { ok: true, json: async () => Array.from({ length: offset === 0 ? limit : 150 }, (_, i) => ({
      id: "closed-" + (offset + i), order_code: String(100000 + offset + i),
      fulfilment_status: "handed_over"
    })) };
  }});
  const rows = await s.history();
  assert.equal(rows.length, 650, "the second page is appended; no 100-row silent truncation");
  assert.equal(calls.length, 2);
  const first = new URL(calls[0]), second = new URL(calls[1]);
  assert.equal(first.pathname, "/rest/v1/orders");
  assert.equal(first.searchParams.get("branch_slug"), "eq.ottawa");
  assert.equal(first.searchParams.get("payment_status"), "in.(paid,refunded)");
  assert.equal(first.searchParams.get("fulfilment_status"), "in.(handed_over,cancelled)");
  assert.ok(first.searchParams.get("placed_at").startsWith("gte."));
  assert.ok(first.searchParams.getAll("placed_at").some(v => v.startsWith("lt.")));
  assert.equal(first.searchParams.get("limit"), "500");
  assert.equal(first.searchParams.get("offset"), "0");
  assert.equal(second.searchParams.get("offset"), "500");
  assert.equal(first.searchParams.get("order"), "placed_at.desc,id.desc", "stable tie-breaker prevents page-boundary duplicates or omissions");
  assert.doesNotMatch(first.searchParams.get("select"), /guest_name|contact_phone|total_cents/);
  assert.match(first.searchParams.get("select"), /(^|,)order_code(,|$)/);
  const startAt = Date.parse(first.searchParams.getAll("placed_at").find(v=>v.startsWith("gte.")).slice(4));
  const endAt = Date.parse(first.searchParams.getAll("placed_at").find(v=>v.startsWith("lt.")).slice(3));
  assert.ok([23,24,25].includes((endAt-startAt)/3600000), "Toronto day range handles daylight-saving boundaries");
});

test("T-28 History fails visibly instead of silently truncating beyond its 10,000-row safety cap", async () => {
  const calls = [];
  const s = T.createStaff({ config: CFG, getToken: async () => "STAFF", fetch: async (url) => {
    calls.push(new URL(url));
    const u = new URL(url), offset = Number(u.searchParams.get("offset")), limit = Number(u.searchParams.get("limit"));
    return { ok: true, json: async () => Array.from({ length: offset === 10000 ? 1 : limit }, (_, i) => ({ id: "o-" + (offset + i) })) };
  }});
  await assert.rejects(s.history(), { code: "history_limit_reached" });
  assert.equal(calls.length, 21, "20 bounded pages plus one-row overflow probe");
  assert.equal(calls.at(-1).searchParams.get("offset"), "10000");
  assert.equal(calls.at(-1).searchParams.get("limit"), "1");
});
test("T-24: ticket identity is the persisted numeric code alone, and no clash state exists", () => {
  const src = readFileSync(new URL("../staff.js", import.meta.url), "utf8");
  assert.doesNotMatch(src, /sigil|Sigil|guest_name/i);
  // 0019 makes order_code UNIQUE, so the kitchen can never hold two tickets with one code. The client
  // must carry no clash state, and no test may assert one by forcing a fixture the database forbids.
  assert.doesNotMatch(src, /clash|collisions/i);
  assert.equal(T.code({ id: "a", order_code: "123456" }), "123456");
  assert.equal(T.code({ id: "b", order_code: 482913 }), "482913");
  assert.equal(T.code({ id: "9f3c2a10-0000" }), "");
  for (const f of ["404", "index", "member", "menu", "story", "staff"]) assert.ok(!readFileSync(new URL(`../${f}.html`, import.meta.url), "utf8").includes("sigil.js"), f);
});

test("T-06 x header sign-out: signing out drops an open rejection draft (no reason text survives to the next account)", () => {
  const src = readFileSync(new URL("../staff.js", import.meta.url), "utf8");
  const body = src.slice(src.indexOf("async function signOut()"), src.indexOf("async function signOut()") + 400);
  assert.match(body, /rejectId = null; rejectReason = ""/);
});

test("0036: a refused early Ready/Hand over surfaces as before_slot with its own message in EN, FR and AR", async () => {
  const e = T.createStaff({ config: CFG, getToken: async () => "T", fetch: async () => ({ ok: false, status: 400, json: async () => ({ message: "before_slot" }) }) });
  await assert.rejects(e.act("o", "ready"), { code: "before_slot" });
  const mig = readFileSync(new URL("../supabase/migrations/0036_scheduled_slot_guard.sql", import.meta.url), "utf8");
  assert.match(mig, /raise exception 'before_slot'/, "the screen's message key must match the code the server raises");
  const src = readFileSync(new URL("../staff.js", import.meta.url), "utf8");
  assert.equal((src.match(/e_before_slot:"/g) || []).length, 3, "one message per language, never the generic 'That did not work'");
});

// Kitchen design plan 2026-12-12, item 3 (the 2,984-minute order that stayed green).
test("timer colour: green before the promised time, amber once it passes, red from 15 minutes after", () => {
  const due = Date.parse("2026-12-12T18:00:00Z"), m = 60000;
  assert.equal(T.timerTone(due, due - 5 * m), "ok");
  assert.equal(T.timerTone(due, due), "warn");
  assert.equal(T.timerTone(due, due + 14 * m), "warn");
  assert.equal(T.timerTone(due, due + 15 * m), "late");
  assert.equal(T.timerTone(due, due + 2984 * m), "late");
  assert.equal(T.timerTone(NaN, due), "ok");
});
test("long waits read in hours or days, never thousands of minutes", () => {
  assert.deepEqual(T.durParts(12), ["age", { min: 12 }]);
  assert.deepEqual(T.durParts(59), ["age", { min: 59 }]);
  assert.deepEqual(T.durParts(75), ["hm", { h: 1, m: 15 }]);
  assert.deepEqual(T.durParts(2984), ["dh", { d: 2, h: 1 }]);
  assert.deepEqual(T.durParts(-3), ["age", { min: 0 }]);
});
test("kitchen sign-in and sign-out: the link opens the sign-in form; sign-out is this device only", () => {
  const src = readFileSync(new URL("../staff.js", import.meta.url), "utf8");
  assert.match(src, /href="member\.html#signin"/);
  assert.match(src, /auth\.signOut\(\{ scope: "local" \}\)/);
  const a = readFileSync(new URL("../auth.js", import.meta.url), "utf8");
  assert.match(a, /"\/auth\/v1\/logout" \+ \(local \? "\?scope=local" : ""\)/);
  assert.doesNotMatch(src, /reporting gate/);
});
