// Kitchen → Bookings (#44, 0044), owner-approved concept 2026-12-07 (docs/design-concepts/2026-12-07-k44-bookings-*.png).
// FAKE Supabase that keeps state like the 0044 RPCs. EN + FR + AR; 320, 390 and 1280. Run: node tests/kitchen-bookings.browser.mjs
import { createRequire } from "node:module"; import http from "node:http"; import { readFileSync, existsSync } from "node:fs"; import { join, extname } from "node:path";
import { nullConfig } from "./null-config.mjs";
const require = createRequire(process.env.NODE_PATH ? join(process.env.NODE_PATH, "x") : import.meta.url); const { chromium } = require("playwright");
const root = new URL("..", import.meta.url).pathname; const T = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml" };
const srv = http.createServer((q, r) => { const p = join(root, decodeURIComponent(q.url.split("?")[0])); if (!existsSync(p)) { r.writeHead(404); return r.end(); } r.writeHead(200, { "Content-Type": T[extname(p)] || "application/octet-stream" }); r.end(readFileSync(p)); }).listen(0);
let fails = 0; const ok = (c, m) => { console.log((c ? "ok   " : "FAIL ") + m); if (!c) fails++; };
const b = nullConfig(await chromium.launch()); const port = srv.address().port;
const NOW = Date.parse("2026-12-08T00:27:00Z"); // 7:27 p.m. Toronto, Sunday Dec 7
const at = (h, m, d = 7) => new Date(Date.UTC(2026, 11, d, h + 5, m)).toISOString();
function fresh() { return [
  { id: "k1", code: "AAAA2345", name: "Sara M.", phone: "+13435550111", party: 4, starts_at: at(19, 0), status: "seated", created_at: at(9, 0, 6), events: [{ to: "seated", at: at(19, 4) }] },
  { id: "k2", code: "BBBB2345", name: "Omar K.", phone: "+16135554821", party: 2, starts_at: at(19, 15), status: "confirmed", created_at: at(16, 10, 6), events: [{ to: "confirmed", at: at(16, 10, 6) }] },
  { id: "k3", code: "CCCC2345", name: "Hana A.", phone: "+16135550133", party: 6, starts_at: at(19, 30), status: "confirmed", created_at: at(9, 0, 6), events: [] },
  { id: "k4", code: "DDDD2345", name: "Yusuf R.", phone: "+16135550144", party: 2, starts_at: at(20, 0), status: "confirmed", created_at: at(9, 0, 6), events: [] },
  { id: "k5", code: "EEEE2345", name: "Lina", phone: "+16135550155", party: 3, starts_at: at(19, 0, 8), status: "confirmed", created_at: at(9, 0, 6), events: [] } ]; }

