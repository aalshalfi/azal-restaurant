// Management "Bookings" (0038), owner-approved concept 2026-12-01. FAKE Supabase that keeps state like the RPCs.
// Admin and manager; EN + FR + AR; 390 and 1280. Gated on the booking switches. Run: node tests/admin-bookings.browser.mjs
import { createRequire } from "node:module"; import http from "node:http"; import { readFileSync, existsSync } from "node:fs"; import { join, extname } from "node:path";
import { nullConfig } from "./null-config.mjs";
const require = createRequire(process.env.NODE_PATH ? join(process.env.NODE_PATH, "x") : import.meta.url); const { chromium } = require("playwright");
const root = new URL("..", import.meta.url).pathname; const T = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".woff": "font/woff", ".woff2": "font/woff2" };
const srv = http.createServer((q, r) => { const p = join(root, decodeURIComponent(q.url.split("?")[0])); if (!existsSync(p)) { r.writeHead(404); return r.end(); } r.writeHead(200, { "Content-Type": T[extname(p)] || "application/octet-stream" }); r.end(readFileSync(p)); }).listen(0);
let fails = 0; const ok = (c, m) => { console.log((c ? "ok   " : "FAIL ") + m); if (!c) fails++; };
const b = nullConfig(await chromium.launch()); const base = `http://localhost:${srv.address().port}`;
const NOW = Date.parse("2026-12-05T23:20:00Z"); // 6:20 p.m. Toronto, Friday Dec 5
const at = (h, m, d = 5) => new Date(Date.UTC(2026, 11, d, h + 5, m)).toISOString(); // Toronto wall time (UTC-5)
function fresh() { return {
  closures: [],
  rows: [
    { id: "r1", code: "Z3KA7QPF", name: "Ali", phone: "+16135550190", party: 2, starts_at: at(16, 30), status: "cancelled", created_at: at(9, 0, 3) },
    { id: "r2", code: "T6RH4MWC", name: "Hana", phone: "+13435550123", party: 3, starts_at: at(18, 0), status: "confirmed", created_at: at(9, 0, 3) },
    { id: "r3", code: "Q4MZ8KTA", name: "Omar", phone: "+16135550102", party: 2, starts_at: at(17, 30), status: "seated", created_at: at(9, 0, 2) },
    { id: "r4", code: "K7PQ2XMA", name: "Sara Ahmed", phone: "+13435550101", party: 4, starts_at: at(18, 30), status: "confirmed", created_at: at(9, 0, 2) },
    { id: "r5", code: "B8NV3PJD", name: "Yusuf", phone: "+16135550144", party: 8, starts_at: at(19, 0), status: "confirmed", created_at: at(9, 0, 2) } ],
  upcoming: [{ id: "u1", code: "H2XW9RNE", name: "Lina", phone: "+13435550177", party: 6, starts_at: at(19, 0, 7), status: "confirmed", created_at: at(9, 0, 4) }] }; }
