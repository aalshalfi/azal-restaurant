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

async function open({ old = false, width = 390, lang = "en", empty = false, partial = false, autoReady = false, cancelled = [], info = null } = {}) {
  const net = { down: false };
  const page = await b.newPage({ viewport: { width, height: 900 } });
  const orders = [
    { id: "a1", order_code: "111111", pickup_slot: null, user_id: null, customer_note: null, fulfilment_status: "placed", placed_at: ago(4), total_cents: 2824, order_items: [{ quantity: 1, item_name_en_snapshot: "Lamb Mandi", item_name_fr_snapshot: "Mandi" }] },
    { id: "a2", order_code: "222222", pickup_slot: null, user_id: "m1", customer_note: null, fulfilment_status: "placed", placed_at: ago(1), total_cents: 451, order_items: [{ quantity: 1, item_name_en_snapshot: "Adeni Chai", item_name_fr_snapshot: "Thé" }] },
    { id: "a3", order_code: "333333", pickup_slot: null, user_id: "m1", customer_note: null, fulfilment_status: "accepted", placed_at: ago(10), ready_by: ahead(12), total_cents: 902, order_items: [{ quantity: 1, item_name_en_snapshot: "Hummus", item_name_fr_snapshot: "Houmous" }] },
    { id: "a4", order_code: "444444", pickup_slot: null, user_id: "m1", customer_note: null, fulfilment_status: "preparing", placed_at: ago(30), ready_by: ago(2), total_cents: 902, order_items: [{ quantity: 1, item_name_en_snapshot: "Fahsa", item_name_fr_snapshot: "Fahsa" }] },
  ];
  if (empty) orders.length = 0;
  if (partial) { // 0029 fixture: same order as tests/sql/partial-availability-behaviour.sql (refund for the Chai: $5.10)
    orders.length = 0;
    orders.push({ id: "p1", order_code: "555555", pickup_slot: null, user_id: null, customer_note: null, fulfilment_status: "placed", placed_at: ago(4), subtotal_cents: 6351, discount_cents: 0, tax_rate_bps: 1300, total_cents: 7177, removal_state: null,
      order_items: [{ id: "i1", quantity: 2, line_total_cents: 4998, item_name_en_snapshot: "Lamb Mandi" }, { id: "i2", quantity: 1, line_total_cents: 451, item_name_en_snapshot: "Adeni Chai" }, { id: "i3", quantity: 1, line_total_cents: 902, item_name_en_snapshot: "Hummus" }] },
      { id: "p2", order_code: "666666", pickup_slot: null, user_id: "m1", customer_note: null, fulfilment_status: "placed", placed_at: ago(1), total_cents: 451, removal_state: null, order_items: [{ id: "j1", quantity: 1, line_total_cents: 451, item_name_en_snapshot: "Adeni Chai" }] });
  }
  const calls = []; let paused = null, reason = null;
  await page.route("**/supabase-config.js*", (r) => r.fulfill({ contentType: "text/javascript", body: 'window.AZAL_SUPABASE=Object.freeze({url:"https://fake.supabase.co",anonKey:"anon"});' }));
  await page.addInitScript((l) => localStorage.setItem("azal-language", l), lang);
  await page.route("https://fake.supabase.co/**", async (r) => {
    const u = decodeURIComponent(r.request().url());
    if (net.down && u.includes("/rest/v1/orders")) return r.abort("internetdisconnected");
    if (u.includes("azal_branch_pause_info")) return info ? r.fulfill({ json: info }) : r.fulfill({ status: 404, json: {} });
    if (u.includes("fulfilment_status=eq.cancelled")) return r.fulfill({ json: cancelled });
    if (u.includes("azal_staff_my_branches")) return r.fulfill({ json: ["ottawa"] });
    if (u.includes("azal_staff_can_access")) return r.fulfill({ json: true });
    if (u.includes("azal_branch_pause_orders")) { const bd = r.request().postDataJSON(); calls.push(["pause", bd]); if (old) return r.fulfill({ status: 404, json: { message: "not found" } }); paused = bd.p_minutes ? ahead(bd.p_minutes) : null; reason = paused ? bd.p_reason : null; return r.fulfill({ json: { orders_paused_until: paused, orders_paused_reason: reason } }); }
    if (u.includes("azal_kitchen_set_ready_by")) { const bd = r.request().postDataJSON(); calls.push(["ready_by", bd]); return old ? r.fulfill({ status: 404, json: {} }) : r.fulfill({ json: { order_id: bd.p_order, ready_by: ahead(bd.p_minutes) } }); }
    // 0030: the server moves an order past its promised ready time to Ready (autoReady); otherwise it moves nothing.
    if (u.includes("azal_kitchen_settle_ready")) { calls.push(["settle_ready", r.request().postDataJSON()]); if (old) return r.fulfill({ status: 404, json: {} }); let n = 0; if (autoReady) for (const o of orders) if (["accepted","preparing"].includes(o.fulfilment_status) && o.ready_by && Date.parse(o.ready_by) <= Date.now()) { o.fulfilment_status = "ready"; n++; } return r.fulfill({ json: n }); }
    if (u.includes("azal_kitchen_settle_removals")) { calls.push(["settle", r.request().postDataJSON()]); return r.fulfill({ json: 0 }); }
    if (u.includes("azal_kitchen_propose_removal")) { const bd = r.request().postDataJSON(); calls.push(["propose", bd]); const o = orders.find((x) => x.id === bd.p_order); Object.assign(o, { removal_state: "pending", removal_deadline: ahead(10), removal_refund_cents: 510 }); o.order_items.forEach((i) => { if (bd.p_item_ids.includes(i.id)) i.missing_at = new Date().toISOString(); }); return r.fulfill({ json: { order_id: o.id, refund_cents: 510 } }); }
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
  return { page, calls, orders, net };
}
const card = (p, c) => p.locator(".staff-order", { hasText: c });

{ const { page, calls } = await open();
  ok(/Taking orders/.test(await page.locator(".staff-service-state").textContent()), "the screen says the branch is taking orders");
  ok(/111111 has waited 4 min/.test(await page.locator(".staff-alarm").textContent().catch(() => "")), "a new order waiting 3+ minutes raises a banner naming it");
  ok(await page.locator(".staff-alarm").textContent().then((t) => !t.includes("222222")), "an order waiting 1 minute is not in the banner yet");
  ok(await page.locator(".staff-sound-hint.staff-alertbar").count() === 1 && await page.locator("#staffSoundFix").isVisible(), "with sound off and new orders waiting, an alert bar with its own Turn on sound button asks to turn sound on");
  ok((await card(page, "111111").locator(".staff-age").getAttribute("class")).includes("is-late") && /4 min/.test(await card(page, "111111").locator(".staff-age").textContent()), "the 4-minute order's timer is marked late");
  ok(/promised \d/.test(await card(page, "333333").locator(".staff-meta").textContent()), "an accepted order shows the promised ready time");
  ok((await card(page, "444444").locator(".staff-age").getAttribute("class")).includes("is-warn") && /Late 2 min/.test(await card(page, "444444").locator(".staff-age").textContent()) && /Late/.test(await card(page, "444444").locator(".staff-meta").textContent()), "an order 2 minutes past its ready time is amber (red only from 15 minutes) and marked Late");
  ok((await card(page, "333333").locator(".staff-age").getAttribute("class")).includes("is-ok") && /1[12] min left/.test(await card(page, "333333").locator(".staff-age").textContent()), "an order before its ready time is green and shows the time left");
  ok(/444444 is past its promised time/.test(await page.locator(".staff-alarm").textContent()), "Request #41: an order past its promise is pinned in the attention strip");
  ok(await card(page, "111111").locator(".staff-prep-select").inputValue() === "20", "a new order offers ready-in times, 20 min chosen by default");

  // Sound (Decisions 11 + 12): off until a tap; the tap plays a test tone; only then "Sound on"; one steady pattern.
  ok(await page.evaluate(() => window.AZAL_STAFF_TEST.beepCount()) === 0, "no sound before the staff taps Turn on sound");
  ok(/Turn on sound/.test(await page.locator("#staffSound").textContent()) && await page.locator("#staffSound").getAttribute("aria-pressed") === "false", "the sound chip says it needs enabling, never 'on' before it played");
  await page.click("#staffSound");
  ok(await page.evaluate(() => window.AZAL_STAFF_TEST.beepCount()) === 1, "enabling plays one test tone at once");
  ok(await page.locator("#staffSound").getAttribute("aria-pressed") === "true" && /Sound on/.test(await page.locator("#staffSound").textContent()) && await page.locator(".staff-sound-hint").count() === 0, "after the tone played, the chip says Sound on");
  const before = await page.evaluate(() => window.AZAL_STAFF_TEST.beepCount());
  await page.waitForTimeout(1500);
  const one = await page.evaluate(() => window.AZAL_STAFF_TEST.beepCount());
  ok(one === before + 1, "with orders waiting the alert sounds at once (" + (one - before) + " tone)");
  await page.waitForTimeout(2000);
  ok(await page.evaluate(() => window.AZAL_STAFF_TEST.beepCount()) === one, "and not again within 4.5 s: a steady cadence, no 5 s escalation");
  await page.waitForTimeout(3200);
  ok(await page.evaluate(() => window.AZAL_STAFF_TEST.beepCount()) === one + 1, "the same pattern repeats after about 4.5 s, with no timer that stops it");
  // Kitchen design plan item 7: on a phone Test sound lives in the account menu, so the chips take fewer lines.
  ok(await page.locator("#staffTestSound").isHidden(), "on a phone the Test sound chip is not in the chip row");
  await page.locator(".staff-profile summary").click();
  const t0 = await page.evaluate(() => window.AZAL_STAFF_TEST.beepCount()); await page.click("#staffTestSoundMenu"); await page.keyboard.press("Escape");
  ok(await page.evaluate(() => window.AZAL_STAFF_TEST.beepCount()) === t0 + 1 && calls.filter((c) => c[0] === "act").length === 0, "Test sound plays one tone and changes no order");

  // Accept with a chosen ready time.
  await card(page, "111111").locator(".staff-prep-select").selectOption("30");
  await card(page, "111111").locator(".staff-act").click();
  await page.waitForFunction(() => !document.querySelector(".staff-order.is-placed .staff-code")?.textContent.includes("111111"));
  const acc = calls.find((c) => c[0] === "act" && c[1].p_order === "a1"), rb = calls.find((c) => c[0] === "ready_by");
  ok(acc && acc[1].p_action === "accept" && rb && rb[1].p_order === "a1" && rb[1].p_minutes === 30, "Accept accepts, then promises the chosen 30 minutes");
  ok(/Accept · ready in 20 min/.test(await card(page, "222222").locator(".staff-act").textContent()), "the Accept button names the ready time it will promise");

  // Pause and resume.
  ok(await page.locator(".staff-service button").count() === 2 && await page.locator("#staffPauseOpen").count() === 1 && await page.locator(".staff-sheet").count() === 0,
    "concept: the status line holds one Pause button (sound moved to the chips); the choices stay hidden until asked");
  await page.click("#staffPauseOpen");
  ok(await page.locator(".staff-sheet .staff-pause").count() === 4 && /until \d/.test(await page.locator(".staff-sheet .staff-pause[data-pause='15'] small").textContent()), "Pause opens a sheet with four durations, each with its end time");
  await page.keyboard.press("Escape");
  ok(await page.locator(".staff-sheet").count() === 0, "Escape closes the sheet without pausing");
  await page.click("#staffPauseOpen");
  await page.click(".staff-reason[data-reason='rBusy']");
  await page.click(".staff-sheet .staff-pause[data-pause='30']");
  await page.waitForFunction(() => /Paused · \d+ min left/.test(document.querySelector(".staff-service-state")?.textContent || ""));
  ok(calls.some((c) => c[0] === "pause" && c[1].p_minutes === 30 && c[1].p_branch_slug === "ottawa" && c[1].p_reason === "Too busy"), "Pause 30 min with Too busy pauses this branch for 30 minutes, with the reason");
  ok(await page.locator(".staff-sheet").count() === 0 && /until \d.* · Too busy/.test(await page.locator(".staff-service-sub").textContent()), "the sheet closes and the line shows the end time and the reason; the countdown leads");
  ok(await page.locator(".staff-service.is-paused").count() === 1 && await page.locator(".staff-pause[data-pause='0']").count() === 1, "while paused the screen says so and offers Resume");
  await page.click(".staff-pause[data-pause='0']");
  await page.waitForFunction(() => /Taking orders/.test(document.querySelector(".staff-service-state")?.textContent || ""));
  ok(calls.some((c) => c[0] === "pause" && c[1].p_minutes === 0), "Resume reopens orders");
  await page.click("#staffPauseOpen"); await page.click(".staff-sheet .staff-pause[data-pause='day']");
  await page.waitForTimeout(300);
  const day = calls.filter((c) => c[0] === "pause").pop()[1].p_minutes;
  ok(day >= 1 && day <= 1440, `Rest of today pauses until midnight in Toronto (${day} min)`);
  await page.close(); }

{ // Request #41 concept (owner-approved 2026-12-04): Needs acceptance and In production; on a phone they stack.
  const { page } = await open();
  ok(await page.locator(".staff-seg, .staff-stage-chip").count() === 0 && await page.locator(".staff-bar, .staff-pause-group").count() === 0, "phone: no switch hides a group; no Refresh bar, no row of pause buttons");
  ok(await page.locator('.staff-col[data-col="new"]:visible .staff-order').count() === 2 && await page.locator('.staff-col[data-col="cooking"]:visible .staff-order').count() === 2, "phone: both groups are on screen at once, two orders each");
  ok(/Needs acceptance/.test(await page.locator('.staff-col[data-col="new"] h2').textContent()) && /In production/.test(await page.locator('.staff-col[data-col="cooking"] h2').textContent()), "the groups are named as in the concept");
  ok((await page.locator('.staff-col[data-col="new"] .staff-code').allTextContents()).join(",") === "111111,222222", "Needs acceptance keeps the oldest first (stable, by placed time)");
  ok((await card(page, "444444").getAttribute("class")).includes("is-overdue"), "an order past its ready time is marked overdue (red edge)");
  await page.close();
  const d = await open({ width: 1280 });
  ok(await d.page.locator('.staff-col[data-col="new"]:visible').count() === 1 && await d.page.locator('.staff-col[data-col="cooking"]:visible').count() === 1 && await d.page.evaluate(() => { const a = document.querySelector('.staff-col[data-col="new"]').getBoundingClientRect(), b = document.querySelector('.staff-col[data-col="cooking"]').getBoundingClientRect(); return Math.abs(a.top - b.top) < 2 && b.left > a.right; }), "desktop: the two groups side by side");
  // Measure both after the sheet is open and the layout has settled (fonts, header repaint), so a late reflow above
  // the button cannot make the check flaky; on failure print the boxes so CI shows why.
  await d.page.evaluate(() => document.fonts && document.fonts.ready);
  await d.page.click("#staffPauseOpen"); await d.page.waitForSelector(".staff-sheet");
  await d.page.waitForTimeout(150);
  const [btn, box] = await d.page.evaluate(() => [document.querySelector("#staffPauseOpen"), document.querySelector(".staff-sheet")].map((el) => { const r = el && el.getBoundingClientRect(); return r && { x: r.x, y: r.y, width: r.width, height: r.height }; }));
  ok(btn && box && box.width < 400 && box.y >= btn.y + btn.height - 2, "desktop: the pause choices open as a small panel under the button" + (btn && box && !(box.width < 400 && box.y >= btn.y + btn.height - 2) ? " (button " + JSON.stringify(btn) + ", panel " + JSON.stringify(box) + ")" : ""));
  await d.page.close();
  // Owner photos 2026-11-30 19:32/19:35: the 76px rail let "Scheduled 0" and "History" run under the order card.
  for (const w of [900, 1280]) { const r = await open({ width: w });
    for (const v of ["queue", "history"]) {
      await r.page.click('.staff-shell-nav a[data-staff-view="' + v + '"]'); await r.page.waitForTimeout(150);
      const fit = await r.page.evaluate(() => { const c = document.querySelector(".staff-shell-content").getBoundingClientRect();
        const apart = (a) => a.right <= c.left + 0.5 || a.bottom <= c.top + 0.5;
        return [...document.querySelectorAll(".staff-shell-nav a, .staff-shell-nav a *")].every((x) => apart(x.getBoundingClientRect()) && x.scrollWidth <= x.clientWidth + 1); });
      if (process.env.RAIL_SHOT) await r.page.screenshot({ path: "/tmp/kitchen-" + w + "-" + v + ".png" });
      ok(fit, w + " " + v + ": the left rail fits its labels and counts; nothing runs under the content");
    }
    if (w >= 1000) ok(await r.page.evaluate(() => { const n = document.querySelector(".staff-shell-nav").getBoundingClientRect(), t = document.querySelector(".staff-topline").getBoundingClientRect(), b = document.querySelector("#staffRoot").getBoundingClientRect();
      return n.top < t.bottom && n.bottom > t.top && n.left >= t.right && b.width > 1180; }), w + ": desktop concept: the tabs sit on the top line beside the status, and the screen uses the full width");
    await r.page.close(); }
  const e = await open({ empty: true });
  ok(/All caught up/.test(await e.page.locator(".staff-empty").textContent()) && await e.page.locator(".staff-seg").count() === 0, "empty queue: a calm message, no switch");
  await e.page.close(); }

{ // 0029 partial availability (concept docs/design-concepts/2026-11-30-partial-availability.png).
  const { page, calls } = await open({ partial: true });
  ok(calls.some((c) => c[0] === "settle" && c[1].p_branch_slug === "ottawa"), "each load first settles the proposals whose 10 minutes have passed");
  ok(await card(page, "555555").locator(".staff-partial-link").count() === 1, "a new order with several items offers the small “Something is out of stock?” link");
  ok(await card(page, "666666").locator(".staff-partial-link").count() === 0, "a one-item order does not (Reject covers it)");
  await card(page, "555555").locator(".staff-partial-link").click();
  ok(await card(page, "555555").locator(".staff-pick-item").count() === 3 && await card(page, "555555").locator(".staff-partial-send").isDisabled(), "the card lists its items to tap; Ask the customer waits for a choice");
  await card(page, "555555").locator(".staff-pick-item[data-item='i2']").click();
  ok(/\$5\.10/.test(await card(page, "555555").locator(".staff-pick-sum").textContent()), "marking the Chai shows the refund with tax: $5.10 (same as the SQL suite)");
  ok(/−\$4\.51/.test(await card(page, "555555").locator(".staff-pick-item[data-item='i2']").textContent()), "the marked item shows its own price struck off");
  for (const id of ["i1", "i3"]) await card(page, "555555").locator(`.staff-pick-item[data-item='${id}']`).click();
  ok(await card(page, "555555").locator(".staff-partial-send").isDisabled() && /use Reject/.test(await card(page, "555555").textContent()), "marking everything says to reject instead and cannot be sent");
  for (const id of ["i1", "i3"]) await card(page, "555555").locator(`.staff-pick-item[data-item='${id}']`).click();
  await card(page, "555555").locator(".staff-partial-send").click();
  await page.waitForSelector(".staff-order.is-awaiting");
  const pr = calls.find((c) => c[0] === "propose");
  ok(pr && pr[1].p_order === "p1" && JSON.stringify(pr[1].p_item_ids) === '["i2"]' && pr[1].p_prep_minutes === 20, "Ask the customer sends the order, the marked item and the ready-in time");
  const aw = card(page, "555555");
  ok(/Waiting for customer · (9|10) min left/.test(await aw.locator(".staff-age").textContent()) && await aw.locator(".staff-act").count() === 0, "the card turns into the amber waiting state with a countdown and no buttons");
  ok(/Without: 1× Adeni Chai · \$5\.10 back if they continue/.test(await aw.locator(".staff-awaiting-line").textContent()), "it names the missing item and the refund, as in the concept");
  ok(/call them/.test(await aw.textContent()) && await aw.locator(".staff-items").count() === 0, "for a guest it says to call them; the full item list is folded away while waiting");
  ok(!(await page.locator(".staff-alarm").textContent().catch(() => "")).includes("555555"), "an order waiting on its customer does not ring the alarm");
  await page.close(); }

{ // A server without 0029: no link, the queue loads as before.
  const { page } = await open();
  ok(await page.locator(".staff-partial-link").count() === 0, "without 0029 (no removal_state column) the link never shows");
  await page.close(); }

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

// Request #8 differences (Muse, 2026-11-30): desktop matches the approved concept.
{ const { page } = await open({ width: 1920 });
  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT });
  const t = await page.locator(".staff-title").boundingBox(), sv = await page.locator(".staff-service").boundingBox();
  ok(t && sv && Math.abs((t.y + t.height / 2) - (sv.y + sv.height / 2)) < 12, "desktop: the title and the status line sit on one row");
  const st = await page.locator(".staff-service-state").boundingBox(), sb = await page.locator(".staff-service-sub").boundingBox();
  ok(st && sb && Math.abs((st.y + st.height / 2) - (sb.y + sb.height / 2)) < 8, "desktop: the status line reads on one line");
  ok(/updated \d+ s ago/.test(await page.locator(".staff-service-sub").textContent()), "the status line says how many seconds ago it updated");
  ok(await page.locator('.staff-shell-nav a').count() === 3 && await page.locator(".staff-upcoming").count() === 0, "Requests #41/#44: the rail holds Queue, Bookings (booking is live) and History; with nothing scheduled there is no upcoming strip");
  await page.close(); }
{ const { page } = await open({ width: 390 });
  ok(!(await page.locator('.staff-shell-nav a[data-staff-view="scheduled"]').isVisible()), "phone: with nothing scheduled the bottom bar has no Scheduled tab (concept)");
  ok(/Live · updated \d+ s ago/.test(await page.locator(".staff-service-sub").textContent()), "phone: the second line reads Live · updated n s ago");
  await page.close(); }

