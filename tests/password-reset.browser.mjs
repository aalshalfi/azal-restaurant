// FORGOT PASSWORD 2026-12 (owner-approved concept docs/design-concepts/2026-12-01-password-reset-mobile.png). Pins:
// the Sign in tab has "Forgot password?" beside the password label; it opens a one-field card that asks Supabase for a
// recovery email (POST /auth/v1/recover, back to this page) and answers the same way for any email; the email's link
// (#…&type=recovery) opens "Choose a new password" (two fields, must match), which saves with PUT /auth/v1/user and
// opens the Majlis with "Password saved"; no sideways scroll at 320 in EN and AR. Fake Supabase, no network.
// Run: node tests/password-reset.browser.mjs
import { createRequire } from "node:module"; import http from "node:http"; import { readFileSync, existsSync } from "node:fs"; import { join, extname } from "node:path";
import { nullConfig } from "./null-config.mjs";
const require = createRequire(process.env.NODE_PATH ? join(process.env.NODE_PATH, "x") : import.meta.url); const { chromium } = require("playwright");
const root = new URL("..", import.meta.url).pathname; const T = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".woff2": "font/woff2", ".json": "application/json" };
const srv = http.createServer((q, r) => { const p = join(root, decodeURIComponent(q.url.split("?")[0])); if (!existsSync(p)) { r.writeHead(404); return r.end(); } r.writeHead(200, { "Content-Type": T[extname(p)] || "application/octet-stream" }); r.end(readFileSync(p)); }).listen(0);
let fails = 0; const ok = (c, m) => { console.log((c ? "ok   " : "FAIL ") + m); if (!c) fails++; };
const b = nullConfig(await chromium.launch()); const base = `http://localhost:${srv.address().port}`;

async function open(path, { lang = "en", width = 390, userOk = true } = {}) {
  const p = await b.newPage({ viewport: { width, height: 900 } }); const errs = []; p.on("pageerror", (e) => errs.push(e.message));
  const calls = [];
  await p.route("**/supabase-config.js*", (r) => r.fulfill({ contentType: "text/javascript", body: "window.AZAL_SUPABASE=Object.freeze({url:'https://fake.supabase.co',anonKey:'anon'});" }));
  await p.route("https://fake.supabase.co/**", async (r) => {
    const q = r.request(), u = q.url(), m = q.method(); const body = m === "GET" ? null : q.postDataJSON();
    calls.push([m, u.replace("https://fake.supabase.co", ""), body, q.headers().authorization || ""]);
    if (u.includes("/auth/v1/recover")) return r.fulfill({ json: {} });
    if (u.includes("/auth/v1/verify")) return body && body.token_hash === "goodhash_123"
      ? r.fulfill({ json: { access_token: "VT", refresh_token: "VR", expires_in: 3600, user: { id: "u1", email: "amal@example.invalid" } } })
      : r.fulfill({ status: 403, json: { error_code: "otp_expired", msg: "Email link is invalid or has expired" } });
    if (u.includes("/auth/v1/user")) return userOk ? r.fulfill({ json: { id: "u1", email: "amal@example.invalid" } }) : r.fulfill({ status: 401, json: { msg: "invalid JWT" } });
    if (u.includes("/auth/v1/token")) return r.fulfill({ status: 400, json: { error_description: "Invalid login credentials" } });
    return r.fulfill({ json: [] });
  });
  await p.addInitScript((l) => { localStorage.setItem("azal-language", l); }, lang);
  await p.goto(base + "/" + path); await p.waitForTimeout(600);
  p.errs = errs; p.calls = calls; return p;
}

{ const p = await open("member.html");
  if (await p.locator("#authSwitch").count() && /Join/.test(await p.textContent(".auth-tab.is-on"))) await p.click("#authSwitch");
  ok(await p.locator(".auth-pw-row #authForgot").count() === 1 && /Forgot password\?/.test(await p.textContent("#authForgot")), "Sign in: “Forgot password?” beside the password label");
  await p.click("#authSwitch"); await p.waitForTimeout(100);
  ok(await p.locator("#authForgot").count() === 0, "Join: no forgot link");
  await p.click("#authSwitch"); await p.click("#authForgot"); await p.waitForTimeout(100);
  ok(/Reset your password/.test(await p.textContent(".auth-title")) && await p.locator("#authResetRequest #authEmail").count() === 1, "the reset card: one field, one button");
  await p.click("#authSubmit"); ok(/email/i.test(await p.textContent("#authMessage")), "an empty email is caught before anything is sent");
  await p.fill("#authEmail", "amal@example.invalid"); await p.click("#authSubmit"); await p.waitForTimeout(300);
  const rec = p.calls.find((c) => c[1].startsWith("/auth/v1/recover"));
  ok(rec && rec[0] === "POST" && rec[2].email === "amal@example.invalid" && decodeURIComponent(rec[1]).includes("redirect_to=" + base + "/member.html"), "asks Supabase for a recovery email that returns to this page");
  ok(/If a Majlis account uses amal@example\.invalid/.test(await p.textContent(".auth-sent")), "the answer does not say whether the email has an account");
  await p.click("#authUsePassword"); await p.waitForTimeout(100);
  ok(await p.locator("#authForm #authPassword").count() === 1, "Back to sign in returns to the Sign in tab");
  ok(p.errs.length === 0, "no script errors " + p.errs.join(" | "));
  await p.close(); }

