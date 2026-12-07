// Management "Bookings report" (#44, 0044), owner-approved concept 2026-12-07 (frame 2). FAKE Supabase like the RPCs.
// Admin only (a manager has no bookings screen); EN + FR + AR; 320, 390 and 1280. Gated on the booking switches. Run: node tests/admin-bookings.browser.mjs
import { createRequire } from "node:module"; import http from "node:http"; import { readFileSync, existsSync } from "node:fs"; import { join, extname } from "node:path";
import { nullConfig } from "./null-config.mjs";
const require = createRequire(process.env.NODE_PATH ? join(process.env.NODE_PATH, "x") : import.meta.url); const { chromium } = require("playwright");
const root = new URL("..", import.meta.url).pathname; const T = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".woff": "font/woff", ".woff2": "font/woff2" };
const srv = http.createServer((q, r) => { const p = join(root, decodeURIComponent(q.url.split("?")[0])); if (!existsSync(p)) { r.writeHead(404); return r.end(); } r.writeHead(200, { "Content-Type": T[extname(p)] || "application/octet-stream" }); r.end(readFileSync(p)); }).listen(0);
let fails = 0; const ok = (c, m) => { console.log((c ? "ok   " : "FAIL ") + m); if (!c) fails++; };
const b = nullConfig(await chromium.launch()); const base = `http://localhost:${srv.address().port}`;
const NOW = Date.parse("2026-12-05T23:20:00Z"); // 6:20 p.m. Toronto, Friday Dec 5
const at = (h, m, d = 5) => new Date(Date.UTC(2026, 11, d, h + 5, m)).toISOString(); // Toronto wall time (UTC-5)
function fresh() { return { closures: [], counts: {
  "2026-11-30": { bookings: 4, guests: 12, seated: 4, no_show: 0, cancelled: 0 }, "2026-12-01": { bookings: 3, guests: 9, seated: 3, no_show: 0, cancelled: 0 },
  "2026-12-02": { bookings: 5, guests: 16, seated: 4, no_show: 1, cancelled: 0 }, "2026-12-03": { bookings: 6, guests: 19, seated: 5, no_show: 0, cancelled: 1 },
  "2026-12-04": { bookings: 9, guests: 33, seated: 8, no_show: 1, cancelled: 0 }, "2026-12-05": { bookings: 4, guests: 15, seated: 3, no_show: 0, cancelled: 1 },
  "2026-11-24": { bookings: 2, guests: 5, seated: 2, no_show: 0, cancelled: 0 } } }; }