// 0030 (owner, 2026-11-30 16:12): an order past the time the kitchen promised turns Ready by itself.
{ const { page, calls } = await open({ width: 1200, autoReady: true });
  ok(calls.some((c) => c[0] === "settle_ready" && c[1].p_branch_slug === "ottawa"), "each load asks the server to move orders past their ready time to Ready");
  const sr = calls.findIndex((c) => c[0] === "settle_ready");
  ok(sr > calls.findIndex((c) => c[0] === "settle") && sr >= 0, "the ready settle runs after the removal settle, before the list is read");
  ok(await page.locator('.staff-col[data-col="cooking"] .staff-order.is-ready', { hasText: "444444" }).count() === 1, "the order whose ready time passed turns Ready by itself, in In production, with no tap");
  ok(await page.locator('.staff-col[data-col="cooking"] .staff-order.is-accepted', { hasText: "333333" }).count() === 1, "an order whose ready time has not come stays accepted");
  ok(await card(page, "444444").locator("button", { hasText: /hand over/i }).count() === 1, "Hand over stays a tap for the kitchen");
  await page.close(); }
{ const { page, calls } = await open({ old: true });
  ok(calls.some((c) => c[0] === "settle_ready") && await page.locator(".staff-order").count() > 0, "a server without 0030 (404) still shows the queue");
  await page.close(); }