async function open({ lang = "en", width = 390, live = true, hash = "#bookings", denied = false, app = false, height = 900 } = {}) {
  const page = await b.newPage({ viewport: { width, height } });
  if (app) await page.addInitScript(() => { window.AzalPrintBridge = { status: () => JSON.stringify({ configured: true, printer: "ready" }), openPrinterSettings() {} }; }); const errs = []; page.on("pageerror", (e) => errs.push(e.message));
  const db = fresh(); const calls = [];
  await page.clock.setFixedTime(new Date(NOW));
  await page.route("**/supabase-config.js*", (r) => r.fulfill({ contentType: "text/javascript", body: 'window.AZAL_SUPABASE=Object.freeze({url:"https://fake.supabase.co",anonKey:"anon"});' }));
  await page.route("**/reservation-config.js*", async (r) => { const v = live ? "true" : "false"; const body = (await (await r.fetch()).text()).replace(/bookingEnabled: (true|false)/, "bookingEnabled: " + v).replace(/goLiveAuthorized: (true|false)/, "goLiveAuthorized: " + v); r.fulfill({ contentType: "text/javascript", body }); });
  await page.addInitScript((l) => { localStorage.setItem("azal-language", l); localStorage.setItem("azal-auth-v1", JSON.stringify({ access_token: "STAFF", refresh_token: "R", expires_at: 4e12, user: { id: "s1", email: "order@example.invalid" } })); }, lang);
  await page.route("https://fake.supabase.co/**", async (r) => {
    const u = decodeURIComponent(r.request().url()); let body = null; try { body = r.request().postDataJSON(); } catch {}
    if (/azal_host_bookings|azal_booking_phone|reservation_status/.test(u)) calls.push({ u, body });
    if (u.includes("azal_host_bookings")) {
      if (denied) return r.fulfill({ status: 400, json: { message: "not_allowed" } });
      const day = (iso) => new Date(Date.parse(iso) - 5 * 3600e3).toISOString().slice(0, 10);
      const want = body.p_view === "today" ? ["2026-12-07"] : body.p_view === "tomorrow" ? ["2026-12-08"] : ["2026-12-07", "2026-12-08", "2026-12-09", "2026-12-10", "2026-12-11", "2026-12-12", "2026-12-13"];
      const list = db.filter((x) => want.includes(day(x.starts_at))).sort((a, c) => a.starts_at.localeCompare(c.starts_at));
      return r.fulfill({ json: { branch: "ottawa", timezone: "America/Toronto", today: "2026-12-07", view: body.p_view,
        bookings: list.map(({ phone, ...x }) => ({ ...x, phone_last4: phone.slice(-4) })),
        summary: { bookings: list.filter((x) => x.status !== "cancelled").length, guests: list.filter((x) => ["confirmed", "seated", "completed"].includes(x.status)).reduce((s, x) => s + x.party, 0),
          seated: list.filter((x) => ["seated", "completed"].includes(x.status)).length, late: list.filter((x) => x.status === "confirmed" && Date.parse(x.starts_at) < NOW).length } } });
    }
    if (u.includes("azal_booking_phone")) { const x = db.find((y) => y.id === body.p_reservation); return r.fulfill({ json: { reservation_id: x.id, phone: x.phone, shown_at: new Date(NOW).toISOString() } }); }
    if (u.includes("staff_set_reservation_status")) {
      const x = db.find((y) => y.id === body.p_reservation);
      if (body.p_status === "cancelled" && !body.p_reason) return r.fulfill({ status: 400, json: { message: "reason_required" } });
      if (body.p_status === "no_show" && NOW < Date.parse(x.starts_at) + 15 * 60000) return r.fulfill({ status: 400, json: { message: "bad_transition" } });
      x.events.push({ to: body.p_status, at: new Date(NOW).toISOString(), reason: body.p_status === "cancelled" ? body.p_reason : null }); x.status = body.p_status;
      return r.fulfill({ json: { reservation_id: x.id, status: body.p_status } });
    }
    if (u.includes("azal_branch_pause_info")) return r.fulfill({ json: { paused: false } });
    if (u.includes("azal_staff_my_branches")) return r.fulfill({ json: ["ottawa"] });
    if (u.includes("azal_staff_can_access")) return r.fulfill({ json: true });
    if (u.includes("/rest/v1/branches")) return r.fulfill({ json: [{ orders_paused_until: null, orders_paused_reason: null }] });
    if (u.includes("/rest/v1/orders")) return r.fulfill({ json: [] });
    if (u.includes("/rpc/")) return r.fulfill({ json: 0 });
    return r.fulfill({ status: 404, json: {} });
  });
  await page.goto(`http://localhost:${port}/staff.html${hash}`);
  if (live && hash === "#bookings") await page.waitForSelector(".kb-card, .kb-note", { timeout: 6000 }).catch(() => {}); else await page.waitForTimeout(900);
  return { page, db, calls, errs };
}
const card = (p, name) => p.locator(".kb-card", { hasText: name });

{ const { page, errs } = await open({ live: false, hash: "" });
  const nav = await page.locator(".staff-shell-nav a").allTextContents();
  ok(!nav.includes("Bookings") && errs.length === 0, "booking not live: no Bookings in the kitchen nav (no dead destination)"); await page.close(); }