async function open({ role = "admin", lang = "en", w = 1280, live = true, failCancel = false } = {}) {
  const p = await b.newPage({ viewport: { width: w, height: 900 } }); const calls = []; const db = fresh(); const errs = []; p.on("pageerror", (e) => errs.push(e.message));
  await p.clock.setFixedTime(new Date(NOW));
  await p.route("**/supabase-config.js*", (r) => r.fulfill({ contentType: "text/javascript", body: 'window.AZAL_SUPABASE=Object.freeze({url:"https://fake.supabase.co",anonKey:"anon"});' }));
  await p.route("**/reservation-config.js*", async (r) => { const v = live ? "true" : "false"; const body = (await (await r.fetch()).text()).replace(/bookingEnabled: (true|false)/, "bookingEnabled: " + v).replace(/goLiveAuthorized: (true|false)/, "goLiveAuthorized: " + v); r.fulfill({ contentType: "text/javascript", body }); });
  await p.route("https://fake.supabase.co/**", (r) => {
    const req = r.request(), u = decodeURIComponent(req.url()); let body = null; try { body = req.postDataJSON(); } catch {}
    if (/azal_host|reservation_status|azal_bookings_report|azal_booking_phone/.test(u)) calls.push({ u, body });
    if (u.includes("/rpc/azal_is_admin")) return r.fulfill({ json: role === "admin" });
    if (u.includes("/rest/v1/user_roles")) return r.fulfill({ json: [{ role }] });
    if (u.includes("/rest/v1/staff_branch_access")) return r.fulfill({ json: role === "manager" ? [{ branch_slug: "ottawa" }] : [] });
    if (u.includes("/rest/v1/branches")) return r.fulfill({ json: [{ slug: "ottawa", name_en: "Ottawa" }] });
    if (u.endsWith("/rpc/azal_bookings_report")) {
      if (role !== "admin") return r.fulfill({ status: 400, json: { message: "not_allowed" } });
      const days = []; for (let d = new Date(body.p_from + "T12:00:00Z"); d.toISOString().slice(0, 10) <= body.p_to; d.setUTCDate(d.getUTCDate() + 1)) { const k = d.toISOString().slice(0, 10); days.push({ day: k, ...(db.counts[k] || { bookings: 0, guests: 0, seated: 0, no_show: 0, cancelled: 0 }) }); }
      return r.fulfill({ json: { branch: body.p_branch, from: body.p_from, to: body.p_to, timezone: "America/Toronto", today: "2026-12-05", days, closures: db.closures,
        settings: { seats: 50, dwell_minutes: 60, step_minutes: 30, max_party: 10, min_lead_minutes: 60, window_days: 30, booking_enabled: true } } });
    }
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
  if (live && role === "admin") await p.waitForSelector(".ab-day-row", { timeout: 6000 }).catch(() => {}); else await p.waitForTimeout(800);
  return { p, calls, db, errs };
}

{ const { p, errs } = await open({ live: false });
  const dest = await p.locator("#adminRoot .admin-shell-link").allTextContents();
  ok(!dest.includes("Bookings") && JSON.stringify(dest) === JSON.stringify(["Today","Orders","Menu","Customers","Reports","More"]), "booking not live: no Bookings destination");
  ok(errs.length === 0, "no script errors when booking is off"); await p.close(); }

{ const { p, calls, errs } = await open();
  const dest = await p.locator("#adminRoot .admin-shell-link").allTextContents();
  ok(JSON.stringify(dest) === JSON.stringify(["Today","Orders","Bookings","Menu","Customers","Reports","More"]), "booking live: Bookings sits after Orders");
  ok(await p.textContent(".ab-title") === "Bookings report", "the screen is the Bookings report");
  const first = calls.find((c) => /azal_bookings_report/.test(c.u));
  ok(first && first.body.p_from === "2026-11-30" && first.body.p_to === "2026-12-06" && new Date(first.body.p_from + "T12:00:00Z").getUTCDay() === 1, "This week by default: Monday to Sunday");
  ok(!calls.some((c) => /azal_host_bookings|reservation_status|azal_booking_phone/.test(c.u)), "Management never calls the kitchen's booking functions");
  ok((await p.locator(".ab-report-kpis strong").allTextContents()).join("|") === "31|104|27|2|2", "tiles: bookings, guests, seated, no-shows, cancelled for the week");
  ok(await p.locator(".ab-day-row").count() === 7 && await p.locator(".ab-bar").count() === 7, "one table line and one bar per day");
  ok(/\(so far\)/.test(await p.locator(".ab-day-row").nth(5).textContent()), "today reads (so far)");
  const text = await p.textContent("#adminBookings");
  ok(!/Sara|Omar|\+1|555|@|K7PQ/.test(text) && await p.locator("#adminBookings .ab-action:not([type=submit])").count() === 0, "no names, phones, codes, and no booking buttons");
  ok(/Booking actions \(seat, cancel, no-show\) are in the Kitchen/.test(text), "the note says where the actions are");
  const [dl] = await Promise.all([p.waitForEvent("download"), p.click("#abCsv")]);
  const csvText = readFileSync(await dl.path(), "utf8");
  ok(dl.suggestedFilename() === "azal-bookings-ottawa-2026-11-30-to-2026-12-06.csv" && csvText.startsWith("day,bookings,guests,seated,no_shows,cancelled\r\n2026-11-30,4,12,4,0,0"), "Download CSV gives the counts per day");
  await p.click('[data-range="lastWeek"]'); await p.waitForTimeout(300);
  ok(calls.filter((c) => /azal_bookings_report/.test(c.u)).pop().body.p_from === "2026-11-23" && (await p.locator(".ab-report-kpis strong").allTextContents())[0] === "2", "Last week asks for the week before");
  await p.click('[data-range="custom"]'); await p.fill("#abFrom", "2026-12-02"); await p.fill("#abTo", "2026-12-03"); await p.click(".ab-custom button[type=submit]"); await p.waitForTimeout(300);
  ok(await p.locator(".ab-day-row").count() === 2 && (await p.locator(".ab-report-kpis strong").allTextContents())[0] === "11", "Custom range shows exactly those days");
  await p.click("#abSettings"); ok(/Seats\s*50/.test(await p.textContent(".ab-settings")), "booking settings stay readable");
  await p.click("#abCloseDay"); await p.fill("#abCloseDate", "2026-12-07"); await p.fill("#abCloseReason", "Private event"); await p.click(".ab-close button[type=submit]"); await p.waitForTimeout(300);
  ok(calls.some((c) => /azal_host_close_day/.test(c.u) && c.body.p_day === "2026-12-07" && c.body.p_reason === "Private event") && /Private event/.test(await p.textContent(".ab-closed")), "closing a day for online booking stays with Management");
  await p.locator('.ab-closed-row button').click(); await p.waitForTimeout(300);
  ok(calls.some((c) => /azal_host_reopen_day/.test(c.u)) && /No day is closed/.test(await p.textContent(".ab-closed")), "Open again removes it");
  ok(errs.length === 0, "no script errors" + (errs.length ? ": " + errs.join(" | ") : "")); await p.close(); }

{ const { p } = await open(); await p.click('.admin-shell-link[href="#home"]'); await p.waitForTimeout(400);
  ok(await p.locator(".admin-kitchen-open, a[href='staff.html']").count() === 0, "Today has no Open kitchen link (no Admin-to-Kitchen doorway)"); await p.close(); }

{ const { p, calls } = await open({ role: "manager" });
  const dest = await p.locator("#adminRoot .admin-shell-link").allTextContents();
  ok(!dest.includes("Bookings") && !calls.some((c) => /azal_bookings_report|azal_host_bookings/.test(c.u)), "a manager has no bookings screen"); await p.close(); }

for (const lang of ["en", "fr", "ar"]) for (const w of [320, 390, 1280]) {
  const { p, errs } = await open({ lang, w });
  const overflow = await p.evaluate(() => document.documentElement.scrollWidth > innerWidth);
  ok(!overflow && await p.locator(".ab-day-row").count() === 7 && errs.length === 0, `${lang} @${w}: report fits, seven days` + (overflow ? " (OVERFLOW)" : "") + (errs.length ? " " + errs.join("|") : ""));
  if (lang === "en" && w === 390) { await p.click('.admin-shell-link[href="#more"]'); ok(await p.locator(".admin-more-customers:visible").count() === 1, "@390: More holds the Customers link"); }
  await p.close();
}
await b.close(); srv.close(); console.log(fails ? `${fails} failed` : "all passed"); process.exit(fails ? 1 : 0);