// Request #41 slice (a): cancellations stay visible, the header names who paused, a stale board never looks calm.
{ const { page } = await open({ width: 1280, cancelled: [{ id: "c1", order_code: "898989", user_id: null, fulfilment_status: "cancelled", ready_by: ahead(5), updated_at: ago(2), order_items: [{ quantity: 2, item_name_en_snapshot: "Adeni Chai" }] }] });
  const c = page.locator(".staff-order.is-cancelled", { hasText: "898989" });
  ok(await c.count() === 1 && /Cancelled · do not make/.test(await c.textContent()) && await c.locator("button").count() === 0, "a cancelled order stays on the board, marked, with no action (never silently removed)");
  ok(await page.locator('.staff-col[data-col="cooking"] .staff-order.is-cancelled').count() === 1, "it stays where it was (accepted: In production)");
  ok(/898989 was cancelled — do not make it/.test(await page.locator(".staff-alarm").textContent()), "and the attention strip names it");
  await page.close(); }
{ const { page } = await open({ info: { paused: true, until: ahead(12), reason: "Too busy", paused_at: ago(3), paused_by: "kitchen" } });
  ok(/Paused · 1[12] min left/.test(await page.locator(".staff-service-state").textContent()), "paused: the countdown leads the status line");
  ok(/until \d.*paused by Kitchen at \d.*Too busy/.test(await page.locator(".staff-service-sub").textContent()), "paused: the line says until when, who paused (as a role) and when, and why");
  await page.close(); }
{ const { page, net } = await open({ empty: true });
  ok(/All caught up/.test(await page.locator(".staff-empty").textContent()), "connected and empty: All caught up");
  net.down = true; await page.click("#staffRefresh");
  await page.waitForFunction(() => /Connection lost/.test(document.querySelector(".staff-service-state")?.textContent || ""));
  ok(await page.locator(".staff-service.is-stale").count() === 1 && /Last update .* retrying/.test(await page.locator(".staff-service-sub").textContent()), "connection lost: the status line turns red and says when it last updated");
  ok(!/All caught up/.test(await page.textContent("#staffRoot")) && /may be out of date/.test(await page.textContent("#staffRoot")), "a stale empty board never says All caught up");
  net.down = false; await page.click("#staffRefresh");
  await page.waitForFunction(() => /Taking orders/.test(document.querySelector(".staff-service-state")?.textContent || ""));
  ok(await page.locator(".staff-service.is-stale").count() === 0, "back online: the line is calm again");
  await page.close(); }

await b.close(); srv.close();
if (fails) { console.log(fails + " failing"); process.exit(1); } else console.log("all passed");
