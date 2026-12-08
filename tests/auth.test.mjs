// ACCT auth wiring (Claude): plain-fetch Supabase client, tested against a fake server. No network.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const require = createRequire(import.meta.url);
const { createAuth, KEY } = require(path.join(root, "auth.js"));

const mem = () => { const m = new Map(); return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k), m }; };
const json = (status, body) => ({ ok: status < 400, status, json: async () => body });
const CFG = { url: "https://example.invalid/", anonKey: "anon-test" };
function server(routes) {
  const calls = [];
  const fetch = async (url, init) => { calls.push({ url, init }); for (const [re, fn] of routes) if (re.test(url)) return fn(url, init); return json(404, { message: "not found" }); };
  return { fetch, calls };
}
const tok = (extra = {}) => ({ access_token: "A1", refresh_token: "R1", expires_in: 3600, user: { id: "u-1", email: "a@example.invalid" }, ...extra });

test("inert without config: no requests, state inert", async () => {
  const s = server([]);
  const a = createAuth({ config: { url: null, anonKey: null }, fetch: s.fetch, storage: mem() });
  assert.equal(a.enabled, false);
  assert.deepEqual(await a.state(), { status: "inert" });
  await assert.rejects(a.signIn("x", "y"), { code: "disabled" });
  assert.equal(s.calls.length, 0);
});

test("sign in stores the session; requests carry apikey and bearer", async () => {
  const st = mem();
  const s = server([
    [/token\?grant_type=password/, () => json(200, tok())],
    [/profiles/, () => json(200, [{ id: "u-1", display_name: "Amal" }])],
    [/memberships/, () => json(200, [{ status: "active" }])],
    [/points_ledger/, () => json(200, [{ delta_points: 250 }, { delta_points: 129 }, { delta_points: -100 }])]
  ]);
  const a = createAuth({ config: CFG, fetch: s.fetch, storage: st, now: () => 1e12 });
  await a.signIn("a@example.invalid", "secret123");
  assert.ok(JSON.parse(st.getItem(KEY)).access_token === "A1");
  const state = await a.state();
  assert.deepEqual(state, { status: "signed_in", email: "a@example.invalid", name: "Amal", phone: null, hasPhoneField: false, memberSince: null, memberNumber: null, membership: "active", points: 279, hasOffers: false, offersEmail: false, offersSms: false });
  assert.match(s.calls.find((c) => /profiles/.test(c.url)).url, /select=id,display_name,phone,member_number,created_at,offers_email,offers_sms&/, "0032: the offers consent and the number are asked for first");
  const q = s.calls.find((c) => /points_ledger/.test(c.url));
  assert.equal(q.init.headers.apikey, "anon-test");
  assert.equal(q.init.headers.Authorization, "Bearer A1");
  assert.match(q.url, /^https:\/\/example\.invalid\/rest\/v1\/points_ledger\?select=delta_points&user_id=eq\.u-1$/);
});

test("signed in but the profile trigger has not run yet -> no_profile", async () => {
  const st = mem(); st.setItem(KEY, JSON.stringify({ access_token: "A1", refresh_token: "R1", expires_at: 2e12, user: { id: "u-1", email: "a@example.invalid" } }));
  const s = server([[/profiles/, () => json(200, [])], [/memberships/, () => json(200, [])], [/points_ledger/, () => json(200, [])]]);
  const a = createAuth({ config: CFG, fetch: s.fetch, storage: st, now: () => 1e12 });
  assert.equal((await a.state()).status, "no_profile");
});

test("expired access token is refreshed once; failed refresh signs out", async () => {
  const st = mem(); st.setItem(KEY, JSON.stringify({ access_token: "OLD", refresh_token: "R1", expires_at: 5, user: { id: "u-1" } }));
  const s = server([[/grant_type=refresh_token/, () => json(200, tok({ access_token: "NEW" }))]]);
  const a = createAuth({ config: CFG, fetch: s.fetch, storage: st, now: () => 1e12 });
  assert.equal((await a.session()).access_token, "NEW");
  const st2 = mem(); st2.setItem(KEY, JSON.stringify({ access_token: "OLD", refresh_token: "BAD", expires_at: 5 }));
  const b = createAuth({ config: CFG, fetch: server([[/grant_type=refresh_token/, () => json(400, { error: "invalid_grant" })]]).fetch, storage: st2, now: () => 1e12 });
  assert.equal(await b.session(), null);
  assert.equal(st2.getItem(KEY), null);
});

