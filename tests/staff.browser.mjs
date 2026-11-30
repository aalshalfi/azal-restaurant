// Browser check for the kitchen screen with a FAKE Supabase. Run: node tests/staff.browser.mjs
import { createRequire } from "node:module"; import http from "node:http"; import { readFileSync, existsSync } from "node:fs"; import { join, extname } from "node:path";
import { nullConfig } from "./null-config.mjs";
const require = createRequire(process.env.NODE_PATH ? join(process.env.NODE_PATH, "x") : import.meta.url); const { chromium } = require("playwright");
const root = new URL("..", import.meta.url).pathname; const T = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml" };
const srv = http.createServer((q, r) => { const p = join(root, decodeURIComponent(q.url.split("?")[0])); if (!existsSync(p)) { r.writeHead(404); return r.end(); } r.writeHead(200, { "Content-Type": T[extname(p)] || "application/octet-stream" }); r.end(readFileSync(p)); }).listen(0);
let fails = 0; const ok = (c, m) => { console.log((c ? "ok   " : "FAIL ") + m); if (!c) fails++; };
const b = nullConfig(await chromium.launch()); const port = srv.address().port;
async function open({ staff = true, session = true, scheduled = false, historyOverflow = false, queueOverflow = false, branches = ["ottawa"], width = 390, extra = [] }) {
  const page = await b.newPage({ viewport: { width, height: 844 } });
  const orders = [
    { id: "aaaaaa11-0000-4000-8000-000000000001", order_code: "123456", pickup_slot: "2026-11-26T17:15:00Z", guest_name: "Sara", user_id: null, contact_phone: "+16135550101", customer_note: "Less spice", fulfilment_status: "placed", branch_slug: "ottawa", total_cents: 6325, order_items: [{ quantity: 2, item_name_en_snapshot: "Lamb Mandi", item_name_fr_snapshot: "Mandi d’agneau" }] },
    { id: "bbbbbb22-0000-4000-8000-000000000002", order_code: "654321", pickup_slot: "2026-11-26T17:15:00Z", guest_name: null, user_id: "member-1", customer_note: null, fulfilment_status: "ready", branch_slug: "ottawa", total_cents: 451, order_items: [{ quantity: 1, item_name_en_snapshot: "Adeni Chai", item_name_fr_snapshot: "Thé adéni" }] }
  ];
  // T-24: same six-character code as Sara's order -> collision flag
  if (branches.includes("second")) orders.push({ id:"cccccc33-0000-4000-8000-000000000003", order_code:"300003", pickup_slot:"2026-11-26T18:00:00Z", guest_name:"Second branch", user_id: null, customer_note:null, fulfilment_status:"placed", branch_slug:"second", total_cents:700, order_items:[{quantity:1,item_name_en_snapshot:"Second Branch Dish",item_name_fr_snapshot:"Plat deuxième succursale"}] });
  if (scheduled) orders.push({ id:"dddddd44-0000-4000-8000-000000000004", order_code:"400004", pickup_slot:new Date(Date.now()+3600000).toISOString(), scheduled_for:new Date(Date.now()+3600000).toISOString(), guest_name:"Future pickup", user_id: null, customer_note:null, fulfilment_status:"placed", branch_slug:"ottawa", total_cents:850, order_items:[{quantity:1,item_name_en_snapshot:"Future dish",item_name_fr_snapshot:"Plat futur"}] });
  orders.push(...extra);
  const acts = [], requests = [], summaryCalls = [];
  await page.route("**/supabase-config.js*", (r) => r.fulfill({ contentType: "text/javascript", body: 'window.AZAL_SUPABASE=Object.freeze({url:"https://fake.supabase.co",anonKey:"anon"});' }));
  await page.route("https://fake.supabase.co/**", async (r) => {
    const u = r.request().url();
    if (u.includes("azal_staff_my_branches")) return r.fulfill({ json: branches });
    if (u.includes("azal_staff_can_access")) return r.fulfill({ json: staff });
    if (u.includes("azal_staff_today_summary")) { summaryCalls.push(u); return r.fulfill({ json: { local_date:"2026-11-28", order_count:4, placed_count:1, accepted_count:0, preparing_count:1, ready_count:1, collected_count:1, cancelled_count:0, net_collected_cents:6775 } }); }
    if (u.includes("/rest/v1/orders")) {
      requests.push(u);
      const match = u.match(/[?&]branch_slug=eq\.([^&]+)/);
      const selected = match ? decodeURIComponent(match[1]) : "";
      if (u.includes("fulfilment_status=in.")) {
        const historyUrl = new URL(u);
        if (historyOverflow) {
          const offset = Number(historyUrl.searchParams.get("offset"));
          const limit = Number(historyUrl.searchParams.get("limit"));
          return r.fulfill({ json: Array.from({ length: offset === 10000 ? 1 : limit }, (_, i) => ({
            id: "history-" + (offset + i), order_code: String(100000 + ((offset + i) % 900000)),
            placed_at: new Date().toISOString(), fulfilment_status: "handed_over", branch_slug: "ottawa",
            order_items: [{ quantity: 1, item_name_en_snapshot: "History item", item_name_fr_snapshot: "Article historique" }]
          })) });
        }
        const now = new Date();
        const history = [
          { id:"eeeeee55-0000-4000-8000-000000000005", order_code:"500005", placed_at:new Date(now.getTime()-3600000).toISOString(), fulfilment_status:"handed_over", branch_slug:"ottawa", order_items:[{quantity:1,item_name_en_snapshot:"Completed Mandi",item_name_fr_snapshot:"Mandi terminée"}] },
          { id:"ffffff66-0000-4000-8000-000000000006", order_code:"600006", placed_at:new Date(now.getTime()-7200000).toISOString(), fulfilment_status:"cancelled", branch_slug:"ottawa", order_items:[{quantity:1,item_name_en_snapshot:"Cancelled Chai",item_name_fr_snapshot:"Thé annulé"}] }
        ];
        return r.fulfill({ json: history.filter(o=>!selected||o.branch_slug===selected) });
      }
      if (queueOverflow) {
        const offset = Number(new URL(u).searchParams.get("offset"));
        const limit = Number(new URL(u).searchParams.get("limit"));
        return r.fulfill({ json: Array.from({ length: offset === 10000 ? 1 : limit }, (_, i) => ({
          id: "active-" + (offset + i), order_code: String(100000 + ((offset + i) % 900000)),
          pickup_slot: new Date(Date.now() + 60000).toISOString(), fulfilment_status: "placed",
          branch_slug: selected || "ottawa", order_items: [{ quantity: 1, item_name_en_snapshot: "Active item", item_name_fr_snapshot: "Article actif" }]
        })) });
      }
      return r.fulfill({ json: orders.filter((o) => (!selected || o.branch_slug === selected) && !["handed_over", "cancelled"].includes(o.fulfilment_status)) });
    }
    if (u.includes("staff_update_order")) { const bd = r.request().postDataJSON(); acts.push(bd); const o = orders.find((x) => x.id === bd.p_order); o.fulfilment_status = { accept: "accepted", ready: "ready", hand_over: "handed_over", reject: "cancelled" }[bd.p_action]; return r.fulfill({ json: { order_id: o.id, fulfilment_status: o.fulfilment_status } }); }
    if (u.includes("/auth/v1/")) return r.fulfill({ status: 401, json: {} });
    return r.fulfill({ status: 404, json: {} });
  });
  if (session) await page.addInitScript(() => localStorage.setItem("azal-auth-v1", JSON.stringify({ access_token: "STAFF", refresh_token: "R", expires_at: 4e12, user: { id: "s1", email: "staff@example.invalid" } })));
  await page.goto(`http://localhost:${port}/staff.html`);
  return { page, acts, requests, summaryCalls, orders };
}
{
  const { page, acts, requests, summaryCalls } = await open({});
  await page.waitForSelector(".staff-order");
  ok(await page.locator(".staff-col[data-col='new'] .staff-order").count() === 1 && await page.locator(".staff-col[data-col='ready'] .staff-order").count() === 1, "owner concept 2026-11-30: the two paid orders sit in their columns (New, Ready)");
  ok(await page.locator(".staff-shell-nav a:visible").count() === 2 && /Queue/.test(await page.textContent(".staff-shell-nav")) && /History/.test(await page.textContent(".staff-shell-nav")), "T-28 shows Queue and History, with no dead Availability or Settings destination");
  ok(await page.locator(".staff-stage-chip").count() === 3, "owner concept 2026-11-30: the phone queue has one New / Cooking / Ready switch");
  await page.locator(".staff-stage-chip[data-stage='ready']").click();
  ok(await page.locator("#staffScreen-queue .staff-order:visible").count() === 1 && /654321/.test(await page.locator("#staffScreen-queue .staff-col.is-current").textContent()), "the switch shows the Ready column on a phone");
  await page.locator(".staff-stage-chip[data-stage='new']").click();
  ok(summaryCalls.length===0, "Queue does not poll or fetch the History-only T-26 summary");
  await page.locator(".staff-shell-nav a[href='#history']").click();
  await page.waitForFunction(()=>/\$67\.75/.test(document.querySelector("#staffScreen-history")?.textContent||""));
  ok(/Today's summary/.test(await page.textContent("#staffScreen-history")) && /\$67\.75/.test(await page.textContent("#staffScreen-history")) && await page.locator("#staffCopySummary").count() === 1, "History shows T-26 net collected total and manual-copy action");
  await page.waitForFunction(()=>document.querySelectorAll("#staffScreen-history .staff-history-order").length===2);
  ok(/Completed Mandi/.test(await page.textContent("#staffScreen-history"))&&/Cancelled Chai/.test(await page.textContent("#staffScreen-history"))&&/Handed over/.test(await page.textContent("#staffScreen-history"))&&/Cancelled/.test(await page.textContent("#staffScreen-history")), "History lists today's completed and cancelled branch tickets");
  ok(!/Sara|Future pickup|contact_phone/.test(await page.textContent("#staffScreen-history")), "History omits guest identity and contact details");
  ok(summaryCalls.length===1&&requests.some(u=>u.includes("fulfilment_status=in.")&&u.includes("placed_at=gte.")&&u.includes("placed_at=lt.")), "History loads its summary and Toronto-day terminal orders only on entry");
  ok((await page.locator("#staffScreen-history .staff-history-order .staff-code").allTextContents()).map(t=>t.trim()).sort().join(",") === "500005,600006", "T-24: every History ticket shows its own persisted pickup code, never an empty chip");
  ok(!/HST|Tax|TVH|ضريبة/.test(await page.textContent("#staffScreen-history")), "Staff summary contains no tax breakdown");
  await page.locator(".staff-shell-nav a[href='#queue']").click();
  ok(/^123456$/.test((await page.textContent(".staff-order.is-placed .staff-code")).trim()) && /Less spice/.test(await page.textContent(".staff-order.is-placed")), "the persisted numeric code and the kitchen note are shown");
  ok(!/Sara|Moon|Rose|🌙/.test(await page.textContent(".staff-order.is-placed")) && await page.locator(".staff-sigil").count() === 0 && (await page.textContent(".staff-order.is-placed .staff-who")).trim() === "Guest", "T-24: no sigil and no personal name; the guest ticket carries a neutral Guest label");
  ok((await page.textContent(".staff-order.is-ready .staff-who")).trim() === "Member", "a signed-in member's ticket says Member, still with no personal name");
  ok(await page.locator(".staff-order.is-placed .staff-phone").getAttribute("href") === "tel:+16135550101" && await page.locator(".staff-order.is-placed .staff-phone").isVisible(), "T-02/T-24: guest name is omitted while the required customer call link remains");
  // "بـ" is a proclitic: joined to the number with a space it is read as an orphan letter.
  // The label must stand alone before the number, so assert the whole aria-label, not a substring.
  await page.evaluate(() => { document.documentElement.lang = "ar"; document.documentElement.dir = "rtl"; });
  await page.waitForFunction(() => /\u0627\u062a\u0635\u0644/.test(document.querySelector(".staff-order.is-placed .staff-phone")?.getAttribute("aria-label") || ""));
  ok(await page.locator(".staff-order.is-placed .staff-phone").getAttribute("aria-label") === "اتصل على +16135550101", "the Arabic call label stands alone before the number, with no dangling connector");
  await page.evaluate(() => { document.documentElement.lang = "en"; document.documentElement.dir = "ltr"; });
  await page.click(".staff-order.is-placed .staff-act"); await page.waitForFunction(() => /Ready/.test(document.querySelector(".staff-order.is-accepted .staff-act")?.textContent || ""));
  await page.click(".staff-stage-chip[data-stage='cooking']"); // on a phone the accepted order moved to the Cooking column
  await page.click(".staff-order.is-accepted .staff-act"); await page.waitForFunction(() => document.querySelectorAll(".staff-order.is-ready").length === 2);
  await page.click(".staff-stage-chip[data-stage='ready']");
  await page.click(".staff-order.is-ready >> nth=0 >> .staff-act"); await page.waitForFunction(() => document.querySelectorAll(".staff-order").length === 1);
  ok(JSON.stringify(acts.map((a) => a.p_action)) === '["accept","ready","hand_over"]', "Accept -> Ready -> Hand over, each through staff_update_order");
  await page.screenshot({ path: process.env.SHOT || "/tmp/staff.png" });
  await page.close();
}
{ const { page } = await open({ staff: false }); await page.waitForSelector(".staff-note"); ok(/not set up as staff/.test(await page.textContent("#staffRoot")), "non-staff account sees a clear message, no orders"); await page.close(); }
{ const { page } = await open({ session: false }); await page.waitForSelector("a[href='member.html'].button"); ok(true, "signed out: sent to sign-in"); await page.close(); }
{ const { page } = await open({}); await page.waitForSelector(".staff-order"); await page.evaluate(() => { document.documentElement.lang = "ar"; }); await page.waitForTimeout(100);
  ok(/طلبات المطبخ/.test(await page.textContent("#staffRoot")) && /قبول/.test(await page.textContent("#staffRoot")), "Arabic kitchen screen"); await page.close(); }
{ const page = await b.newPage(); await page.goto(`http://localhost:${port}/staff.html`); await page.waitForTimeout(300); ok(/turns on when the site is connected/.test(await page.textContent("#staffRoot")), "inert with null config (demo mode)"); await page.close(); }

{
  const { page, requests } = await open({ branches: ["ottawa","second"] });
  await page.waitForSelector(".staff-order");
  ok(await page.locator("#staffBranch").count() === 1, "named staff with multiple assignments gets a branch selector");
  await page.selectOption("#staffBranch","second");
  await page.waitForFunction(() => /Second Branch Dish/.test(document.querySelector("#staffRoot")?.textContent || ""));
  ok(requests.some(u => u.includes("branch_slug=eq.second")), "branch switch reloads only the selected assigned branch");
  ok(!(await page.textContent("#staffRoot")).includes("Lamb Mandi"), "orders from the previous branch disappear after switching");
  await page.close();
}


{
  const { page } = await open({ scheduled: true });
  await page.waitForSelector(".staff-order");
  ok(await page.locator(".staff-shell-nav a[data-staff-view='scheduled']").count() === 1, "Scheduled destination appears only when a future order exists");
  await page.locator(".staff-shell-nav a[href='#scheduled']").click();
  ok(/Future dish/.test(await page.textContent("#staffScreen-scheduled")), "Scheduled screen owns future pickup tickets");
  await page.close();
}

{ // 0028 / owner 2026-11-30: ASAP orders go to the Queue; only a time the customer chose goes to Scheduled.
  const now = Date.now(), iso = (ms) => new Date(now + ms).toISOString();
  const mk = (id, code, name, extraCols) => Object.assign({ id, order_code: code, guest_name: null, user_id: null, customer_note: null, fulfilment_status: "placed", branch_slug: "ottawa", total_cents: 900, order_items: [{ quantity: 1, item_name_en_snapshot: name, item_name_fr_snapshot: name }] }, extraCols);
  const { page } = await open({ extra: [
    mk("eeeeee55-0000-4000-8000-000000000005", "500005", "Asap dish", { placed_at: iso(-60000), scheduled_for: iso(24 * 60000), pickup_slot: iso(30 * 60000), asap: true }),
    mk("ffffff66-0000-4000-8000-000000000006", "600006", "Chosen dish", { placed_at: iso(-60000), scheduled_for: iso(90 * 60000), pickup_slot: iso(90 * 60000), asap: false }),
    mk("abcdef77-0000-4000-8000-000000000007", "700007", "Unflagged asap dish", { placed_at: iso(-60000), scheduled_for: iso(20 * 60000), pickup_slot: iso(30 * 60000) }),
    mk("abcdef88-0000-4000-8000-000000000008", "800008", "Late asap dish", { placed_at: iso(-60000), scheduled_for: iso(120 * 60000), pickup_slot: iso(120 * 60000), asap: true })
  ] });
  await page.waitForSelector(".staff-order");
  const queue = await page.textContent("#staffScreen-queue");
  ok(/Asap dish/.test(queue) && /Late asap dish/.test(queue), "an ASAP order is in the Queue at once, even when its ready time is far ahead (asap flag)");
  ok(/Unflagged asap dish/.test(queue), "without the asap flag, an order due about 20 minutes after it was placed is treated as ASAP");
  ok(!/Chosen dish/.test(queue), "an order for a time the customer chose is not in the Queue");
  ok(/Scheduled\s*1/.test(await page.textContent(".staff-shell-nav")), "Scheduled counts only the chosen-time order");
  await page.locator(".staff-shell-nav a[href='#scheduled']").click();
  ok(/Chosen dish/.test(await page.textContent("#staffScreen-scheduled")) && !/Asap dish/.test(await page.textContent("#staffScreen-scheduled")), "Scheduled holds the chosen-time order only");
  await page.close();
}

{ // Owner 2026-11-30: once accepted, the kitchen has committed; Reject exists only on a new order.
  const { page, acts } = await open({ extra: [{ id: "acacac99-0000-4000-8000-000000000009", order_code: "900009", pickup_slot: "2026-11-26T17:30:00Z", guest_name: null, user_id: "member-2", customer_note: null, fulfilment_status: "accepted", branch_slug: "ottawa", total_cents: 1200, order_items: [{ quantity: 1, item_name_en_snapshot: "Accepted dish", item_name_fr_snapshot: "Plat accepté" }] }] });
  await page.waitForSelector(".staff-order");
  ok(await page.locator(".staff-order.is-placed .staff-reject").count() === 1, "a new order offers Reject");
  ok(await page.locator(".staff-order.is-accepted .staff-reject").count() === 0 && await page.locator(".staff-order.is-ready .staff-reject").count() === 0, "an accepted or ready order offers no Reject");
  ok(await page.locator(".staff-order.is-accepted .staff-act").count() === 1, "an accepted order still offers its next step");
  await page.locator(".staff-order.is-placed .staff-act").click();
  await page.waitForFunction(() => !document.querySelector(".staff-order.is-placed"));
  ok(acts.some(a => a.p_action === "accept") && await page.locator(".staff-reject").count() === 0, "after Accept, Reject disappears from that order");
  await page.close();
}

{ // Owner 2026-11-30 (screenshot): the kitchen screen is a work tool; no public footer, and the bottom bar covers nothing.
  for (const width of [320, 390]) {
    const { page } = await open({ width });
    await page.waitForSelector(".staff-order");
    ok(await page.locator("footer.footer, .photo-credits, .footer-logo").count() === 0, `no public footer, logo block or photo credits on the kitchen screen at ${width}px`);
    await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight));
    const covered = await page.evaluate(() => {
      const bar = document.querySelector(".staff-shell-nav").getBoundingClientRect();
      const last = [...document.querySelectorAll("#staffRoot .staff-order, #staffRoot .staff-note")].filter(e => e.offsetParent).pop();
      return last ? last.getBoundingClientRect().bottom > bar.top + 1 : true;
    });
    ok(!covered, `the bottom view bar covers no order at ${width}px`);
    await page.close();
  }
}

