// Study 2026-11-30 (four confirmed admin defects). FAKE Supabase; the browser runs in Asia/Tokyo on purpose.
// 1. Admin order, team and audit times are Toronto times, whatever zone the manager's device uses.
// 2. The pending-invitation renew button has a label (it rendered as an empty box).
// 3. The access history names each action in words, never the raw code alone.
// 4. The customer directory shows the member number as on the card: 10001, not 10,001.
// Run: node tests/admin-polish.browser.mjs
import { createRequire } from "node:module"; import http from "node:http"; import { readFileSync, existsSync } from "node:fs"; import { join, extname } from "node:path";
import { nullConfig } from "./null-config.mjs";
const require = createRequire(process.env.NODE_PATH ? join(process.env.NODE_PATH, "x") : import.meta.url); const { chromium } = require("playwright");
const root = new URL("..", import.meta.url).pathname; const T = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".woff": "font/woff", ".woff2": "font/woff2" };
const srv = http.createServer((q, r) => { const p = join(root, decodeURIComponent(q.url.split("?")[0])); if (!existsSync(p)) { r.writeHead(404); return r.end(); } r.writeHead(200, { "Content-Type": T[extname(p)] || "application/octet-stream" }); r.end(readFileSync(p)); }).listen(0);
let fails = 0; const ok = (c, m) => { console.log((c ? "ok   " : "FAIL ") + m); if (!c) fails++; };
const browser = await chromium.launch(); const base = `http://localhost:${srv.address().port}`;
const b = nullConfig({ newPage: (o) => browser.newPage({ ...o, timezoneId: "Asia/Tokyo" }) });
// 2026-11-28 17:00 UTC = 12:00 p.m. in Toronto = 2:00 a.m. Nov 29 in Tokyo.
const PLACED = "2026-11-28T17:00:00Z";
const ORDER = { id: "12345678-1234-1234-1234-123456789012", order_code: 123456, branch_slug: "ottawa", fulfilment_status: "placed", payment_status: "paid", total_cents: 2824, placed_at: PLACED, scheduled_for: null };
const CUSTOMER = { user_id: "u1", display_name: "Amal", phone: "+16135550101", email: "amal@example.invalid", member_number: 10001, created_at: "2026-11-01T00:00:00Z", balance: 100, membership_status: "active", joined_at: "2026-11-01T00:00:00Z" };
const AUDIT = [{ id: 2, action: "team_invite_recorded", target_type: "email", target_id: "pending@example.invalid", branch_slug: null, reason: "Kitchen hire", created_at: PLACED, actor_name: "Owner" },
  { id: 1, action: "some_future_action", target_type: null, target_id: null, branch_slug: null, reason: null, created_at: PLACED, actor_name: null }];