test("stays signed in: a network failure, a 5xx or a 429 on refresh keeps the session; concurrent callers share one refresh", async () => {
  for (const fail of [async () => { throw new Error("offline"); }, async () => json(503, { message: "upstream" }), async () => json(429, { message: "rate limit" })]) {
    const st = mem(); const saved = JSON.stringify({ access_token: "OLD", refresh_token: "R1", expires_at: 5, user: { id: "u-1" } }); st.setItem(KEY, saved);
    const a = createAuth({ config: CFG, fetch: server([[/grant_type=refresh_token/, fail]]).fetch, storage: st, now: () => 1e12 });
    await assert.rejects(a.session(), { code: "network" });
    assert.equal(st.getItem(KEY), saved, "the stored session survives a transient failure");
    assert.deepEqual(await a.state(), { status: "signed_out" }, "state() does not throw while offline");
    assert.equal(st.getItem(KEY), saved);
  }
  const st = mem(); st.setItem(KEY, JSON.stringify({ access_token: "OLD", refresh_token: "R1", expires_at: 5, user: { id: "u-1" } }));
  const s = server([[/grant_type=refresh_token/, () => json(200, tok({ access_token: "NEW" }))]]);
  const a = createAuth({ config: CFG, fetch: s.fetch, storage: st, now: () => 1e12 });
  const [x, y, z] = await Promise.all([a.session(), a.session(), a.session()]);
  assert.equal(x.access_token, "NEW"); assert.equal(y.access_token, "NEW"); assert.equal(z.access_token, "NEW");
  assert.equal(s.calls.filter((c) => /refresh_token/.test(c.url)).length, 1, "one refresh for three callers");
});

test("sign up with email confirmation on: no session, confirm=true", async () => {
  const st = mem();
  const a = createAuth({ config: CFG, fetch: server([[/signup/, () => json(200, { id: "u-2", email: "b@example.invalid" })]]).fetch, storage: st });
  assert.deepEqual(await a.signUp("b@example.invalid", "secret123"), { session: null, confirm: true });
  assert.equal(st.getItem(KEY), null);
});

test("sign out clears storage even if the server call fails", async () => {
  const st = mem(); st.setItem(KEY, JSON.stringify({ access_token: "A1", expires_at: 2e12 }));
  const a = createAuth({ config: CFG, fetch: async () => { throw new Error("offline"); }, storage: st });
  await a.signOut();
  assert.equal(st.getItem(KEY), null);
});

test("server errors map to stable codes", async () => {
  const cases = [[400, { error_description: "Invalid login credentials" }, "invalid_credentials"], [400, { msg: "Email not confirmed" }, "email_not_confirmed"],
    [422, { msg: "User already registered" }, "already_registered"], [422, { msg: "Signups not allowed for this instance" }, "signups_closed"],
    [422, { msg: "Password should be at least 8 characters" }, "weak_password"], [429, { msg: "slow down" }, "rate_limited"]];
  for (const [status, body, code] of cases) {
    const a = createAuth({ config: CFG, fetch: async () => json(status, body), storage: mem() });
    await assert.rejects(a.signIn("x@example.invalid", "y"), { code });
  }
  const n = createAuth({ config: CFG, fetch: async () => { throw new TypeError("Failed to fetch"); }, storage: mem() });
  await assert.rejects(n.signIn("x@example.invalid", "y"), { code: "network" });
});