{ // T-28 / Copilot-3: no customer shopping chrome; account + Sign out live in the header, never in the main content
  for (const [label, opts] of [["queue", {}], ["not staff", { staff: false }]]) {
    const { page } = await open(opts); await page.waitForSelector(label === "queue" ? ".staff-order" : "#staffRoot .staff-note + *, #staffRoot .staff-note"); await page.waitForTimeout(200);
    ok(await page.locator("#cartOpen, .cart-open, #cartDrawer, #cartBackdrop, #checkoutModal, #cartCount, .nav, .menu-toggle, header.site-header a[href], .majlis-quick").count() === 0, `T-28 ${label}: no cart, checkout or customer navigation anywhere on the kitchen surface`);
    ok(await page.locator("main #staffSignOut, main .staff-profile").count() === 0 && await page.locator("header.site-header .staff-profile").count() === 1, `T-28 ${label}: the profile control is in the header, with no copy in main`);
    await page.close();
  }
  const { page } = await open({}); await page.waitForSelector(".staff-order");
  const summary = page.locator("header .staff-profile > summary");
  ok(await page.locator("#staffSignOut").isVisible() === false && /staff@example\.invalid/.test(await summary.getAttribute("aria-label")), "T-28: Sign out stays behind the header profile until it is opened");
  await summary.click(); await page.evaluate(() => { document.documentElement.setAttribute("lang", "en"); }); await page.waitForTimeout(400); // observer-driven repaint, as a poll's would be
  ok(await page.locator("header .staff-profile").evaluate((d) => d.open) && await page.locator("#staffSignOut").isVisible(), "T-28: an open profile survives a queue refresh");
  await page.keyboard.press("Escape");
  ok(!(await page.locator("header .staff-profile").evaluate((d) => d.open)) , "T-28: Escape closes the profile");
  await page.click("[data-lang-quick]"); await page.waitForTimeout(300);
  ok(/Connecté/.test(await summary.getAttribute("aria-label")) && /Commandes cuisine/.test(await page.textContent("#staffRoot")), "T-28: the header language control switches the kitchen to French and the profile follows");
  await page.click("[data-lang-quick]"); await page.waitForTimeout(300);
  await summary.click();
  ok(/مسجّل/.test(await page.textContent(".staff-profile-panel")) && /تسجيل الخروج/.test(await page.textContent("#staffSignOut")) && await page.evaluate(() => { const r = document.querySelector(".staff-profile-panel").getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth; }), "T-28: Arabic profile panel is labelled and fully on screen");
  await page.close();
}


