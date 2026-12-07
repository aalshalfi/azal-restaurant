// Kitchen printing on the kitchen screen (0046, PRINT-APP-1 step S1; owner-approved concept
// docs/design-concepts/2026-12-06-print-app-{tabletA,tabletB,phone}.png). Fake Supabase. Run: node tests/kitchen-print.browser.mjs
//
// Pins: without 0046 or without a registered print station the screen is exactly as before (no print line, no
// chip); with a station each card carries one print line; offline/paper show a banner and the queue position;
// "did it come out?" asks Yes / Reprint; Reprint asks once in a sheet, then calls the server; nothing touches the order.
// Set SHOTS=<dir> to save the mobile and desktop screenshots used as evidence.
import { createRequire } from "node:module"; import http from "node:http"; import { readFileSync, existsSync } from "node:fs"; import { join, extname } from "node:path";
import { nullConfig } from "./null-config.mjs";
const require = createRequire(process.env.NODE_PATH ? join(process.env.NODE_PATH, "x") : import.meta.url); const { chromium } = require("playwright");
const root = new URL("..", import.meta.url).pathname; const T = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml" };
const srv = http.createServer((q, r) => { const p = join(root, decodeURIComponent(q.url.split("?")[0])); if (!existsSync(p)) { r.writeHead(404); return r.end(); } r.writeHead(200, { "Content-Type": T[extname(p)] || "application/octet-stream" }); r.end(readFileSync(p)); }).listen(0);
let fails = 0; const ok = (c, m) => { console.log((c ? "ok   " : "FAIL ") + m); if (!c) fails++; };
const b = nullConfig(await chromium.launch()); const port = srv.address().port;
const ago = (m) => new Date(Date.now() - m * 60000).toISOString(), ahead = (m) => new Date(Date.now() + m * 60000).toISOString();
const shots = process.env.SHOTS || "";

// board: undefined = server without 0046 (404); otherwise { stations, jobs }.
async function open({ board, width = 390, lang = "en", app = false, reprintError = null } = {}) {
  const page = await b.newPage({ viewport: { width, height: 900 } });
  const orders = [
    { id: "a1", order_code: "222222", user_id: null, customer_note: null, fulfilment_status: "placed", placed_at: ago(1), total_cents: 2824, order_items: [{ quantity: 1, item_name_en_snapshot: "Adeni Chai" }, { quantity: 2, item_name_en_snapshot: "Malawah" }] },
    { id: "a3", order_code: "333333", user_id: "m1", customer_note: null, fulfilment_status: "accepted", placed_at: ago(10), ready_by: ahead(12), total_cents: 902, order_items: [{ quantity: 2, item_name_en_snapshot: "Lamb Mandi" }, { quantity: 1, item_name_en_snapshot: "Fahsa" }], order_events: [{ to_status: "accepted", created_at: ago(6) }] },
    { id: "a4", order_code: "444444", user_id: "m1", customer_note: null, fulfilment_status: "accepted", placed_at: ago(3), ready_by: ahead(20), total_cents: 902, order_items: [{ quantity: 1, item_name_en_snapshot: "Chicken Mandi" }], order_events: [{ to_status: "accepted", created_at: ago(1) }] },
    { id: "a5", order_code: "555555", user_id: "m1", customer_note: null, fulfilment_status: "preparing", placed_at: ago(4), ready_by: ahead(20), total_cents: 902, order_items: [{ quantity: 1, item_name_en_snapshot: "Lamb Haneeth" }], order_events: [{ to_status: "accepted", created_at: ago(2) }] },
  ];
  const before = JSON.stringify(orders);
  const calls = [];
  await page.route("**/supabase-config.js*", (r) => r.fulfill({ contentType: "text/javascript", body: 'window.AZAL_SUPABASE=Object.freeze({url:"https://fake.supabase.co",anonKey:"anon"});' }));
  await page.addInitScript((l) => localStorage.setItem("azal-language", l), lang);
  if (app) await page.addInitScript((cfg) => { window.__opened = 0; window.AzalPrintBridge = { status: () => JSON.stringify(cfg), openPrinterSettings: () => { window.__opened++; } }; }, app === true ? { configured: true, printer: "ready" } : app);
  await page.route("https://fake.supabase.co/**", async (r) => {
    const u = decodeURIComponent(r.request().url());
    if (u.includes("azal_print_board")) { calls.push(["board", r.request().postDataJSON()]); return board ? r.fulfill({ json: board }) : r.fulfill({ status: 404, json: {} }); }
    if (u.includes("azal_print_reprint")) { const bd = r.request().postDataJSON(); calls.push(["reprint", bd]); if (reprintError) return r.fulfill({ status: 400, json: { message: reprintError } }); board.jobs.push({ job_id: 99, order_id: bd.p_order, kind: "reprint", reprint_no: 1, state: "queued", position: 1, created_at: new Date().toISOString() }); return r.fulfill({ json: { order_id: bd.p_order, reprint_no: 1, state: "queued" } }); }
    if (u.includes("azal_print_confirm")) { const bd = r.request().postDataJSON(); calls.push(["confirm", bd]); const j = board.jobs.find((x) => x.job_id === bd.p_job); Object.assign(j, { state: "printed", printed_at: new Date().toISOString() }); return r.fulfill({ json: { job_id: bd.p_job, state: "printed" } }); }
    if (u.includes("azal_branch_pause_info")) return r.fulfill({ status: 404, json: {} });
    if (u.includes("fulfilment_status=eq.cancelled")) return r.fulfill({ json: [] });
    if (u.includes("azal_staff_my_branches")) return r.fulfill({ json: ["ottawa"] });
    if (u.includes("azal_staff_can_access")) return r.fulfill({ json: true });
    if (u.includes("azal_kitchen_settle")) return r.fulfill({ json: 0 });
    if (u.includes("/rest/v1/branches")) return r.fulfill({ json: [{ orders_paused_until: null, orders_paused_reason: null }] });
    if (u.includes("/rest/v1/orders")) return r.fulfill({ json: orders });
    if (u.includes("/auth/v1/")) return r.fulfill({ status: 401, json: {} });
    return r.fulfill({ status: 404, json: {} });
  });
  await page.addInitScript(() => localStorage.setItem("azal-auth-v1", JSON.stringify({ access_token: "STAFF", refresh_token: "R", expires_at: 4e12, user: { id: "s1", email: "order@example.invalid" } })));
  await page.goto(`http://localhost:${port}/staff.html`); await page.waitForSelector(".staff-order");
  return { page, calls, unchanged: () => JSON.stringify(orders) === before };
}
const card = (p, c) => p.locator(".staff-order", { hasText: c });
const station = (status) => ({ name: "Kitchen tablet", printer: "Star TSP143IIIBI", status, last_seen_at: new Date().toISOString() });
const normal = () => ({ stations: [station("ready")], jobs: [
  { job_id: 1, order_id: "a3", kind: "order", reprint_no: 0, state: "printed", printed_at: ago(6), created_at: ago(6) },
  { job_id: 2, order_id: "a4", kind: "order", reprint_no: 0, state: "claimed", created_at: ago(1) },
  { job_id: 3, order_id: "a5", kind: "order", reprint_no: 0, state: "queued", position: 1, created_at: ago(1) }] });