test("shipped config is null or publishable-only; no secret-looking keys; member page has no form in HTML", () => {
  const cfg = fs.readFileSync(path.join(root, "supabase-config.js"), "utf8");
  const inert = /url: null,\s*anonKey: null/.test(cfg);
  const live = /url: "https:\/\/[a-z0-9]{20}\.supabase\.co",\s*anonKey: "sb_publishable_[A-Za-z0-9_-]+"/.test(cfg);
  assert.ok(inert || live, "config must be both-null or a supabase.co URL + sb_publishable_ key");
  for (const f of ["supabase-config.js", "auth.js", "script.js"]) assert.ok(!/service_role|sb_secret_|eyJ[A-Za-z0-9_-]{20,}/.test(fs.readFileSync(path.join(root, f), "utf8")), f);
  const member = fs.readFileSync(path.join(root, "member.html"), "utf8");
  assert.ok(!/<form|<input/.test(member));
});

test("email code: request then verify stores a session; bad code maps to code_invalid", async () => {
  const st = mem();
  const s = server([
    [/\/auth\/v1\/otp$/, (u, init) => { const b = JSON.parse(init.body); return b.create_user === false && b.email ? json(200, {}) : json(400, {}); }],
    [/\/auth\/v1\/verify$/, (u, init) => JSON.parse(init.body).token === "123456" ? json(200, tok()) : json(403, { msg: "Token has expired or is invalid" })]
  ]);
  const a = createAuth({ config: CFG, fetch: s.fetch, storage: st, now: () => 1e12 });
  assert.equal(await a.requestCode("a@example.invalid"), true);
  await assert.rejects(a.verifyCode("a@example.invalid", "000000"), { code: "code_invalid" });
  assert.equal(st.getItem(KEY), null);
  await a.verifyCode("a@example.invalid", "123456");
  assert.equal(JSON.parse(st.getItem(KEY)).access_token, "A1");
  assert.equal(JSON.parse(s.calls.find((c) => /verify/.test(c.url)).init.body).type, "email");
});

test("code request rate limit maps to rate_limited", async () => {
  const a = createAuth({ config: CFG, fetch: async () => json(429, { msg: "For security purposes, you can only request this after 52 seconds." }), storage: mem() });
  await assert.rejects(a.requestCode("a@example.invalid"), { code: "rate_limited" });
});

test("guest points claim: calls the RPC with the session, returns points; 0 when missing", async () => {
  const st = mem(); st.setItem(KEY, JSON.stringify({ access_token: "A1", refresh_token: "R1", expires_at: 2e12, user: { id: "u-1" } }));
  const s = server([[/rpc\/claim_guest_points/, () => json(200, { points_added: 249 })]]);
  const a = createAuth({ config: CFG, fetch: s.fetch, storage: st, now: () => 1e12 });
  assert.deepEqual(await a.claimGuestPoints(), { added: 249, failed: false });
  assert.equal(s.calls[0].init.method, "POST");
  assert.equal(s.calls[0].init.headers.Authorization, "Bearer A1");
  const b = createAuth({ config: CFG, fetch: server([]).fetch, storage: st, now: () => 1e12 });
  assert.deepEqual(await b.claimGuestPoints(), { added: 0, failed: true }, "a failed call is reported, not shown as zero");
  const z = createAuth({ config: CFG, fetch: server([[/rpc\/claim_guest_points/, () => json(200, { points_added: 0 })]]).fetch, storage: st, now: () => 1e12 });
  assert.deepEqual(await z.claimGuestPoints(), { added: 0, failed: false }, "a real zero is not a failure");
  const n = createAuth({ config: CFG, fetch: server([]).fetch, storage: mem(), now: () => 1e12 });
  assert.deepEqual(await n.claimGuestPoints(), { added: 0, failed: false });
});

test("requestCode refuses a malformed email before sending anything", async () => {
  const s = server([[/otp/, () => json(200, {})]]);
  const a = createAuth({ config: CFG, fetch: s.fetch, storage: mem(), now: () => 1e12 });
  for (const bad of ["", "nobody", "a@b", "a b@c.de"]) await assert.rejects(a.requestCode(bad), { code: "invalid_email" });
  assert.equal(s.calls.length, 0);
});

