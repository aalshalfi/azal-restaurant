// Browser check for table booking with a FAKE Supabase. Run: node tests/reserve.browser.mjs
import { createRequire } from "node:module"; import http from "node:http"; import { readFileSync, existsSync } from "node:fs"; import { join, extname } from "node:path";
import { nullConfig } from "./null-config.mjs";
const require = createRequire(process.env.NODE_PATH ? join(process.env.NODE_PATH, "x") : import.meta.url); const { chromium } = require("playwright");
const root = new URL("..", import.meta.url).pathname; const T = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml" };
const srv = http.createServer((q, r) => { const p = join(root, decodeURIComponent(q.url.split("?")[0])); if (!existsSync(p)) { r.writeHead(404); return r.end(); } r.writeHead(200, { "Content-Type": T[extname(p)] || "application/octet-stream" }); r.end(readFileSync(p)); }).listen(0);
let fails = 0; const ok = (c, m) => { console.log((c ? "ok   " : "FAIL ") + m); if (!c) fails++; };
const b = nullConfig(await chromium.launch()); const port = srv.address().port;
async function open(lang = "en") {
  const page = await b.newPage({ viewport: { width: 390, height: 844 } });
  await page.clock.setFixedTime(new Date("2026-11-26T15:00:00Z"));
  const sent = []; let full = true;
  await page.route("**/supabase-config.js*", (r) => r.fulfill({ contentType: "text/javascript", body: 'window.AZAL_SUPABASE=Object.freeze({url:"https://fake.supabase.co",anonKey:"anon"});' }));
  await page.route("https://fake.supabase.co/**", async (r) => {
    const u = r.request().url(), bd = r.request().postDataJSON(); sent.push({ fn: u.split("/rpc/")[1], bd });
    if (u.endsWith("reservation_availability")) return r.fulfill({ json: bd.p_party > 8 ? [] : [{ starts_at: "2026-11-27T23:00:00Z", seats_left: 20 }, { starts_at: "2026-11-27T23:30:00Z", seats_left: 6 }, { starts_at: "2026-11-28T00:00:00Z", seats_left: 50 }] });
    if (u.endsWith("reserve_table")) { if (full && bd.p_starts_at === "2026-11-27T23:00:00Z") { full = false; return r.fulfill({ status: 400, json: { message: "slot_full" } }); } return r.fulfill({ json: { reservation_id: "r1", code: bd.p_name === "Inject" ? "<img src=x onerror=window.__xss=1>" : "K7PQ2XMA", starts_at: bd.p_starts_at, party_size: bd.p_party, status: "confirmed" } }); }
    if (u.endsWith("cancel_reservation")) return r.fulfill({ json: bd.p_code === "K7PQ2XMA" ? { code: "K7PQ2XMA", status: "cancelled" } : { status: "not_found" } });
    return r.fulfill({ status: 404, json: {} });
  });
  await page.route("**/reservation-config.js*", async (r) => { const body = (await (await r.fetch()).text()).replace(/bookingEnabled: (true|false)/, "bookingEnabled: true").replace(/goLiveAuthorized: (true|false)/, "goLiveAuthorized: true"); r.fulfill({ contentType: "text/javascript", body }); });
  await page.addInitScript((l) => localStorage.setItem("azal-language", l), lang);
  await page.goto(`http://localhost:${port}/reserve.html`);
  await page.waitForSelector(".rs-slot", { state: "attached" });
  return { page, sent };
}
// Collapsed form (owner-approved 2026-12-01): choices live in sheets behind their rows.
const openSheet = async (page, row) => { await page.click(row); await page.waitForSelector("#rsSheetWrap:not([hidden])"); };
const pickSlot = async (page, sel) => { await openSheet(page, "#rsRowTime"); await page.click(sel); await page.waitForFunction(() => document.getElementById("rsSheetWrap").hidden); };
{
  const { page, sent } = await open();
  ok(await page.locator("[data-i18n='reserveNotice']").isHidden(), "'booking is not open' notice hidden when live");
  ok(await page.locator(".reserve-form input, .reserve-form select").count() === 3 && await page.locator("#rsParty[role=radiogroup] .rs-chip").count() === 7 && await page.locator(".rs-row").count() === 3, "three typed fields (name, mobile, email); guests, day and time are three rows that open sheets");
  ok(await page.locator(".reserve-form textarea, .reserve-form [id*=note], .reserve-form [id*=card]").count() === 0, "no note, card or menu field in the form");
  ok(await page.locator(".rs-slot:not([disabled])").count() === 3, "times come from reservation_availability");
  ok(await page.locator(".reserve-banner").isHidden() && await page.locator("h1:visible").count() === 1, "live: one visible h1, the 'opening soon' banner is gone");
  await openSheet(page, "#rsRowDay");
  ok(await page.locator("#rsCalGrid [data-day]").count() === 10, "calendar: the November grid offers the 10 in-window days it shows (Nov 26–30, Dec 1–5); every other day is greyed");
  await page.click("#rsCalNext");
  ok(await page.locator("#rsCalGrid [data-day]").count() === 27, "calendar: the December grid offers its 27 in-window days (Nov 29–30, Dec 1–25), one tap each, no swiping");
  await page.click("#rsCalPrev");
  await page.click('#rsCalGrid [data-day="2026-11-28"]');
  await page.waitForFunction(() => document.getElementById("rsSheetWrap").hidden);
  ok(sent.filter((s) => s.fn === "reservation_availability").at(-1).bd.p_day === "2026-11-28", "tapping a day asks for that day's times");
  ok(/November 28/.test(await page.textContent("#rsRowDayV")), "the day row shows the chosen day");
  await page.waitForSelector(".rs-slot", { state: "attached" });
  await page.click("#rsSubmit");
  ok(/Choose a time/.test(await page.textContent("#rsError")) && !sent.some((s) => s.fn === "reserve_table"), "no time chosen: nothing sent");
  await pickSlot(page, ".rs-slot >> nth=0");
  await page.fill("#rsName", "Sara"); await page.fill("#rsEmail", "sara@example.com"); await page.fill("#rsPhone", "555-0101");
  await page.click("#rsSubmit");
  ok(/mobile number/.test(await page.textContent("#rsError")) && !sent.some((s) => s.fn === "reserve_table"), "short phone refused before sending");
  await page.fill("#rsPhone", "343 555 0101"); await openSheet(page, "#rsRowParty"); await page.click('#rsParty [data-party="4"]'); await page.waitForFunction(() => document.getElementById("rsSheetWrap").hidden); await page.waitForSelector(".rs-slot", { state: "attached" });
  await pickSlot(page, ".rs-slot >> nth=0"); await page.click("#rsSubmit");
  await page.waitForFunction(() => /filled up/.test(document.getElementById("rsError").textContent));
  ok(true, "slot_full shows a clear message and reloads times");
  await page.waitForSelector(".rs-slot", { state: "attached" }); await pickSlot(page, ".rs-slot >> nth=1"); await page.click("#rsSubmit");
  await page.waitForSelector("#reserveDone:not([hidden])");
  const txt = await page.textContent("#reserveDone");
  ok(!/\.\./.test(txt), "no doubled period after p.m."); ok(/See you \w+, Sara\./.test(txt) && /Guests\s*4/.test(txt) && /K7PQ2XMA/.test(txt) && /sara@example\.com/.test(txt), "confirmation: first name, guests, code and email");
  ok(!/email sent|sent to|envoyée/i.test(txt) && /on its way/.test(txt), "no 'email sent' claim before the sender ran; says the confirmation is on its way");
  await page.click("#rsCancelThis");
  ok(await page.evaluate(() => document.getElementById("reserveCancel").open && document.getElementById("rcCode").value === "K7PQ2XMA" && document.getElementById("rcEmail").value === "sara@example.com"), "'Cancel this booking' opens the cancel form filled with the code and email");
  const rq = sent.filter((s) => s.fn === "reserve_table");
  ok(rq.length === 2 && rq[1].bd.p_phone === "+13435550101" && !/note|item|pay|card/.test(JSON.stringify(rq)), "two requests (full, then booked), phone normalised, no food/payment data");
  await page.screenshot({ path: process.env.SHOT || "/tmp/reserve-done.png", fullPage: false });
  await page.fill("#rcCode", "k7pq2xma"); await page.fill("#rcEmail", "sara@example.com"); await page.click("#rcSubmit");
  await page.waitForFunction(() => /cancelled/.test(document.getElementById("rcMsg").textContent));
  ok(true, "cancel with code + email");
  await page.fill("#rcCode", "ZZZZZZZZ"); await page.click("#rcSubmit"); await page.waitForFunction(() => /couldn’t find/.test(document.getElementById("rcMsg").textContent));
  ok(true, "wrong code: 'not found' message (server returns status, not an error)");
  // XSS regression: markup in the email never reaches the server; markup coming back from the server renders as text.
  await page.click("#rsAnother").catch(() => {});
  await page.waitForSelector(".rs-slot", { state: "attached" });
  const before = sent.filter((s) => s.fn === "reserve_table").length;
  await pickSlot(page, ".rs-slot >> nth=2"); await page.fill("#rsName", "Inject"); await page.fill("#rsPhone", "3435550101");
  await page.fill("#rsEmail", "<svg/onload=window.__xss=1>@example.com"); await page.click("#rsSubmit");
  ok(sent.filter((s) => s.fn === "reserve_table").length === before && /check your email/.test(await page.textContent("#rsError")), "markup email refused in the browser, nothing sent");
  await page.fill("#rsEmail", "inject@example.com"); await page.click("#rsSubmit"); await page.waitForSelector("#reserveDone:not([hidden])");
  ok(await page.evaluate(() => !window.__xss && document.querySelectorAll("#reserveDone img, #reserveDone svg").length === 0 && /<img src=x/.test(document.getElementById("reserveDone").textContent)), "server value with markup is shown literally, no element created, no script ran");
  await page.close();
}
{
  const { page } = await open("fr");
  ok(/Combien de personnes\u00a0\?/.test(await page.textContent("#rsPartyLabel")) && /Téléphone mobile/.test(await page.textContent("label[for=rsPhone]")), "French labels with non-breaking spaces");
  await openSheet(page, "#rsRowParty"); await page.click('#rsParty [data-party="more"]'); await page.click('#rsPartyMore [data-party="9"]'); await page.waitForFunction(() => /Aucune table/.test(document.getElementById("rsSlotMsg").textContent));
  ok(true, "no slots: clear FR message");
  await page.close();
}
{ const { page } = await open("ar");
  ok(/كم شخصاً؟/.test(await page.textContent("#rsPartyLabel")) && /رقم الجوال/.test(await page.textContent("label[for=rsPhone]")) && await page.evaluate(() => document.documentElement.dir) === "rtl" && !(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)), "Arabic labels, RTL, no overflow");
  await page.close(); }
{ // shared Supabase config present (sign-in/ordering live) but booking flags false: page stays inert, nothing is called
  const page = await b.newPage(); const calls = [];
  await page.route("**/supabase-config.js*", (r) => r.fulfill({ contentType: "text/javascript", body: 'window.AZAL_SUPABASE=Object.freeze({url:"https://fake.supabase.co",anonKey:"anon"});' }));
  await page.route("https://fake.supabase.co/**", (r) => { calls.push(r.request().url()); r.fulfill({ json: [] }); });
  await page.route("**/reservation-config.js*", async (r) => { const body = (await (await r.fetch()).text()).replace(/bookingEnabled: (true|false)/, "bookingEnabled: false").replace(/goLiveAuthorized: (true|false)/, "goLiveAuthorized: false"); r.fulfill({ contentType: "text/javascript", body }); });
  await page.goto(`http://localhost:${port}/reserve.html`); await page.waitForTimeout(400);
  ok(await page.locator("#reserveForm").count() === 0 && calls.filter((u) => /reserv/.test(u)).length === 0 && await page.locator("[data-i18n='reserveNotice']").isVisible(), "Supabase config on + booking flags false: no form, no booking call, notice stays");
  await page.close();
}
{ const page = await b.newPage(); await page.goto(`http://localhost:${port}/reserve.html`); await page.waitForTimeout(300);
  ok(await page.locator("#reserveForm").count() === 0 && await page.locator("[data-i18n='reserveNotice']").isVisible(), "inert with null config (demo mode): notice stays, no form"); await page.close(); }