const noOverflow = (p) => p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);

// 1. A server without 0046, and a server with 0046 but no print station yet: the screen is exactly as before.
{ const { page, calls } = await open();
  ok(calls.some((c) => c[0] === "board"), "the page asks for the print board");
  ok(await page.locator(".staff-print").count() === 0 && await page.locator("#staffPrinter").count() === 0, "without 0046 there is no print line and no Printer chip");
  await page.close(); }
{ const { page } = await open({ board: { stations: [], jobs: [] } });
  ok(await page.locator(".staff-print").count() === 0 && await page.locator("#staffPrinter").count() === 0, "with 0046 but no kitchen tablet registered, nothing about printing shows");
  await page.close(); }

// 2. Normal service in a desktop browser (no app): frame 7 of tabletB.
{ const { page, unchanged } = await open({ board: normal(), width: 1280 });
  ok(/Printing on kitchen tablet · ready/.test(await page.locator("#staffPrinter").textContent()), "browser: the chip says printing happens on the kitchen tablet, ready");
  ok(await page.locator("#staffPrinter").evaluate((n) => n.tagName) === "SPAN", "the chip is not a button in the browser (no dead control: setup lives in the app)");
  ok(/Prints when you accept/.test(await card(page, "222222").locator(".staff-print").textContent()), "a new order says it prints when accepted");
  ok(/Printed on kitchen tablet · \d/.test(await card(page, "333333").locator(".staff-print").textContent()), "a printed ticket shows where and when it printed");
  ok(/Reprint there/.test(await card(page, "333333").locator(".staff-print-link").textContent()), "...with a small Reprint there link");
  ok(/Printing…/.test(await card(page, "444444").locator(".staff-print").textContent()), "a claimed ticket shows Printing…");
  ok(/Printing…/.test(await card(page, "555555").locator(".staff-print").textContent()), "a queued ticket with the printer ready shows Printing…");
  ok(await page.locator(".staff-print-banner").count() === 0, "no banner while the printer is ready");
  ok(await noOverflow(page), "desktop: no horizontal overflow");
  if (shots) await page.screenshot({ path: shots + "/print-desktop-browser.png", fullPage: true });
  // Reprint: asks once, then calls the server; the order is never touched.
  await card(page, "333333").locator(".staff-print-link").click();
  ok(await page.locator("#staffReprintSheet").isVisible(), "Reprint opens one confirmation sheet");
  ok(/Reprint order 333333\?/.test(await page.locator("#staffReprintTitle").textContent()) && /\(reprint 1\)/.test(await page.locator("#staffReprintSheet").textContent()), "...naming the order and the reprint number");
  ok(/\*\*\* REPRINT 1 · /.test(await page.locator(".staff-reprint-stamp").textContent()) && /2 × Lamb Mandi/.test(await page.locator(".staff-reprint-preview").textContent()), "...with the stamped preview of the ticket");
  ok(await page.evaluate(() => { const r = document.getElementById("staffReprintSheet").getBoundingClientRect(); return r.right <= window.innerWidth + 1 && r.top >= 0; }), "desktop: the sheet is a panel inside the screen");
  if (shots) await page.screenshot({ path: shots + "/print-desktop-reprint.png" });
  await page.click("#staffReprintCancel");
  ok(await page.locator("#staffReprintSheet").count() === 0, "Cancel closes the sheet and prints nothing");
  await card(page, "333333").locator(".staff-print-link").click();
  await page.keyboard.press("Escape");
  ok(await page.locator("#staffReprintSheet").count() === 0, "Escape closes the sheet too");
  ok(unchanged(), "printing never changed an order");
  await page.close(); }

