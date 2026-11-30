// Kitchen live service (0027): pause new orders, the sound alarm, per-order timers and the ready time promised
// on accept. Fake Supabase. Run: node tests/kitchen-service.browser.mjs
//
// Sections reference page 5 (owner chose it on 2026-11-30): a new order must never be missed (a chime, then a
// louder alarm and a banner after 3 minutes), the kitchen promises a ready time when it accepts, and the kitchen
// can stop new orders from the same screen.
import { createRequire } from "node:module"; import http from "node:http"; import { readFileSync, existsSync } from "node:fs"; import { join, extname } from "node:path";
import { nullConfig } from "./null-config.mjs";
const require = createRequire(process.env.NODE_PATH ? join(process.env.NODE_PATH, "x") : import.meta.url); const { chromium } = require("playwright");
const root = new URL("..", import.meta.url).pathname; const T = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml" };
const srv = http.createServer((q, r) => { const p = join(root, decodeURIComponent(q.url.split("?")[0])); if (!existsSync(p)) { r.writeHead(404); return r.end(); } r.writeHead(200, { "Content-Type": T[extname(p)] || "application/octet-stream" }); r.end(readFileSync(p)); }).listen(0);
let fails = 0; const ok = (c, m) => { console.log((c ? "ok   " : "FAIL ") + m); if (!c) fails++; };
const b = nullConfig(await chromium.launch()); const port = srv.address().port;
const ago = (m) => new Date(Date.now() - m * 60000).toISOString(), ahead = (m) => new Date(Date.now() + m * 60000).toISOString();

async function open({ old = false, width = 390, lang = "en", empty = false } = {}) {
  const page = await b.newPage({ viewport: { width, height: 900 } });
  const orders = [
    { id: "a1", order_code: "111111", pickup_slot: null, user_id: null, customer_note: null, fulfilment_status: "placed", placed_at: ago(4), total_cents: 2824, order_items: [{ quantity: 1, item_name_en_snapshot: "Lamb Mandi", item_name_fr_snapshot: "Mandi" }] },
    { id: "a2", order_code: "222222", pickup_slot: null, user_id: "m1", customer_note: null, fulfilment_status: "placed", placed_at: ago(1), total_cents: 451, order_items: [{ quantity: 1, item_name_en_snapshot: "Adeni Chai", item_name_fr_snapshot: "Thé" }] },
    { id: "a3", order_code: "333333", pickup_slot: null, user_id: "m1", customer_note: null, fulfilment_status: "accepted", placed_at: ago(10), ready_by: ahead(12), total_cents: 902, order_items: [{ quantity: 1, item_name_en_snapshot: "Hummus", item_name_fr_snapshot: "Houmous" }] },
    { id: "a4", order_code: "444444", pickup_slot: null, user_id: "m1", customer_note: null, fulfilment_status: "preparing", placed_at: ago(30), ready_by: ago(2), total_cents: 902, order_items: [{ quantity: 1, item_name_en_snapshot: "Fahsa", item_name_fr_snapshot: "Fahsa" }] },
  ];
  if (empty) orders.length = 0;
  const calls = []; let paused = null, reason = null;
  await page.route("**/supabase-config.js*", (r) => r.fulfill({ contentType: "text/javascript", body: 'window.AZAL_SUPABASE=Object.freeze({url:"https://fake.supabase.co",anonKey:"anon"});' }));
  await page.addInitScript((l) => localStorage.setItem("azal-language", l), lang);
  await page.route("https://fake.supabase.co/**", async (r) => {
    const u = decodeURIComponent(r.request().url());
    if (u.includes("azal_staff_my_branches")) return r.fulfill({ json: ["ottawa"] });
    if (u.includes("azal_staff_can_access")) return r.fulfill({ json: true });
    if (u.includes("azal_branch_pause_orders")) { const bd = r.request().postDataJSON(); calls.push(["pause", bd]); if (old) return r.fulfill({ status: 404, json: { message: "not found" } }); paused = bd.p_minutes ? ahead(bd.p_minutes) : null; reason = paused ? bd.p_reason : null; return r.fulfill({ json: { orders_paused_until: paused, orders_paused_reason: reason } }); }
    if (u.includes("azal_kitchen_set_ready_by")) { const bd = r.request().postDataJSON(); calls.push(["ready_by", bd]); return old ? r.fulfill({ status: 404, json: {} }) : r.fulfill({ json: { order_id: bd.p_order, ready_by: ahead(bd.p_minutes) } }); }
    if (u.includes("/rest/v1/branches")) return old ? r.fulfill({ status: 400, json: { message: "column does not exist" } }) : r.fulfill({ json: [{ orders_paused_until: paused, orders_paused_reason: reason }] });
    if (u.includes("staff_update_order")) { const bd = r.request().postDataJSON(); calls.push(["act", bd]); const o = orders.find((x) => x.id === bd.p_order); o.fulfilment_status = { accept: "accepted", ready: "ready", hand_over: "handed_over" }[bd.p_action]; return r.fulfill({ json: { order_id: o.id, fulfilment_status: o.fulfilment_status } }); }
    if (u.includes("/rest/v1/orders")) {
      if (old && u.includes("ready_by")) return r.fulfill({ status: 400, json: { message: "column orders.ready_by does not exist" } });
      return r.fulfill({ json: orders.filter((o) => !["handed_over", "cancelled"].includes(o.fulfilment_status)).map((o) => old ? Object.fromEntries(Object.entries(o).filter(([k]) => k !== "ready_by")) : o) });
    }
    if (u.includes("/auth/v1/")) return r.fulfill({ status: 401, json: {} });
    return r.fulfill({ status: 404, json: {} });
  });
  await page.addInitScript(() => localStorage.setItem("azal-auth-v1", JSON.stringify({ access_token: "STAFF", refresh_token: "R", expires_at: 4e12, user: { id: "s1", email: "staff@example.invalid" } })));
  await page.goto(`http://localhost:${port}/staff.html`); await page.waitForSelector(empty ? ".staff-empty" : ".staff-order");
  return { page, calls, orders };
}
const card = (p, c) => p.locator(".staff-order", { hasText: c });