async function open({ role = "admin", lang = "en", w = 1280, live = true, failCancel = false } = {}) {
  const p = await b.newPage({ viewport: { width: w, height: 900 } }); const calls = []; const db = fresh(); const errs = []; p.on("pageerror", (e) => errs.push(e.message));
  await p.clock.setFixedTime(new Date(NOW));
  await p.route("**/supabase-config.js*", (r) => r.fulfill({ contentType: "text/javascript", body: 'window.AZAL_SUPABASE=Object.freeze({url:"https://fake.supabase.co",anonKey:"anon"});' }));
  await p.route("**/reservation-config.js*", async (r) => { const v = live ? "true" : "false"; const body = (await (await r.fetch()).text()).replace(/bookingEnabled: (true|false)/, "bookingEnabled: " + v).replace(/goLiveAuthorized: (true|false)/, "goLiveAuthorized: " + v); r.fulfill({ contentType: "text/javascript", body }); });
  await p.route("https://fake.supabase.co/**", (r) => {
    const req = r.request(), u = decodeURIComponent(req.url()); let body = null; try { body = req.postDataJSON(); } catch {}
    if (/azal_host|reservation_status/.test(u)) calls.push({ u, body });
    if (u.includes("/rpc/azal_is_admin")) return r.fulfill({ json: role === "admin" });
    if (u.includes("/rest/v1/user_roles")) return r.fulfill({ json: [{ role }] });
    if (u.includes("/rest/v1/staff_branch_access")) return r.fulfill({ json: role === "manager" ? [{ branch_slug: "ottawa" }] : [] });
    if (u.includes("/rest/v1/branches")) return r.fulfill({ json: [{ slug: "ottawa", name_en: "Ottawa" }] });
    if (u.endsWith("/rpc/azal_host_bookings")) {
      const today = body.p_view === "today", list = today ? db.rows : body.p_view === "upcoming" ? db.upcoming : [];
      const act = db.rows.filter((x) => x.status !== "cancelled" && x.status !== "no_show");
      return r.fulfill({ json: { branch: body.p_branch, timezone: "America/Toronto", today: "2026-12-05", view: body.p_view, can_close: role === "admin" || role === "manager",
        bookings: [...list].sort((a, c) => a.starts_at.localeCompare(c.starts_at)), closures: db.closures,
        settings: { seats: 50, dwell_minutes: 60, step_minutes: 30, max_party: 10, min_lead_minutes: 60, window_days: 30, booking_enabled: true },
        summary: today ? { tables: act.length, guests: act.reduce((s, x) => s + x.party, 0), seated: db.rows.filter((x) => x.status === "seated" || x.status === "completed").length,
          no_show: db.rows.filter((x) => x.status === "no_show").length, cancelled: db.rows.filter((x) => x.status === "cancelled").length, busiest_at: at(19, 0), busiest_seats: 12 } : null } }); }
    if (u.endsWith("/rpc/staff_set_reservation_status")) { if (failCancel && body.p_status === "cancelled") return r.fulfill({ status: 400, json: { message: "bad_transition" } }); const x = [...db.rows, ...db.upcoming].find((y) => y.id === body.p_reservation); x.status = body.p_status; return r.fulfill({ json: { reservation_id: x.id, status: x.status } }); }
    if (u.endsWith("/rpc/azal_host_close_day")) { db.closures.push({ day: body.p_day, reason: body.p_reason }); return r.fulfill({ json: { day: body.p_day, closed: true, bookings_on_day: body.p_day === "2026-12-07" ? 1 : 0 } }); }
    if (u.endsWith("/rpc/azal_host_reopen_day")) { db.closures = db.closures.filter((c) => c.day !== body.p_day); return r.fulfill({ json: { day: body.p_day, closed: false } }); }
    if (u.endsWith("/rpc/azal_admin_menu")) return r.fulfill({ json: { branch_slug: "ottawa", can_edit_names: role === "admin", categories: [], items: [] } });
    if (u.includes("/rest/v1/orders")) return r.fulfill({ json: [] });
    if (u.includes("/rpc/azal_manager_branch_orders")) return r.fulfill({ json: [] });
    if (u.includes("/rpc/azal_admin_customer_directory_page")) return r.fulfill({ json: { rows: [], total: 0, limit: 50, offset: 0 } });
    if (u.includes("/rpc/azal_admin_team_list")) return r.fulfill({ json: { branches: [], members: [], invites: [], orders_accounts: [] } });
    if (u.includes("/rpc/azal_admin_audit_recent")) return r.fulfill({ json: [] });
    if (u.includes("/rest/v1/memberships")) return r.fulfill({ json: [], headers: { "content-range": "0-0/0", "access-control-expose-headers": "content-range" } });
    if (u.includes("/rest/v1/profiles")) return r.fulfill({ json: [] });
    return r.fulfill({ status: 404, json: {} });
  });
  await p.addInitScript((l) => { localStorage.setItem("azal-language", l); localStorage.setItem("azal-auth-v1", JSON.stringify({ access_token: "T", refresh_token: "R", expires_at: 4e12, user: { id: "u1", email: "owner@example.invalid" } })); }, lang);
  await p.goto(`${base}/admin.html#bookings`);
  if (live) await p.waitForSelector(".ab-row", { timeout: 6000 }).catch(() => {}); else await p.waitForTimeout(800);
  return { p, calls, db, errs };
}
const row = (p, id) => p.locator(`.ab-row[data-id="${id}"]`);