test("emailed link: requestCode passes redirect_to; adoptLink stores the session from the URL fragment", async () => {
  const s = server([[/\/otp/, () => json(200, {})], [/\/auth\/v1\/user/, (u, i) => json(i.headers.Authorization === "Bearer LA" ? 200 : 401, { id: "u-9", email: "link@example.invalid" })]]);
  const st = mem();
  const a = createAuth({ config: CFG, fetch: s.fetch, storage: st, now: () => 1e12 });
  await a.requestCode("link@example.invalid", "https://aalshalfi.github.io/azal-restaurant/member.html");
  assert.match(s.calls[0].url, /\/auth\/v1\/otp\?redirect_to=https%3A%2F%2Faalshalfi\.github\.io%2Fazal-restaurant%2Fmember\.html$/);
  const r = await a.adoptLink("#access_token=LA&refresh_token=LR&expires_in=3600&token_type=bearer&type=magiclink");
  assert.equal(r.session.user.email, "link@example.invalid");
  assert.equal((await a.session()).access_token, "LA");
  assert.deepEqual(await a.adoptLink("#error=access_denied&error_code=otp_expired"), { error: "link_invalid" });
  assert.equal(await a.adoptLink("#menu"), null);
});

test("#70 our own email link: #token_hash is exchanged at /auth/v1/verify; recovery opens the new-password step", async () => {
  const seen = [];
  const s = server([[/\/auth\/v1\/verify/, (u, i) => { const b = JSON.parse(i.body); seen.push(b);
    return b.token_hash === "goodhash_123" ? json(200, { access_token: "VA", refresh_token: "VR", expires_in: 3600, user: { id: "u-7", email: "v@example.invalid" } })
      : json(403, { error_code: "otp_expired", msg: "Email link is invalid or has expired" }); }]]);
  const a = createAuth({ config: CFG, fetch: s.fetch, storage: mem(), now: () => 1e12 });
  const r = await a.adoptLink("#token_hash=goodhash_123&type=recovery");
  assert.deepEqual(seen[0], { type: "recovery", token_hash: "goodhash_123" });
  assert.equal(r.recovery, true);
  assert.equal((await a.session()).access_token, "VA");
  assert.equal((await a.adoptLink("#token_hash=goodhash_123&type=signup")).recovery, false);
  // expired / used link: refused, no session change
  assert.deepEqual(await a.adoptLink("#token_hash=usedhash_456&type=recovery"), { error: "link_invalid" });
  // malformed hash or unknown type never reaches the server
  const before = s.calls.length;
  assert.deepEqual(await a.adoptLink("#token_hash=bad%20hash&type=recovery"), { error: "link_invalid" });
  assert.deepEqual(await a.adoptLink("#token_hash=goodhash_123&type=admin"), { error: "link_invalid" });
  assert.equal(s.calls.length, before);
});

test("F-OWN-2: mobile rule matches reservations and 0008 azal_phone(); sign-up needs name, email, mobile, password", () => {
  const { normalizePhone: n, signUpProblem: p } = require("../auth.js");
  assert.deepEqual(["(343) 999-0001", "1 343 999 0001", "+44 20 7946 0958", "343-999", "+0 123 456 7890", "", null].map(n), ["+13439990001", "+13439990001", "+442079460958", null, null, null, null]);
  const ok = { name: "Huda", email: "h@example.invalid", phone: "3439990002", password: "longenough" };
  assert.equal(p(ok), null);
  assert.equal(p({ ...ok, name: "  " }), "name");
  assert.equal(p({ ...ok, name: "a".repeat(81) }), "name");
  assert.equal(p({ ...ok, email: "nope" }), "email");
  assert.equal(p({ ...ok, phone: "12345" }), "phone");
  assert.equal(p({ ...ok, password: "short" }), "password");
});

test("F-OWN-2/8: 0008 writes the phone only through validated paths", () => {
  const sql = fs.readFileSync(path.join(root, "supabase/migrations/0008_profile_contact.sql"), "utf8");
  assert.match(sql, /check \(phone is null or phone ~ '\^\\\+\[1-9\]\[0-9\]\{9,14\}\$'\)/);
  assert.match(sql, /revoke update \(phone\) on table public\.profiles from anon, authenticated;/);
  assert.match(sql, /revoke all on function public\.update_my_profile\(text, text\) from public, anon;\s*grant execute on function public\.update_my_profile\(text, text\) to authenticated;/);
  assert.match(sql, /public\.azal_clean_name\(new\.raw_user_meta_data->>'display_name'\)/);
  assert.match(sql, /insert into public\.memberships \(user_id\)/, "the 0003 membership step is kept in the trigger");
});