{ const { page, acts } = await open({}); await page.waitForSelector(".staff-order");
  await page.locator(".staff-order.is-placed .staff-reject").click();
  await page.locator(".staff-reject-form textarea").fill("   "); await page.locator(".staff-reject-form button[type=submit]").click();
  ok(acts.length === 0 && /Enter a reason/.test(await page.textContent("#staffRoot")), "blank rejection reason is blocked");
  ok(/does not refund the payment/.test(await page.textContent(".staff-reject-form")) && await page.locator(".staff-reject-guest").count() === 1, "T-06: reject explains no automatic refund and warns for guest orders");
  await page.locator(".staff-reject-form textarea").fill("  Sold out  "); await page.locator(".staff-reject-form button[type=submit]").click();
  await page.waitForFunction(() => document.querySelectorAll(".staff-order").length === 1);
  ok(acts.length === 1 && acts[0].p_action === "reject" && acts[0].p_reason === "Sold out", "confirmed rejection sends trimmed reason and removes ticket"); await page.close(); }
{ const { page, orders } = await open({}); await page.waitForSelector(".staff-order");
  await page.locator(".staff-order.is-placed .staff-reject").click();
  ok(await page.locator(".staff-order.is-ready .staff-act").isDisabled(), "other ticket actions cannot conflict with an open rejection");
  orders[0].fulfilment_status = "handed_over"; await page.locator("#staffRefresh").click(); await page.waitForFunction(() => document.querySelectorAll(".staff-order").length === 1);
  ok(await page.locator(".staff-order.is-ready .staff-act").isEnabled() && await page.locator(".staff-reject-form").count() === 0, "refresh clears rejection state when another staff member closes the ticket");
  await page.close(); }