{ const { p, errs } = await open({ live: false });
  const dest = await p.locator("#adminRoot .admin-shell-link").allTextContents();
  ok(!dest.includes("Bookings") && JSON.stringify(dest) === JSON.stringify(["Today","Orders","Menu","Customers","Reports","More"]), "booking not live: no Bookings destination, the shell is exactly as before");
  ok(errs.length === 0, "no script errors when booking is off"); await p.close(); }

{ const { p, calls, db, errs } = await open();
  const dest = await p.locator("#adminRoot .admin-shell-link").allTextContents();
  ok(JSON.stringify(dest) === JSON.stringify(["Today","Orders","Bookings","Menu","Customers","Reports","More"]), "booking live: Bookings sits after Orders");
  ok(await p.locator('.admin-shell-link[aria-current="page"]').textContent() === "Bookings", "#bookings opens it");
  ok(/TONIGHT · SAT, DEC 5|TONIGHT · FRI, DEC 5/.test(await p.textContent(".ab-tonight")) && /4 tables · 17 guests/.test(await p.textContent(".ab-tonight")) && /Busiest at 7:00\sp\.m\.: 12 of 50 seats/.test(await p.textContent(".ab-tonight")), "tonight first: tables, guests and the busiest time with seats");
  ok(await p.locator(".ab-row .ab-time").allTextContents().then((t) => t.map((x) => x.replace(/\s/g, " ")).join("|")) === "4:30 p.m.|5:30 p.m.|6:00 p.m.|6:30 p.m.|7:00 p.m.", "one line per booking, in time order");
  ok(await row(p, "r4").locator(".ab-action").allTextContents().then((t) => t.join("|")) === "Seat|Cancel", "a confirmed table on time: Seat, plus the quiet host Cancel");
  ok(/20 min late/.test(await row(p, "r2").textContent()) && await row(p, "r2").locator(".ab-action").allTextContents().then((t) => t.join("|")) === "Seat|No-show", "20 minutes late: No-show appears (Seat stays for a guest who walks in late)");
  ok(await row(p, "r3").locator(".ab-action").allTextContents().then((t) => t.join("|")) === "Done", "a seated table: Done");
  ok(await row(p, "r1").locator(".ab-action").count() === 0 && /Cancelled/.test(await row(p, "r1").textContent()), "a cancelled booking has no action");
  await row(p, "r4").locator('.ab-action[data-next="seated"]').click(); await p.waitForFunction(() => /Done/.test(document.querySelector('.ab-row[data-id="r4"] .ab-act').textContent));
  ok(calls.some((c) => /staff_set_reservation_status/.test(c.u) && c.body.p_reservation === "r4" && c.body.p_status === "seated") && db.rows.find((x) => x.id === "r4").status === "seated", "Seat sends seated; the line then offers Done");
  await p.click('.ab-tab[data-view="upcoming"]'); await p.waitForSelector('.ab-row[data-id="u1"]');
  ok(/Lina/.test(await p.textContent(".ab-table")) && await p.locator(".ab-table th").first().textContent() === "Day", "Upcoming lists later days, with the day");
  await p.click("#abSettings"); ok(/Seats\s*50/.test(await p.textContent(".ab-settings")) && /Online booking\s*On/.test(await p.textContent(".ab-settings")), "Booking settings: read-only facts from the database");
  await p.click("#abCloseDay"); await p.fill("#abCloseDate", "2026-12-07"); await p.fill("#abCloseReason", "Private event"); await p.click(".ab-close button[type=submit]");
  await p.waitForFunction(() => /call them/.test(document.querySelector(".ab-status").textContent));
  ok(calls.some((c) => /azal_host_close_day/.test(c.u) && c.body.p_day === "2026-12-07" && c.body.p_reason === "Private event") && /Private event/.test(await p.textContent(".ab-closed")), "Close a day: sent, listed, and the host is told to call the booking already there");
  await p.click('.ab-closed-row .ab-pill'); await p.waitForFunction(() => /No day is closed/.test(document.querySelector(".ab-closed").textContent));
  ok(true, "Open again removes the closed day");
  ok(errs.length === 0, "no script errors" + (errs.length ? ": " + errs.join(" | ") : "")); await p.close(); }