test("ChatGPT #60 review: phone edge cases are refused, never silently cleaned", () => {
  const { normalizePhone: n } = require("../auth.js");
  const cases = { "343abc9990001": null, "++1 343 999 0001": null, "+1+3439990001": null, "٣٤٣٩٩٩٠٠٠١": null, "343 999 0001 ext 2": null,
    "+123456789012345": "+123456789012345", "+1234567890123456": null, " (343) 999-0001 ": "+13439990001", "343.999.0001": "+13439990001", "": null };
  for (const [raw, want] of Object.entries(cases)) assert.equal(n(raw), want, JSON.stringify(raw));
});

test("lead 14:47: the email link never creates an account; unknown and known emails get the same answer", async () => {
  const bodies = [];
  const mk = (status, payload) => createAuth({ config: CFG, storage: mem(), fetch: async (url, init) => { bodies.push(JSON.parse(init.body)); return { ok: status < 400, status, json: async () => payload }; } });
  assert.equal(await mk(200, {}).requestCode("known@example.invalid"), true);
  assert.equal(await mk(422, { msg: "Signups not allowed for otp" }).requestCode("unknown@example.invalid"), true, "unknown email: same neutral success, nothing created");
  assert.ok(bodies.every((b) => b.create_user === false), "every link request says create_user:false");
  await assert.rejects(mk(429, { msg: "For security purposes, you can only request this after 60 seconds" }).requestCode("x@example.invalid"), { code: "rate_limited" }, "rate limits still surface");
  await assert.rejects(createAuth({ config: CFG, storage: mem(), fetch: async () => { throw new TypeError("x"); } }).requestCode("x@example.invalid"), { code: "network" });
});

test("0032: offers consent is read with the profile, and a server without 0032 steps down to the 0013 row", async () => {
  const mk = (withOffers) => server([
    [/token\?grant_type=password/, () => json(200, tok())],
    [/profiles\?select=[^&]*offers_email/, () => withOffers ? json(200, [{ id: "u-1", display_name: "Amal", phone: "+13439990151", offers_email: true, offers_sms: false }]) : json(400, { message: "column profiles.offers_email does not exist" })],
    [/profiles/, () => json(200, [{ id: "u-1", display_name: "Amal", phone: null, member_number: 10064 }])],
    [/memberships/, () => json(200, [{ status: "active" }])],
    [/points_ledger/, () => json(200, [])]
  ]);
  let s = mk(true), a = createAuth({ config: CFG, fetch: s.fetch, storage: mem(), now: () => 1e12 });
  await a.signIn("a@example.invalid", "secret123");
  let st = await a.state();
  assert.equal(st.hasOffers, true); assert.equal(st.offersEmail, true); assert.equal(st.offersSms, false);
  s = mk(false); a = createAuth({ config: CFG, fetch: s.fetch, storage: mem(), now: () => 1e12 });
  await a.signIn("a@example.invalid", "secret123");
  st = await a.state();
  assert.equal(st.status, "signed_in"); assert.equal(st.hasOffers, false); assert.equal(st.memberNumber, 10064, "the page still works before 0032");
});

test("0032: setOffers sends only the changed channel, with its source, to the RPC", async () => {
  const s = server([
    [/token\?grant_type=password/, () => json(200, tok())],
    [/rpc\/azal_set_offers/, () => json(200, { offers_email: true, offers_sms: false })]
  ]);
  const a = createAuth({ config: CFG, fetch: s.fetch, storage: mem(), now: () => 1e12 });
  await a.signIn("a@example.invalid", "secret123");
  const r = await a.setOffers(true, null, "profile");
  assert.deepEqual(r, { offers_email: true, offers_sms: false });
  const c = s.calls.find((x) => /azal_set_offers/.test(x.url));
  assert.deepEqual(JSON.parse(c.init.body), { p_email: true, p_sms: null, p_source: "profile" });
  assert.equal(c.init.headers.Authorization, "Bearer A1");
});