{ const { page, calls } = await open();
  ok(/Taking orders/.test(await page.locator(".staff-service-state").textContent()), "the screen says the branch is taking orders");
  ok(/111111 has waited 4 min/.test(await page.locator(".staff-alarm").textContent().catch(() => "")), "a new order waiting 3+ minutes raises a banner naming it");
  ok(await page.locator(".staff-alarm").textContent().then((t) => !t.includes("222222")), "an order waiting 1 minute is not in the banner yet");
  ok(await page.locator(".staff-sound-hint").count() === 1, "with sound off and new orders waiting, the screen asks to turn sound on");
  ok((await card(page, "111111").locator(".staff-age").getAttribute("class")).includes("is-late") && /4 min/.test(await card(page, "111111").locator(".staff-age").textContent()), "the 4-minute order's timer is marked late");
  ok(/Ready by/.test(await card(page, "333333").locator(".staff-age").textContent()), "an accepted order shows the promised ready time");
  ok(/Late/.test(await card(page, "444444").locator(".staff-age").textContent()), "an order past its ready time is marked Late");
  ok(await card(page, "111111").locator(".staff-prep-select").inputValue() === "20", "a new order offers ready-in times, 20 min chosen by default");

  // Sound: off until a tap, then a louder alarm for the escalated order.
  ok(await page.evaluate(() => window.AZAL_STAFF_TEST.beepCount()) === 0, "no sound before the staff taps Turn on sound");
  await page.click("#staffSound");
  ok(await page.locator("#staffSound").getAttribute("aria-pressed") === "true" && await page.locator(".staff-sound-hint").count() === 0, "Turn on sound switches it on");
  const before = await page.evaluate(() => window.AZAL_STAFF_TEST.beepCount());
  await page.waitForTimeout(1500);
  ok(await page.evaluate(() => window.AZAL_STAFF_TEST.beepCount()) > before, "with an order waiting 3+ minutes the alarm sounds");

  // Accept with a chosen ready time.
  await page.locator(".staff-stage-chip[data-stage='new']").click();
  await card(page, "111111").locator(".staff-prep-select").selectOption("30");
  await card(page, "111111").locator(".staff-act").click();
  await page.waitForFunction(() => !document.querySelector(".staff-order.is-placed .staff-code")?.textContent.includes("111111"));
  const acc = calls.find((c) => c[0] === "act" && c[1].p_order === "a1"), rb = calls.find((c) => c[0] === "ready_by");
  ok(acc && acc[1].p_action === "accept" && rb && rb[1].p_order === "a1" && rb[1].p_minutes === 30, "Accept accepts, then promises the chosen 30 minutes");

  // Pause and resume.
  ok(await page.locator(".staff-service button").count() === 3 && await page.locator("#staffPauseOpen").count() === 1 && await page.locator(".staff-sheet").count() === 0,
    "concept: the status line holds one Pause button and the bell; the choices stay hidden until asked");
  await page.click("#staffPauseOpen");
  ok(await page.locator(".staff-sheet .staff-pause").count() === 4 && /until \d/.test(await page.locator(".staff-sheet .staff-pause[data-pause='15'] small").textContent()), "Pause opens a sheet with four durations, each with its end time");
  await page.keyboard.press("Escape");
  ok(await page.locator(".staff-sheet").count() === 0, "Escape closes the sheet without pausing");
  await page.click("#staffPauseOpen");
  await page.click(".staff-reason[data-reason='rBusy']");
  await page.click(".staff-sheet .staff-pause[data-pause='30']");
  await page.waitForFunction(() => /paused until/i.test(document.querySelector(".staff-service-state")?.textContent || ""));
  ok(calls.some((c) => c[0] === "pause" && c[1].p_minutes === 30 && c[1].p_branch_slug === "ottawa" && c[1].p_reason === "Too busy"), "Pause 30 min with Too busy pauses this branch for 30 minutes, with the reason");
  ok(await page.locator(".staff-sheet").count() === 0 && /Too busy · \d+ min left/.test(await page.locator(".staff-service-sub").textContent()), "the sheet closes and the line shows the reason and the minutes left");
  ok(await page.locator(".staff-service.is-paused").count() === 1 && await page.locator(".staff-pause[data-pause='0']").count() === 1, "while paused the screen says so and offers Resume");
  await page.click(".staff-pause[data-pause='0']");
  await page.waitForFunction(() => /Taking orders/.test(document.querySelector(".staff-service-state")?.textContent || ""));
  ok(calls.some((c) => c[0] === "pause" && c[1].p_minutes === 0), "Resume reopens orders");
  await page.click("#staffPauseOpen"); await page.click(".staff-sheet .staff-pause[data-pause='day']");
  await page.waitForTimeout(300);
  const day = calls.filter((c) => c[0] === "pause").pop()[1].p_minutes;
  ok(day >= 1 && day <= 1440, `Rest of today pauses until midnight in Toronto (${day} min)`);
  await page.close(); }