for (const [flagOn, flagOff] of [["goLiveAuthorized", "bookingEnabled"], ["bookingEnabled", "goLiveAuthorized"]]) {
  // ChatGPT #32 review: each gate alone must keep the form closed, even with a valid Supabase config
  const page = await b.newPage(); const calls = [];
  await page.route("**/supabase-config.js*", (r) => r.fulfill({ contentType: "text/javascript", body: 'window.AZAL_SUPABASE=Object.freeze({url:"https://fake.supabase.co",anonKey:"anon"});' }));
  await page.route("https://fake.supabase.co/**", (r) => { calls.push(r.request().url()); r.fulfill({ json: [] }); });
  await page.route("**/reservation-config.js*", async (r) => { const body = (await (await r.fetch()).text()).replace(new RegExp(flagOn + ": (true|false)"), flagOn + ": true").replace(new RegExp(flagOff + ": (true|false)"), flagOff + ": false"); r.fulfill({ contentType: "text/javascript", body }); });
  await page.goto(`http://localhost:${port}/reserve.html`); await page.waitForTimeout(400);
  ok(await page.locator("#reserveForm").count() === 0 && calls.length === 0 && await page.locator("[data-i18n='reserveNotice']").isVisible(), `valid Supabase config, ${flagOn}=true but ${flagOff}=false: no form, nothing called`);
  await page.close();
}
{ // ChatGPT #32 UX blocker: a reservation is a table only; the reserve page exposes no food order/cart/checkout path
  const page = await b.newPage({ viewport: { width: 390, height: 844 } }); const errors = []; page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(`http://localhost:${port}/reserve.html`); await page.waitForTimeout(300);
  const found = await page.evaluate(() => ["#cartOpen", "#cartDrawer", "#cartBackdrop", "#checkoutModal", "#checkoutButton", "#placeDemoOrder", ".sticky-cart", ".add-button"].filter((s) => document.querySelector(s)));
  ok(found.length === 0, "reserve page has no cart, drawer, checkout or add-to-order control" + (found.length ? " (found " + found.join(", ") + ")" : ""));
  ok(await page.locator('a[href="menu.html"]').count() > 0, "the menu stays reachable as a plain link");
  await page.evaluate(() => document.getElementById("languageToggle")?.click()); await page.waitForTimeout(200);
  ok(errors.length === 0, "no script errors with the cart markup absent, including a language switch" + (errors.length ? ": " + errors.join(" | ") : ""));
  await page.close();
}
{ // Owner-approved concept (2026-12-01): gaps between bookable times show as full; one button that repeats the choice;
  // the summary card on desktop; no page overflow at 320 (the choices live in sheets, nothing scrolls sideways).
  for (const w of [320, 390, 1440]) {
    const page = await b.newPage({ viewport: { width: w, height: 900 } });
    await page.clock.setFixedTime(new Date("2026-11-26T15:00:00Z"));
    await page.route("**/supabase-config.js*", (r) => r.fulfill({ contentType: "text/javascript", body: 'window.AZAL_SUPABASE=Object.freeze({url:"https://fake.supabase.co",anonKey:"anon"});' }));
    await page.route("https://fake.supabase.co/**", (r) => r.fulfill({ json: [{ starts_at: "2026-11-27T17:00:00Z", seats_left: 9 }, { starts_at: "2026-11-27T18:00:00Z", seats_left: 9 }, { starts_at: "2026-11-27T23:30:00Z", seats_left: 9 }] }));
    await page.route("**/reservation-config.js*", async (r) => { const body = (await (await r.fetch()).text()).replace(/bookingEnabled: (true|false)/, "bookingEnabled: true").replace(/goLiveAuthorized: (true|false)/, "goLiveAuthorized: true"); r.fulfill({ contentType: "text/javascript", body }); });
    await page.goto(`http://localhost:${port}/reserve.html`); await page.waitForSelector(".rs-slot", { state: "attached" });
    const full = await page.locator(".rs-slot.rs-full").count(), groups = await page.locator(".rs-grp").allTextContents();
    if (w === 390) ok(full === 11 && await page.locator(".rs-slot.rs-full >> nth=0").isDisabled() && /full/.test(await page.locator(".rs-slot.rs-full >> nth=0").getAttribute("aria-label")), "a time between two bookable times is shown struck through, disabled, and named 'full'");
    if (w === 390) ok(groups.join("|") === "Lunch|Dinner", "times split into Lunch and Dinner");
    await pickSlot(page, ".rs-slot:not([disabled]) >> nth=2");
    const cta = (await page.locator("#rsSubmit").innerText()).trim();
    if (w < 960) ok(/^Book for 2 · Fri 27, 6:30\sp\.m\.$/.test(cta), `@${w}: the one button repeats the choice ("${cta}")`);
    else ok(cta === "Book the table" && await page.locator(".rs-sum-day").isVisible() && /Friday, November 27/.test(await page.textContent(".rs-sum-day")) && /6:30/.test(await page.textContent("#rsSumTime")), "@1440: summary card shows the day and time; the button says Book the table");
    ok(!(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)), `@${w}: no horizontal page overflow`);
    await page.close();
  }
}
{ // Review of PR #161: the sheet is modal. Tab stays inside, Escape closes from anywhere, the page behind does not scroll.
  const { page } = await open();
  for (const row of ["#rsRowParty", "#rsRowDay", "#rsRowTime"]) {
    await openSheet(page, row);
    let out = 0; for (let i = 0; i < 12; i++) { await page.keyboard.press(i % 3 ? "Tab" : "Shift+Tab"); if (!(await page.evaluate(() => document.getElementById("rsSheetWrap").contains(document.activeElement)))) out++; }
    ok(out === 0, `${row} sheet: Tab and Shift+Tab stay inside the sheet`);
    ok(await page.evaluate(() => getComputedStyle(document.body).overflow) === "hidden", `${row} sheet: the page behind does not scroll`);
    await page.evaluate(() => document.activeElement.blur());
    await page.keyboard.press("Escape");
    ok(await page.evaluate(() => document.getElementById("rsSheetWrap").hidden && getComputedStyle(document.body).overflow !== "hidden"), `${row} sheet: Escape closes it even with focus outside, and scrolling returns`);
  }
  await page.close();
}
await b.close(); srv.close(); console.log(fails ? `${fails} failed` : "all passed"); process.exit(fails ? 1 : 0);