{ const { page, calls, errs, db } = await open({ width: 390 });
  const nav = await page.locator(".staff-shell-nav a").allTextContents();
  ok(JSON.stringify(nav) === JSON.stringify(["Queue", "Bookings", "History"]), "kitchen nav: Queue / Bookings / History");
  ok(await page.locator('.staff-shell-nav a[aria-current="page"]').textContent() === "Bookings", "#bookings opens Bookings");
  ok(calls.some((c) => /azal_host_bookings/.test(c.u) && c.body.p_view === "today" && c.body.p_branch === "ottawa"), "Tonight asks the server for today's list of this branch");
  ok((await page.locator(".kb-card .kb-t").allTextContents()).join("|") === "7:00|7:15|7:30|8:00", "tonight in time order, times as on the concept");
  ok(/9|4/.test(await page.textContent(".kb-sum")) && (await page.locator(".kb-sum b").allTextContents()).join("|") === "4|14|1|1", "summary tiles: bookings, guests, seated, late");
  ok(/Seated 7:04/.test(await card(page, "Sara M.").textContent()) && (await card(page, "Sara M.").locator(".kb-b").allTextContents()).join("|") === "Complete", "seated: time and Complete");
  ok(/Late 12 min/.test(await card(page, "Omar K.").textContent()) && (await card(page, "Omar K.").locator(".kb-b").allTextContents()).join("|") === "Seat|Cancel|No-show 7:30", "late 12 min: Seat, Cancel, No-show waits until 7:30");
  ok(await card(page, "Omar K.").locator(".kb-wait").isDisabled(), "...and the waiting No-show is disabled");
  ok(/In 3 min/.test(await card(page, "Hana A.").textContent()) && (await card(page, "Hana A.").locator(".kb-b").allTextContents()).join("|") === "Seat|Cancel", "next booking: In 3 min, Seat and Cancel");
  ok(!/555/.test(await page.textContent(".kb-list")) && /•••• 4821/.test(await card(page, "Omar K.").textContent()), "phones hidden: last four digits only");
  await card(page, "Omar K.").locator(".kb-show").click(); await page.waitForTimeout(200);
  ok(/613 555 4821/.test(await card(page, "Omar K.").textContent()) && /shown 7:27, logged/.test(await card(page, "Omar K.").textContent()) && calls.filter((c) => /azal_booking_phone/.test(c.u)).length === 1, "Show asks the server once and says it is logged");
  ok(/•••• 0133/.test(await card(page, "Hana A.").textContent()), "...the other phones stay hidden");
  await card(page, "Hana A.").locator(".kb-seat").click(); await page.waitForTimeout(300);
  ok(calls.some((c) => /reservation_status/.test(c.u) && c.body.p_reservation === "k3" && c.body.p_status === "seated") && /Seated 7:27/.test(await card(page, "Hana A.").textContent()), "Seat sends seated and the card turns Seated");
  await card(page, "Yusuf R.").locator(".kb-out").click();
  ok(await page.locator(".kb-sheet").count() === 1 && /Cancel Yusuf R\.’s 8:00 booking\?/.test(await page.textContent(".kb-sheet")) && await page.locator("[data-kb-confirm]").isDisabled(), "Cancel opens the sheet; Cancel booking waits for a reason");
  await page.click('[data-kb-reason="r_other"]'); ok(await page.locator("#kbOther").count() === 1 && await page.locator("[data-kb-confirm]").isDisabled(), "Other asks for the reason in words");
  await page.fill("#kbOther", "Kitchen closed early"); ok(!(await page.locator("[data-kb-confirm]").isDisabled()), "...then Cancel booking unlocks");
  await page.keyboard.press("Escape"); ok(await page.locator(".kb-sheet").count() === 0 && db.find((x) => x.id === "k4").status === "confirmed", "Escape keeps the booking and sends nothing");
  await card(page, "Yusuf R.").locator(".kb-out").click(); await page.click('[data-kb-reason="r_called"]'); await page.click("[data-kb-confirm]"); await page.waitForTimeout(300);
  const cc = calls.filter((c) => /reservation_status/.test(c.u) && c.body.p_status === "cancelled");
  ok(cc.length === 1 && cc[0].body.p_reason === "Guest called to cancel" && /Cancelled · Guest called to cancel/.test(await card(page, "Yusuf R.").textContent()) && await card(page, "Yusuf R.").locator(".kb-b").count() === 0, "Cancel sends the reason; the card stays, greyed, with the reason, no actions");
  await page.click('[data-kb-view="tomorrow"]'); await page.waitForTimeout(300);
  ok((await page.locator(".kb-card .kb-n").allTextContents()).join("|") === "Lina", "Tomorrow lists tomorrow");
  await page.click('[data-kb-view="week"]'); await page.waitForTimeout(300);
  ok(await page.locator(".kb-sec").count() === 2, "Next 7 days: one heading per day");
  ok(errs.length === 0, "no script errors" + (errs.length ? ": " + errs.join(" | ") : "")); await page.close(); }