const p = await b.newPage({ viewport: { width: 1280, height: 900 } });
const pageErrors = []; p.on("pageerror", (error) => pageErrors.push(String(error)));
await p.route("**/supabase-config.js*", (r) => r.fulfill({ contentType: "text/javascript", body: 'window.AZAL_SUPABASE=Object.freeze({url:"https://fake.supabase.co",anonKey:"anon"});' }));
await p.route("https://fake.supabase.co/**", (r) => {
  const u = decodeURIComponent(r.request().url());
  if (u.includes("/rpc/azal_is_admin")) return r.fulfill({ json: true });
  if (u.includes("/rest/v1/user_roles")) return r.fulfill({ json: [{ role: "admin" }] });
  if (u.includes("/rest/v1/staff_branch_access")) return r.fulfill({ json: [] });
  if (u.includes("/rest/v1/orders")) return r.fulfill({ json: [ORDER] });
  if (u.includes("/rpc/azal_admin_customer_directory_page")) return r.fulfill({ json: { rows: [CUSTOMER], total: 1, limit: 50, offset: 0 } });
  if (u.includes("/rpc/azal_sales_report")) return r.fulfill({ json: { role: "admin", totals: {}, rows: [] } });
  if (u.includes("/rpc/azal_admin_team_list")) return r.fulfill({ json: { branches: [{ slug: "ottawa", name: "Ottawa" }], members: [{ user_id: "m1", email: "m@example.invalid", name: "Manager", roles: ["manager"], branches: ["ottawa"], last_sign_in_at: PLACED }], invites: [{ id: "invite-1", email: "pending@example.invalid", role: "staff", branches: ["ottawa"], expires_at: "2026-12-01T12:00:00Z" }], orders_accounts: [] } });
  if (u.includes("/rpc/azal_admin_audit_recent")) return r.fulfill({ json: AUDIT });
  if (u.includes("/rest/v1/memberships")) return r.fulfill({ json: [], headers: { "content-range": "0-0/0", "access-control-expose-headers": "content-range" } });
  if (u.includes("/rest/v1/profiles")) return r.fulfill({ json: [{ id: "u1", display_name: "Owner" }] });
  if (u.includes("/rest/v1/points_ledger")) return r.fulfill({ json: [] });
  return r.fulfill({ status: 404, json: {} });
});
await p.addInitScript(() => { localStorage.setItem("azal-language", "en"); localStorage.setItem("azal-auth-v1", JSON.stringify({ access_token: "T", refresh_token: "R", expires_at: 4e12, user: { id: "u1", email: "owner@example.invalid" } })); });
ok(await p.evaluate(() => Intl.DateTimeFormat().resolvedOptions().timeZone) === "Asia/Tokyo", "the device runs in Tokyo (a zone 14 hours from Toronto)");
await p.goto(`${base}/admin.html#orders`);
await p.waitForSelector('#adminScreen-orders [data-order-card="1"]', { timeout: 5000 }).catch(() => {});
const orderText = (await p.locator("#adminScreen-orders").textContent()).replace(/\s+/g, " ");
ok(/Nov 28, 2026,? 12:00/i.test(orderText) && !/Nov 29/.test(orderText), "1. order time is Toronto's (Nov 28, 12:00 p.m.), not the device's (Nov 29, 2:00 a.m.)");

await p.goto(`${base}/admin.html#customers`); await p.reload();
await p.waitForFunction(() => /Amal/.test(document.querySelector("#adminScreen-customers")?.textContent || ""), null, { timeout: 5000 }).catch(() => {});
const cust = await p.locator("#adminScreen-customers").textContent();
ok(/10001/.test(cust) && !/10,001|10 001|10 001|10 001/.test(cust), "4. member number reads 10001, as on the member's card");

await p.goto(`${base}/admin.html#more`); await p.reload();
await p.waitForFunction(() => document.querySelector("#adminTeamInvites .admin-record") && document.querySelector("#adminTeamAudit .admin-audit-row"), null, { timeout: 5000 }).catch(() => {});
const buttons = await p.locator("#adminTeamInvites .admin-record button").allTextContents();
const inviteDiagnostic = await p.evaluate(() => ({
  lang: document.documentElement.lang,
  inviteHtml: document.querySelector("#adminTeamInvites")?.innerHTML || null,
  inviteButtons: [...document.querySelectorAll("#adminTeamInvites .admin-record button")].map(b => ({ text: b.textContent, outerHTML: b.outerHTML })),
  scripts: [...document.scripts].map(s => s.getAttribute("src")).filter(Boolean)
}));
console.log("AZAL_INVITE_DIAGNOSTIC", JSON.stringify({ buttons, pageErrors, ...inviteDiagnostic }));
ok(buttons.length >= 2 && buttons.every((t) => t.trim().length > 0) && buttons.some((t) => /Renew invitation/.test(t)), "2. every invitation button has a label, including 'Renew invitation'");
const audit = (await p.locator("#adminTeamAudit").textContent()).replace(/\s+/g, " ");
ok(/Invitation prepared/.test(audit) && /by Owner/.test(audit) && !/team_invite_recorded/.test(audit), "3. a known action reads as words with who did it, not the raw code");
ok(/Other change \(some_future_action\)/.test(audit), "3. an unknown action is still named, never dropped");
ok(!/·\s*·/.test(audit) && !/^\s*·|·\s*$/m.test(audit), "3. empty fields leave no stray separators");
ok(/Nov 28, 2026,? 12:00/i.test(audit) && !/Nov 29/.test(audit), "1. audit time is Toronto's");
const team = (await p.locator("#adminScreen-more").textContent()).replace(/\s+/g, " ");
ok(/Last sign-in: Nov 28, 2026,? 12:00/i.test(team), "1. team last sign-in is Toronto's");

await browser.close(); srv.close();
if (fails) { console.log(fails + " failing"); process.exit(1); } else console.log("all passed");