// 3. Inside the kitchen tablet app: "Ticket printed", "Reprint", Printer ready.
{ const { page, calls } = await open({ board: normal(), app: true, width: 1280 });
  ok(/^Printer ready$/.test((await page.locator("#staffPrinter").textContent()).trim()), "app: the chip says Printer ready");
  ok(/Ticket printed · \d/.test(await card(page, "333333").locator(".staff-print").textContent()) && /^Reprint$/.test((await card(page, "333333").locator(".staff-print-link").textContent()).trim()), "app: Ticket printed · time, Reprint");
  await card(page, "333333").locator(".staff-print-link").click();
  await page.click("#staffReprintGo");
  await page.waitForFunction(() => !document.getElementById("staffReprintSheet"));
  ok(calls.filter((c) => c[0] === "reprint").length === 1 && calls.find((c) => c[0] === "reprint")[1].p_order === "a3", "Reprint asks the server once, for that order");
  await page.close(); }

// 3b. The app before setup: the chip invites setup even with no ticket yet, and opens the app's printer screen.
{ const { page } = await open({ board: { stations: [], jobs: [] }, app: { configured: false, printer: "unknown" } });
  ok(/Printer: set up/.test(await page.locator("#staffPrinter").textContent()) && await page.locator("#staffPrinter").evaluate((n) => n.tagName) === "BUTTON", "app, not set up: a Printer: set up button");
  await page.click("#staffPrinter");
  ok(await page.evaluate(() => window.__opened) === 1, "...which opens the app's printer setup");
  ok(await page.locator(".staff-print").count() === 0, "...and no print lines before the first station registers");
  await page.close(); }

// 4. Printer offline (frame 4) and out of paper (frame 5).
{ const board = { stations: [station("offline")], jobs: [
    { job_id: 1, order_id: "a3", kind: "order", reprint_no: 0, state: "printed", printed_at: ago(6), created_at: ago(6) },
    { job_id: 2, order_id: "a4", kind: "order", reprint_no: 0, state: "queued", position: 1, created_at: ago(2) },
    { job_id: 3, order_id: "a5", kind: "order", reprint_no: 0, state: "queued", position: 2, created_at: ago(1) }] };
  const { page } = await open({ board, app: true });
  ok(/Printer offline/.test(await page.locator("#staffPrinter").textContent()) && (await page.locator("#staffPrinter").getAttribute("class")).includes("is-bad"), "offline: a red Printer offline chip");
  ok(/Printer not connected · 2 waiting/.test(await page.locator(".staff-print-banner").textContent()) && /Orders still arrive/.test(await page.locator(".staff-print-banner").textContent()), "offline: the banner counts the waiting tickets and says orders still arrive");
  ok(/Waiting for printer · 1st in line/.test(await card(page, "444444").locator(".staff-print").textContent()) && /2nd in line/.test(await card(page, "555555").locator(".staff-print").textContent()), "offline: each waiting card shows its place in line");
  ok(await page.locator(".staff-act").first().isEnabled(), "offline: orders can still be accepted");
  ok(await noOverflow(page), "mobile offline: no horizontal overflow");
  if (shots) await page.screenshot({ path: shots + "/print-mobile-offline.png", fullPage: true });
  await page.close(); }
{ const board = { stations: [station("paper_out")], jobs: [{ job_id: 2, order_id: "a4", kind: "order", reprint_no: 0, state: "queued", position: 1, created_at: ago(2) }] };
  // The tablet app is English only (owner, 2026-12-07), so French is checked on the kitchen page in a browser.
  const { page } = await open({ board, lang: "fr" });
  ok(/plus de papier/.test(await page.locator("#staffPrinter").textContent()) && /Plus de papier · 1 en attente/.test(await page.locator(".staff-print-banner").textContent()), "FR paper out: chip and banner");
  ok(/En attente de papier/.test(await card(page, "444444").locator(".staff-print").textContent()), "FR paper out: the card waits for paper");
  await page.close(); }