for (const width of [320, 390, 1280]) for (const language of ["en", "fr", "ar"]) {
  const { page } = await open({ width }); await page.waitForSelector(".staff-order");
  await page.evaluate((l) => { document.documentElement.lang = l; document.documentElement.dir = l === "ar" ? "rtl" : "ltr"; }, language);
  const guestLabel = { en: "Guest", fr: "Invité", ar: "ضيف" }[language];
  ok(await page.locator(".staff-order.is-placed .staff-who").textContent() === guestLabel && !/Sara/.test(await page.textContent(".staff-order.is-placed")), `T-24: ${language} guest ticket uses a neutral label and never exposes the personal name`);
  await page.locator(".staff-order.is-placed .staff-reject").click();
  await page.locator(".staff-reject-form textarea").fill("draft reason");
  const fits = await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
  await page.evaluate(() => { document.documentElement.lang = document.documentElement.lang === "en" ? "fr" : "en"; });
  ok(fits && await page.locator(".staff-reject-form textarea").inputValue() === "draft reason" && await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `reject form preserves draft without overflow at ${width}px ${language}`);
  // The History screen carries the widest content in the shell: the summary grid, the pre-wrapped
  // copy box and the ticket header's large code beside a status and a time. 320px is the narrowest
  // phone AZAL's staff are likely to hold, and RTL changes which edge overflows, so check all three
  // languages and not only the queue.
  await page.locator(".staff-shell-nav a[href='#history']").click();
  await page.waitForFunction(() => document.querySelectorAll("#staffScreen-history .staff-history-order").length === 2);
  const historyFits = await page.evaluate(() => {
    const doc = document.documentElement.scrollWidth <= innerWidth;
    const within = (el) => el.scrollWidth <= Math.ceil(el.getBoundingClientRect().width) + 1;
    const parts = [...document.querySelectorAll("#staffScreen-history .staff-history-order, #staffScreen-history .staff-summary-panel, #staffScreen-history .staff-summary-grid, #staffScreen-history .staff-summary-copy")];
    return { doc, parts: parts.length, overflowing: parts.filter((el) => !within(el)).map((el) => el.className) };
  });
  ok(historyFits.doc && historyFits.parts >= 3 && historyFits.overflowing.length === 0, `History screen and summary fit without horizontal overflow at ${width}px ${language}` + (historyFits.overflowing.length ? ` (overflowing: ${historyFits.overflowing.join(", ")})` : ""));
  await page.close();
}



{
  const { page } = await open({ historyOverflow: true });
  await page.waitForSelector(".staff-order");
  await page.locator(".staff-shell-nav a[href='#history']").click();
  await page.waitForFunction(() => /more than 10,000 terminal orders/.test(document.querySelector("#staffScreen-history")?.textContent || ""));
  ok(/more than 10,000 terminal orders/.test(await page.textContent("#staffScreen-history")), "T-28 overflow is explicitly visible in History; it never presents a partial list as complete");
  await page.close();
}


{
  const { page } = await open({ queueOverflow: true });
  await page.waitForFunction(() => /active queue exceeds 10,000 orders/.test(document.querySelector("#staffRoot")?.textContent || ""));
  ok(/active queue exceeds 10,000 orders/.test(await page.textContent("#staffRoot")), "T-28 active queue overflow is explicitly visible instead of silently omitting orders");
  await page.close();
}

await b.close(); srv.close(); console.log(fails ? `${fails} failed` : "all passed"); process.exit(fails ? 1 : 0);