{ const { page } = await open({ width: 1280 });
  await card(page, "Omar K.").click();
  ok(await page.locator(".kb-detail:visible").count() === 1 && /7:15 · Omar K\./.test(await page.textContent(".kb-detail")) && /No-show available \(15 min rule\)/.test(await page.textContent(".kb-detail")), "desktop: the selected booking opens on the right with its log");
  const g = await page.evaluate(() => { const a = document.querySelector(".kb-list").getBoundingClientRect(), d = document.querySelector(".kb-detail").getBoundingClientRect(); return d.left > a.right - 1 && Math.abs(a.top - d.top) < 80; });
  ok(g, "desktop: list on the left, detail on the right");
  ok((await page.textContent(".kb-log")).split("Booked online · confirmed").length === 2, "the booking's own confirmed event is listed once, not twice (owner photo 2026-12-07)"); await page.close(); }

{ const { page } = await open({ denied: true });
  ok(/cannot run bookings/.test(await page.textContent(".kb")), "a non-kitchen account gets a plain message, not a broken list"); await page.close(); }

// Kitchen tablet app (concept 2026-12-07-kitchen-pro, panel 3): a "Now" line in tonight's list and, with nothing
// selected, what to prepare for: guests still to come (confirmed, not past the 15-minute no-show line), next, largest.
{ const { page, errs } = await open({ app: true, width: 853, height: 480 });
  const order = await page.evaluate(() => [...document.querySelectorAll(".kb-list .kb-now, .kb-list .kb-card .kb-n")].map((e) => e.classList.contains("kb-now") ? "NOW" : e.textContent).join("|"));
  ok(order === "Sara M.|Omar K.|NOW|Hana A.|Yusuf R.", "app: the Now line sits between the past and the coming bookings (" + order + ")");
  ok(/Now 7:27/.test(await page.textContent(".kb-now")), "app: the Now line shows the time");
  const prep = (await page.innerText(".kb-prep")).replace(/\s+/g, " ");
  ok(/Guests still to come 10 /.test(prep) && /Next booking 7:30 · 6 guests/.test(prep) && /Largest table 7:30 · 6 guests/.test(prep), "app: prep panel counts 10 guests to come, next and largest 7:30 · 6 (" + prep + ")");
  const g = await page.evaluate(() => { const a = document.querySelector(".kb-list").getBoundingClientRect(), d = document.querySelector(".kb-prep").getBoundingClientRect(); return d.left >= a.right && d.width > 150; });
  ok(g && !(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)), "app @853: prep panel on the right, no sideways scroll");
  if (process.env.SHOTS) await page.screenshot({ path: process.env.SHOTS + "/kitchen-bookings-app.png" });
  await card(page, "Hana A.").click();
  ok(/7:30 · Hana A\./.test(await page.textContent(".kb-detail")), "app: tapping a booking still opens its detail");
  ok(errs.length === 0, "app: no script errors"); await page.close(); }
{ const { page } = await open({ width: 853 });
  ok(await page.locator(".kb-now").count() === 0 && await page.locator(".kb-prep").count() === 0, "outside the app: no Now line and no prep panel (unchanged)"); await page.close(); }

for (const lang of ["en", "fr", "ar"]) for (const width of [320, 390]) {
  const { page, errs } = await open({ lang, width });
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth);
  ok(!overflow && await page.locator(".kb-card").count() === 4 && errs.length === 0, `${lang} @${width}: four bookings, no sideways scroll` + (overflow ? " (OVERFLOW)" : "") + (errs.length ? " " + errs.join("|") : ""));
  await page.locator(".kb-card").nth(1).locator(".kb-out").click();
  const o2 = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth);
  const sheet = await page.locator(".kb-sheet").boundingBox();
  ok(!o2 && sheet && sheet.x >= 0 && sheet.x + sheet.width <= width + 1, `${lang} @${width}: the cancel sheet fits`);
  await page.close();
}
await b.close(); srv.close(); console.log(fails ? `${fails} failed` : "all passed"); process.exit(fails ? 1 : 0);