// 5. Not sure it printed (frame 6): Yes / Reprint; and a refused double reprint.
{ const board = { stations: [station("ready")], jobs: [{ job_id: 7, order_id: "a4", kind: "order", reprint_no: 0, state: "unconfirmed", reason: "link_lost", created_at: ago(2) }] };
  const { page, calls } = await open({ board, app: true });
  ok(/Check printer/.test(await page.locator("#staffPrinter").textContent()), "unconfirmed: the chip says Check printer");
  ok(/did the ticket come out\?/.test(await card(page, "444444").locator(".staff-print").textContent()), "unconfirmed: the card asks whether it came out");
  if (shots) await page.screenshot({ path: shots + "/print-mobile-check.png", fullPage: true });
  await card(page, "444444").locator(".staff-print-again").click();
  ok(await page.locator("#staffReprintSheet").isVisible() && await page.evaluate(() => { const r = document.getElementById("staffReprintSheet").getBoundingClientRect(); return r.bottom <= window.innerHeight + 1 && r.left >= 0; }), "mobile: Reprint opens a bottom sheet inside the screen");
  if (shots) await page.screenshot({ path: shots + "/print-mobile-reprint.png" });
  await page.click("#staffReprintCancel");
  await card(page, "444444").locator(".staff-print-yes").click();
  await page.waitForFunction(() => /Ticket printed/.test(document.body.textContent));
  ok(calls.some((c) => c[0] === "confirm" && c[1].p_job === 7), "Yes, it printed tells the server which ticket");
  ok(/Ticket printed/.test(await card(page, "444444").locator(".staff-print").textContent()), "...and the card then shows it printed");
  await page.close(); }
{ const { page } = await open({ board: normal(), app: true, reprintError: "already_printing" });
  await card(page, "333333").locator(".staff-print-link").click();
  await page.click("#staffReprintGo");
  await page.waitForFunction(() => /already on its way/.test(document.querySelector(".staff-flash").textContent));
  ok(true, "a refused double reprint says the ticket is already on its way");
  await page.close(); }

// 6. Arabic: the print line and the chip are translated, right to left.
{ const { page } = await open({ board: normal(), lang: "ar" });
  ok(/جاهزة/.test(await page.locator("#staffPrinter").textContent()) && /طُبعت على تابلت المطبخ/.test(await card(page, "333333").locator(".staff-print").textContent()), "Arabic (browser; the app is English only): chip and print line");
  ok(await noOverflow(page), "Arabic mobile: no horizontal overflow");
  await page.close(); }

// Kitchen tablet app Settings (owner-approved 2026-12-07, without a language choice: the app is English only).
{ const { page } = await open({ board: { stations: [station("ready")], jobs: [] }, width: 853, lang: "fr", app: { configured: true, printer: "ready", version: "0.1.20" } });
  ok(await page.evaluate(() => document.documentElement.lang) === "en", "app: English only, even when the browser had French saved");
  await page.click('a[data-staff-view="settings"]');
  const txt = await page.locator("#staffScreen-settings").innerText();
  ok(/order@example\.invalid/.test(txt) && /Printer ready/.test(txt) && /App v0\.1\.20/.test(txt) && !/English|Français|العربية/.test(txt), "app Settings: account, printer state and version; no language card");
  await page.click("#staffSettingsPrinter");
  ok(await page.evaluate(() => window.__opened) === 1, "app Settings: Printer and ticket settings opens the app's printer screen");
  // (This harness re-seeds the session on every page load, so the sign-out is checked by its server call and the page.)
  let loggedOut = 0; page.on("request", (q) => { if (q.url().includes("/auth/v1/logout")) loggedOut++; });
  await page.click("#staffSignOutApp"); await page.waitForURL(/member\.html/, { timeout: 5000 }).catch(() => {});
  ok(/member\.html/.test(page.url()) && loggedOut === 1, "app Settings: Sign out ends the session and goes to the sign-in page");
  await page.close(); }
{ const { page } = await open({ board: { stations: [station("ready")], jobs: [] } });
  ok(await page.locator('a[data-staff-view="settings"]').count() === 0, "browser outside the app: no Settings destination (unchanged)"); await page.close(); }

await b.close(); srv.close();
if (fails) { console.log(fails + " failing"); process.exit(1); } else console.log("all passed");