{ const { p, calls } = await open({ role: "manager" });
  const dest = await p.locator("#adminRoot .admin-shell-link").allTextContents();
  ok(JSON.stringify(dest) === JSON.stringify(["Orders","Bookings","Menu","Reports"]) && calls.find((c) => /azal_host_bookings/.test(c.u)).body.p_branch === "ottawa", "manager: Bookings for the own branch");
  ok(await p.locator("#abCloseDay").count() === 1, "manager may close a day"); await p.close(); }

for (const lang of ["en", "fr", "ar"]) for (const w of [320, 390]) {
  const { p, errs } = await open({ lang, w });
  const bar = await p.locator(".admin-shell-nav .admin-shell-link:visible").allTextContents();
  const overflow = await p.evaluate(() => document.documentElement.scrollWidth > innerWidth);
  ok(bar.length === 6 && !overflow && await p.locator(".ab-row:visible").count() === 5 && await p.locator(".ab-kpi:visible").count() === 0 && errs.length === 0,
    `${lang} @${w}: six tabs (Customers moves into More), one line per booking, no overflow` + (overflow ? " (OVERFLOW)" : "") + (errs.length ? " " + errs.join("|") : ""));
  if (lang === "en" && w === 390) { await p.click('.admin-shell-link[href="#more"]'); ok(await p.locator(".admin-more-customers:visible").count() === 1, "@390: More holds the Customers link"); }
  await p.close();
}
{ // Host cancel (owner-approved design, 2026-12-01): the row asks first; only the second tap sends.
  const { p, calls, db, errs } = await open();
  const sent = () => calls.filter((c) => /staff_set_reservation_status/.test(c.u));
  await row(p, "r4").locator(".ab-cancel").click();
  ok(await row(p, "r4").locator(".ab-confirm").count() === 1 && /Cancel this booking\? The guest gets an email\./.test(await row(p, "r4").textContent()), "Cancel opens the ask inside the row");
  ok(sent().length === 0, "the first tap sends nothing");
  await row(p, "r4").locator(".ab-keep").click();
  ok(await row(p, "r4").locator(".ab-confirm").count() === 0 && sent().length === 0 && /Seat/.test(await row(p, "r4").locator(".ab-act").textContent()), "Keep returns the row untouched");
  await row(p, "r4").locator(".ab-cancel").click();
  await row(p, "r4").locator(".ab-do-cancel").click();
  await p.waitForFunction(() => /Cancelled/.test(document.querySelector('.ab-row[data-id="r4"]').textContent));
  const cc = sent().filter((c) => c.body.p_status === "cancelled");
  ok(cc.length === 1 && cc[0].body.p_reservation === "r4" && db.rows.find((x) => x.id === "r4").status === "cancelled", "Cancel booking sends cancelled exactly once");
  ok(/Cancelled\s*2/.test(await p.textContent(".ab-kpis")), "the row reads Cancelled and the Cancelled count rises");
  ok(errs.length === 0, "no script errors in the cancel flow" + (errs.length ? ": " + errs.join(" | ") : "")); await p.close(); }

{ // The server refuses (already changed elsewhere): the row stays, the host is told to reload.
  const { p, db, errs } = await open({ failCancel: true });
  await row(p, "r4").locator(".ab-cancel").click();
  await row(p, "r4").locator(".ab-do-cancel").click();
  await p.waitForFunction(() => /Already changed/.test(document.querySelector(".ab-status").textContent));
  ok(db.rows.find((x) => x.id === "r4").status === "confirmed" && /Seat/.test(await row(p, "r4").locator(".ab-act").textContent()), "bad_transition: the row is kept, with the reload message");
  ok(errs.length === 0, "no script errors on the error path"); await p.close(); }

for (const w of [320, 390, 1440]) {
  const { p, errs } = await open({ w });
  await row(p, "r4").locator(".ab-cancel").click();
  const overflow = await p.evaluate(() => document.documentElement.scrollWidth > innerWidth);
  ok(!overflow && await row(p, "r4").locator(".ab-confirm").count() === 1 && errs.length === 0, `cancel ask open @${w}: no overflow` + (overflow ? " (OVERFLOW)" : ""));
  await p.close();
}
await b.close(); srv.close(); console.log(fails ? `${fails} failed` : "all passed"); process.exit(fails ? 1 : 0);