{ // Concept (owner-approved 2026-11-30): phone shows one column at a time; desktop shows three.
  const { page } = await open();
  ok(await page.locator(".staff-seg .staff-stage-chip").count() === 3 && await page.locator(".staff-bar, .staff-pause-group").count() === 0, "phone: a three-part switch New/Cooking/Ready; no Refresh bar, no row of pause buttons");
  ok(await page.locator(".staff-col:visible").count() === 1 && await page.locator(".staff-col:visible .staff-order").count() === 2, "phone: only the New column shows, with its two orders");
  await page.locator(".staff-stage-chip[data-stage='cooking']").click();
  ok(await page.locator(".staff-col:visible .staff-order").count() === 2 && /333333/.test(await page.locator(".staff-col:visible").textContent()), "phone: Cooking shows accepted and preparing orders");
  ok((await card(page, "444444").getAttribute("class")).includes("is-overdue"), "an order past its ready time is marked overdue (red edge)");
  await page.close();
  const d = await open({ width: 1280 });
  ok(await d.page.locator(".staff-col:visible").count() === 3 && !(await d.page.locator(".staff-seg").isVisible()), "desktop: three columns side by side, no switch");
  await d.page.click("#staffPauseOpen");
  const box = await d.page.locator(".staff-sheet").boundingBox(), btn = await d.page.locator("#staffPauseOpen").boundingBox();
  ok(box && box.width < 400 && box.y >= btn.y + btn.height - 2, "desktop: the pause choices open as a small panel under the button");
  await d.page.close();
  const e = await open({ empty: true });
  ok(/All caught up/.test(await e.page.locator(".staff-empty").textContent()) && await e.page.locator(".staff-seg").count() === 0, "empty queue: a calm message, no switch");
  await e.page.close(); }

{ // A server without 0027: the queue still loads and Accept still works.
  const { page, calls } = await open({ old: true });
  ok(await page.locator(".staff-order").count() === 4, "without 0027 the queue loads (the list steps back to older columns)");
  await card(page, "222222").locator(".staff-act").click();
  await page.waitForFunction(() => document.querySelectorAll(".staff-order.is-placed").length === 1);
  ok(calls.some((c) => c[0] === "act" && c[1].p_order === "a2"), "without 0027 Accept still accepts");
  ok(!/That did not work/.test(await page.locator(".staff-flash").textContent()), "and no error is shown for the missing ready time");
  await page.close(); }

for (const lang of ["fr", "ar"]) {
  const { page } = await open({ lang });
  const t = await page.locator(".staff-service-state").textContent();
  ok(lang === "fr" ? /Commandes ouvertes/.test(t) : /نستقبل الطلبات/.test(t), `${lang}: the service line is translated`);
  await page.close();
}

{ const { page } = await open({ width: 320, lang: "ar" });
  ok(!(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)), "320px Arabic: no horizontal overflow");
  await page.close(); }

await b.close(); srv.close();
if (fails) { console.log(fails + " failing"); process.exit(1); } else console.log("all passed");