{ const p = await open("member.html#access_token=AT&refresh_token=RT&expires_in=3600&token_type=bearer&type=recovery");
  ok(/Choose a new password/.test(await p.textContent(".auth-title")) && await p.locator("#authNewPw").count() === 1 && await p.locator("#authNewPw2").count() === 1, "the email link opens “Choose a new password” with two fields");
  ok(!/access_token/.test(await p.evaluate(() => location.hash)), "the tokens leave the address bar");
  await p.fill("#authNewPw", "longpassword1"); await p.fill("#authNewPw2", "longpassword2"); await p.click("#authSubmit");
  ok(/not the same/.test(await p.textContent("#authMessage")) && !p.calls.some((c) => c[0] === "PUT"), "two different passwords are caught, nothing saved");
  await p.fill("#authNewPw", "short"); await p.fill("#authNewPw2", "short"); await p.click("#authSubmit");
  ok(/8/.test(await p.textContent("#authMessage")) && !p.calls.some((c) => c[0] === "PUT"), "a short password is caught, nothing saved");
  await p.fill("#authNewPw", "longpassword1"); await p.fill("#authNewPw2", "longpassword1"); await p.click("#authSubmit"); await p.waitForTimeout(500);
  const put = p.calls.find((c) => c[0] === "PUT");
  ok(put && put[1] === "/auth/v1/user" && put[2].password === "longpassword1" && put[3] === "Bearer AT", "saves the new password with the link's session");
  ok(await p.locator("#authNewPw").count() === 0 && (await p.locator("#authPwSaved").count() === 1 || await p.locator(".member-card").count() === 1), "the card leaves the new-password form after saving");
  ok(p.errs.length === 0, "no script errors " + p.errs.join(" | "));
  await p.close(); }

// #70: our own branded email links to our domain with "#token_hash=…&type=recovery"; the page exchanges it at /verify.
{ const p = await open("member.html#token_hash=goodhash_123&type=recovery");
  const v = p.calls.find((c) => c[1].startsWith("/auth/v1/verify"));
  ok(v && v[0] === "POST" && v[2].type === "recovery" && v[2].token_hash === "goodhash_123", "our email link: the hash is exchanged at /auth/v1/verify");
  ok(/Choose a new password/.test(await p.textContent(".auth-title")), "our email link opens “Choose a new password”");
  ok(!/token_hash/.test(await p.evaluate(() => location.hash)), "the hash leaves the address bar");
  await p.fill("#authNewPw", "longpassword1"); await p.fill("#authNewPw2", "longpassword1"); await p.click("#authSubmit"); await p.waitForTimeout(500);
  const put = p.calls.find((c) => c[0] === "PUT");
  ok(put && put[3] === "Bearer VT", "saves the new password with the session from the hash");
  ok(p.errs.length === 0, "no script errors " + p.errs.join(" | "));
  await p.close(); }
{ const p = await open("member.html#token_hash=usedhash_456&type=recovery");
  ok(/expired or was already used/.test(await p.textContent("#authMessage")) && await p.locator("#authNewPw").count() === 0, "a used or expired link: clear message, no new-password form");
  await p.close(); }

// #71 owner's test: the member page is already open in the tab, so the emailed link only changes the hash (no reload).
{ const p = await open("member.html");
  await p.evaluate(() => { location.hash = "#token_hash=goodhash_123&type=recovery"; }); await p.waitForTimeout(600);
  ok(p.calls.some((c) => c[1].startsWith("/auth/v1/verify")), "link opened on an already-open page: the hash is still exchanged");
  ok(/Choose a new password/.test(await p.textContent(".auth-title")) && await p.locator("#authNewPw").count() === 1, "link opened on an already-open page: “Choose a new password” appears");
  ok(!/token_hash/.test(await p.evaluate(() => location.hash)), "the hash leaves the address bar");
  ok(p.errs.length === 0, "no script errors " + p.errs.join(" | "));
  await p.close(); }

for (const lang of ["en", "ar"]) {
  const p = await open("member.html#access_token=AT&refresh_token=RT&expires_in=3600&type=recovery", { lang, width: 320 });
  ok(await p.evaluate(() => document.documentElement.scrollWidth - innerWidth) <= 0, `${lang} new password @320: no sideways scroll`);
  if (lang === "ar") ok(/كلمة مرور جديدة/.test(await p.textContent(".auth-title")), "ar: the new-password card is in Arabic");
  await p.close();
  const q = await open("member.html", { lang, width: 320 });
  if (await q.locator("#authForgot").count() === 0 && await q.locator("#authSwitch").count()) await q.click("#authSwitch");
  await q.click("#authForgot"); await q.waitForTimeout(100);
  ok(await q.evaluate(() => document.documentElement.scrollWidth - innerWidth) <= 0, `${lang} reset card @320: no sideways scroll`);
  await q.close();
}

await b.close(); srv.close(); console.log(fails ? `${fails} failed` : "all passed"); process.exit(fails ? 1 : 0);
