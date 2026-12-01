// Management redesign (owner-approved concept docs/design-concepts/2026-11-30-admin-{mobile,desktop}.png).
// Fake Supabase. Run: node tests/admin-redesign.browser.mjs
import { createRequire } from "node:module"; import http from "node:http"; import { readFileSync, existsSync } from "node:fs"; import { join, extname } from "node:path";
import { nullConfig } from "./null-config.mjs";
const require = createRequire(process.env.NODE_PATH ? join(process.env.NODE_PATH, "x") : import.meta.url); const { chromium } = require("playwright");
const root = new URL("..", import.meta.url).pathname; const T = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".woff2": "font/woff2" };
const srv = http.createServer((q, r) => { const p = join(root, decodeURIComponent(q.url.split("?")[0])); if (!existsSync(p)) { r.writeHead(404); return r.end(); } r.writeHead(200, { "Content-Type": T[extname(p)] || "application/octet-stream" }); r.end(readFileSync(p)); }).listen(0);
let fails = 0; const ok = (c, m) => { console.log((c ? "ok   " : "FAIL ") + m); if (!c) fails++; };
const br = nullConfig(await chromium.launch()); const base = `http://localhost:${srv.address().port}`;
const now = Date.now(), ago = (m) => new Date(now - m * 60000).toISOString();
const O = (i, code, f, p, t, m) => ({ id: `12345678-1234-1234-1234-12345678901${i}`, order_code: code, branch_slug: "ottawa", fulfilment_status: f, payment_status: p, total_cents: t, placed_at: ago(m), scheduled_for: null, user_id: i % 2 ? "u1" : null, guest_name: i % 2 ? null : "Guest", order_items: [{ quantity: 1, item_name_en_snapshot: "Lamb Mandi" }] });
const ORDERS = [O(0, 463585, "placed", "paid", 2824, 9), Object.assign(O(5, 640021, "placed", "paid", 7177, 4), { removal_state: "pending" }), Object.assign(O(1, 118583, "accepted", "paid", 451, 12), { ready_by: new Date(now + 8 * 60000).toISOString() }), O(2, 292898, "ready", "paid", 6667, 55), O(3, 777123, "handed_over", "paid", 6328, 90), O(4, 555111, "cancelled", "paid", 1899, 140),
  // Owner photo 2026-11-30 18:53: an ASAP order (promised time ahead) sat under Scheduled. asap=true keeps it Active; asap=false with a later time is Scheduled.
  Object.assign(O(6, 367532, "ready", "paid", 451, 3), { scheduled_for: new Date(now + 12 * 60000).toISOString(), asap: true }),
  Object.assign(O(7, 900400, "placed", "paid", 2499, 2), { scheduled_for: new Date(now + 180 * 60000).toISOString(), asap: false })];
const DETAIL = Object.assign({}, ORDERS[4], { user_id: "u1", subtotal_cents: 5900, discount_cents: 300, redeemed_points: 300, tax_rate_bps: 1300, tax_cents: 728, customer_note: null, guest_name: null,
  order_items: [{ id: "i1", quantity: 2, line_total_cents: 4998, item_name_en_snapshot: "Lamb Mandi", order_item_options: [] }, { id: "i2", quantity: 1, line_total_cents: 902, item_name_en_snapshot: "Hummus", order_item_options: [] }],
  order_events: [{ id: 1, event_type: "placed", created_at: ago(90), details: {} }, { id: 2, event_type: "accept", created_at: ago(88), details: {} }, { id: 3, event_type: "ready_by_set", created_at: ago(88), details: { minutes: 20 } }, { id: 4, event_type: "ready", created_at: ago(70), details: {} }, { id: 5, event_type: "hand_over", created_at: ago(67), details: {} }] });
const CUST = Array.from({ length: 6 }, (_, i) => ({ user_id: "u" + i, display_name: ["Amal", "Omar", "Sara", "Yusuf", "Lina", "Hadi"][i], phone: "+1613555010" + i, email: `c${i}@example.invalid`, member_number: 10001 + i, created_at: ago(9000 * (i + 1)), balance: 100 * i, membership_status: "active", joined_at: ago(9000 * (i + 1)) }));
const MENU = { categories: [{ id: "c1", slug: "rice", name_en: "Rice", sort_order: 1, active: true }, { id: "c2", slug: "drinks", name_en: "Drinks", sort_order: 2, active: true }],
  items: [["Lamb Mandi", 2499, "c1", true], ["Fahsa", 1899, "c1", false], ["Chicken Mandi", 2199, "c1", true], ["Adeni Chai", 451, "c2", true]].map(([n, p, c, a], i) => ({ id: `aaaaaaaa-0000-4000-8000-00000000000${i}`, slug: "s" + i, category_id: c, name_en: n, name_fr: n, name_ar: n, description_en: "", description_fr: "", description_ar: "", active: true, on_branch: true, price_cents: p, available: a, sold_out_until: null })) };

let CONTACT = { display_name: "Omar", phone: "+16135550102", email: "omar@example.invalid", member_number: 10002 };
async function open(w, hash = "home") {
  const p = await br.newPage({ viewport: { width: w, height: 860 } }); const urls = []; const errs = []; p.on("pageerror", (e) => errs.push(e.message));
  p.on("request", (q) => urls.push(q.url()));
  await p.route("**/supabase-config.js*", (r) => r.fulfill({ contentType: "text/javascript", body: 'window.AZAL_SUPABASE=Object.freeze({url:"https://fake.supabase.co",anonKey:"anon"});' }));
  await p.route("https://fake.supabase.co/**", (r) => {
    const u = decodeURIComponent(r.request().url()); let body = {}; try { body = r.request().postDataJSON() || {}; } catch {}
    if (u.includes("/rpc/azal_is_admin")) return r.fulfill({ json: true });
    if (u.includes("/rest/v1/user_roles")) return r.fulfill({ json: [{ role: "admin" }] });
    if (u.includes("/rest/v1/staff_branch_access")) return r.fulfill({ json: [] });
    if (u.includes("/rest/v1/branches")) return r.fulfill({ json: [{ slug: "ottawa", name: "Ottawa", orders_paused_until: null }] });
    if (u.includes("/rest/v1/orders") && u.includes("id=eq.")) { const id = u.split("id=eq.")[1].split("&")[0]; const o = ORDERS.find((x) => x.id === id); return r.fulfill({ json: [o.order_code === 777123 ? DETAIL : Object.assign({}, DETAIL, o, { order_events: [] })] }); }
    if (u.includes("/rpc/azal_admin_customer_contact")) return r.fulfill({ json: CONTACT });
    if (u.includes("/rest/v1/orders")) return r.fulfill({ json: ORDERS });
    if (u.includes("/rpc/azal_admin_customer_directory_page")) return r.fulfill({ json: { rows: CUST, total: 6, limit: 50, offset: 0 } });
    if (u.includes("/rpc/azal_sales_report")) return r.fulfill({ json: { role: "admin", totals: { order_count: 14, collected_count: 11, net_collected_cents: 38420 }, rows: [{ period_start: "2026-11-30", branch_slug: "ottawa", order_count: 14, collected_count: 11, net_collected_cents: 38420 }] } });
    if (u.endsWith("/rpc/azal_admin_menu")) return r.fulfill({ json: { branch_slug: body.p_branch_slug || "ottawa", can_edit_names: true, ...MENU } });
    if (u.includes("/rpc/azal_admin_team_list")) return r.fulfill({ json: { branches: [{ slug: "ottawa", name: "Ottawa" }], members: [{ user_id: "m1", email: "orders@example.invalid", name: "Ottawa Orders", roles: ["staff"], branches: ["ottawa"], last_sign_in_at: ago(30) }], invites: [] } });
    if (u.includes("/rpc/azal_admin_audit_recent")) return r.fulfill({ json: [{ id: 1, action: "team_invite_recorded", target_type: "email", target_id: "x@example.invalid", reason: "Kitchen hire", created_at: ago(600), actor_name: "Owner" }] });
    if (u.includes("/rest/v1/memberships")) return r.fulfill({ json: [], headers: { "content-range": "0-5/6", "access-control-expose-headers": "content-range" } });
    if (u.includes("/rest/v1/profiles")) return r.fulfill({ json: [{ id: "u1", display_name: "Owner" }] });
    if (u.includes("/rest/v1/points_ledger")) return r.fulfill({ json: [] });
    return r.fulfill({ status: 404, json: {} });
  });
  await p.addInitScript(() => { localStorage.setItem("azal-language", "en"); localStorage.setItem("azal-auth-v1", JSON.stringify({ access_token: "T", refresh_token: "R", expires_at: 4e12, user: { id: "u1", email: "owner@example.invalid" } })); });
  await p.goto(`${base}/admin.html#${hash}`); await p.waitForSelector("#adminScreen-home .admin-hero-amount", { state: "attached", timeout: 5000 }).catch(() => {});
  await p.waitForTimeout(400);
  return { p, urls, errs };
}
const noScroll = (p) => p.evaluate(() => document.documentElement.scrollWidth <= innerWidth);

{ const { p, errs } = await open(390);
  const hero = await p.locator(".admin-hero").textContent();
  ok(/Collected sales today\s*\$63\.28/.test(hero) && /8 orders today · 1 picked up · 6 Majlis members/.test(hero), "Today: the money first, then orders and members");
  ok(await p.locator(".admin-kitchen-line").isVisible() && /Kitchen taking orders/.test(await p.locator(".admin-kitchen-line").textContent()), "Today: the kitchen line says the kitchen is taking orders, with a link to it");
  const needs = await p.locator("#adminScreen-home .admin-need").allTextContents();
  ok(needs.length === 4 && /Refund due · 555111/.test(needs[0]) && /Refund$/.test(needs[0].trim()), "Needs you: a refund still owed comes first, with its Refund action");
  ok(needs.some((t) => /Waiting for customer · 640021/.test(t)) && needs.some((t) => /New, not accepted · 463585/.test(t)) && needs.some((t) => /Ready, not picked up · 292898/.test(t)), "Needs you: waiting on the customer, a new order nobody accepted, a ready order not collected");
  ok(!needs.some((t) => /118583/.test(t)), "Needs you: an order cooking on time is not an alert");
  ok(await p.locator("#adminSignOut").isHidden() && await p.locator("main .admin-who-bar").count() === 0, "the identity bar no longer opens every screen");
  await p.click("#adminMe");
  ok(await p.locator("#adminSignOut").isVisible() && /owner@example\.invalid/.test(await p.locator(".admin-me-pop").textContent()), "the badge opens who is signed in, with Sign out");
  await p.keyboard.press("Escape");
  ok(await p.locator(".admin-me-pop").isHidden(), "Escape closes the badge panel");
  await p.locator("#adminScreen-home .admin-need", { hasText: "555111" }).click();
  await p.waitForSelector("#adminScreen-orders .admin-order-detail");
  ok(/#orders\/555111$/.test(p.url()) && /Order 555111/.test(await p.locator(".admin-order-detail h2").textContent()), "a Needs-you line opens that order");
  ok(await noScroll(p), "390: no horizontal scroll");
  ok(errs.length === 0, "no script errors: " + errs.join(" | "));
  await p.close(); }

{ const { p, urls } = await open(390, "orders");
  const visible = async () => p.locator("#adminScreen-orders .admin-order-row:visible").evaluateAll((x) => x.map((c) => c.dataset.orderCode));
  ok(JSON.stringify(await visible()) === JSON.stringify(["463585", "640021", "118583", "292898", "367532"]), "Active really hides collected and cancelled orders (they showed in every tab before)");
  ok(/Active\s*5/.test(await p.locator('[data-order-view="active"]').textContent()), "each tab says how many orders it holds");
  ok(/Showing 5 of 5/.test(await p.locator(".admin-order-showing").textContent()), "the count line counts the open tab only, not all 8 orders");
  await p.locator('[data-order-view="scheduled"]').click();
  ok(JSON.stringify(await visible()) === JSON.stringify(["900400"]) && /Showing 1 of 1/.test(await p.locator(".admin-order-showing").textContent()), "Scheduled holds only the order for a later time; the ASAP one stays Active (asap flag, 0028)");
  await p.locator('[data-order-view="active"]').click();
  const row = p.locator('.admin-order-row[data-order-code="118583"]');
  ok(/Cooking · ready/.test(await row.locator(".admin-chip").textContent()) && /\d:\d\d/.test(await row.locator(".admin-row-who").textContent()) && /\$4\.51/.test(await row.locator(".admin-row-amt").textContent()), "one line: code, a status chip, the time and the amount (the list stays contact-blind)");
  ok(/Waiting for customer/.test(await p.locator('.admin-order-row[data-order-code="640021"] .admin-chip').textContent()), "an order waiting on its customer says so");
  ok(await p.locator('#adminScreen-orders form.admin-filter button[type="submit"]').isHidden() && await p.locator("#adminScreen-orders .admin-status").isHidden(), "no Search button and no status menu: the tabs and the live search cover them");
  const before = urls.length;
  await p.fill("#adminScreen-orders .admin-search", "2928"); await p.waitForTimeout(150);
  ok(JSON.stringify(await visible()) === JSON.stringify(["292898"]) && urls.length === before, "search filters as you type, without a new request");
  await p.press("#adminScreen-orders .admin-search", "Enter"); await p.waitForTimeout(200);
  ok(urls.length === before && JSON.stringify(await visible()) === JSON.stringify(["292898"]), "Enter keeps the filter and reloads nothing");
  await p.fill("#adminScreen-orders .admin-search", "");
  await p.locator('[data-order-view="history"]').click();
  await p.locator('.admin-order-row[data-order-code="777123"]').click();
  await p.waitForSelector("#adminScreen-orders .admin-order-detail");
  const d = p.locator("#adminScreen-orders .admin-order-detail");
  const dt = (await d.textContent()).replace(/\s+/g, " ");
  ok(/2× Lamb Mandi\s*\$49\.98/.test(dt) && /Points used \(−300\)\s*−\$3\.00/.test(dt) && /Tax \(13%\)\s*\$7\.28/.test(dt) && /Total paid\s*\$63\.28/.test(dt), "details: items, points, tax and the total paid, as a receipt");
  const tl = await d.locator(".admin-timeline li").allTextContents();
  ok(tl.length === 5 && /Placed/.test(tl[0]) && /Ready time set · 20 min/.test(tl[2]) && /Picked up/.test(tl[4]) && !dt.includes("{"), "timeline in words, never raw codes or JSON");
  ok(await p.evaluate(() => { const r = document.querySelector("#adminScreen-orders .admin-order-detail").getBoundingClientRect(); return Math.abs(r.bottom - innerHeight) < 2 && r.top > 0; }) && await p.locator(".admin-sheet-scrim").isVisible(), "phone: a sheet from the bottom over a dimmed list");
  ok(await p.locator('.admin-order-detail .admin-actions-open').isVisible(), "the order's action stays in the sheet");
  await p.keyboard.press("Escape"); await p.waitForTimeout(200);
  ok(await p.locator("#adminScreen-orders .admin-order-detail").count() === 0 && /#orders\/history$/.test(p.url()), "Escape closes the sheet and returns to History");
  await p.close(); }

{ const { p } = await open(1280, "orders/777123");
  await p.waitForSelector("#adminScreen-orders .admin-order-detail");
  const list = await p.locator('#adminScreen-orders [data-admin-screen-part="orders"]').boundingBox(), det = await p.locator("#adminScreen-orders .admin-order-detail").boundingBox();
  ok(list && det && det.x >= list.x + list.width - 1 && Math.abs(det.y - list.y) < 4, "desktop: the details open beside the list, not instead of it");
  ok(await p.locator('.admin-order-row[data-order-code="777123"]').evaluate((x) => x.classList.contains("is-open")), "desktop: the open order is marked in the list");
  ok(await p.locator("#adminScreen-orders .admin-orders-strip .admin-flow").isVisible() && await p.locator("#adminScreen-orders .admin-needs-strip .admin-need:visible").count() === 3, "desktop: the day's numbers and three Needs-you items stay on top of Orders");
  ok(await p.locator(".admin-order-head").isVisible(), "desktop: the list reads as a table with column names");
  ok(await noScroll(p), "1280: no horizontal scroll");
  await p.close(); }

{ const { p } = await open(390, "menu");
  await p.waitForSelector(".admin-menu-item");
  const sw = p.locator(".admin-menu-item").first().locator(".admin-menu-state");
  ok(JSON.stringify(await sw.allTextContents()) === JSON.stringify(["On", "Sold out", "Off"]) && await sw.nth(1).getAttribute("aria-label") === "Sold out today", "menu: a compact On · Sold out · Off switch beside each dish, full names for screen readers");
  ok(await p.locator(".admin-menu-item .button.admin-menu-edit").count() === 0, "menu: no Edit button under every dish");
  const r = await p.locator(".admin-menu-item").first().boundingBox();
  ok(r && r.height < 90, `menu: one dish is one short line (${Math.round(r && r.height)}px)`);
  await p.locator(".admin-menu-name-btn").first().click();
  ok(await p.locator(".admin-menu-editor").count() === 1, "menu: tapping the dish name opens its editor");
  await p.close(); }

{ const { p } = await open(390, "customers");
  await p.waitForSelector("#adminScreen-customers .admin-record[data-user-id]");
  const r = await p.locator("#adminScreen-customers .admin-record[data-user-id]").first().boundingBox();
  ok(r && r.height < 80, `customers: one short line per customer (${Math.round(r && r.height)}px)`);
  await p.locator("#adminScreen-customers .admin-record[data-user-id]").nth(1).click({ position: { x: 20, y: 20 } });
  ok(/#customers\/u1$/.test(p.url()) && await p.locator(".admin-customer-detail").isVisible(), "customers: the whole line opens that customer");
  await p.close(); }

{ // Desktop concept (docs/design-concepts/2026-11-30-desktop-admin.png): items and the ready time as columns; the details keep their own column.
  const { p } = await open(1440, "orders/777123");
  await p.waitForSelector("#adminScreen-orders .admin-order-detail");
  await p.locator('[data-order-view="active"]').click(); await p.waitForTimeout(100);
  const r = p.locator('.admin-order-row[data-order-code="118583"]');
  ok(/1× Lamb Mandi/.test(await r.locator(".admin-row-items").textContent()) && /\d:\d\d/.test(await r.locator(".admin-row-ready").textContent()), "desktop: each row names its items and its ready time");
  const geo = await p.evaluate(() => { const d = document.querySelector("#adminScreen-orders .admin-order-detail").getBoundingClientRect(); const rows = [...document.querySelectorAll("#adminScreen-orders .admin-order-row:not([hidden])")].map((x) => x.getBoundingClientRect());
    return { w: Math.round(d.width), right: Math.max(...rows.map((x) => x.right)), left: d.left, tall: Math.max(...rows.map((x) => x.height)) }; });
  ok(geo.w >= 400 && geo.right <= geo.left && geo.tall < 64, `desktop: the details are a ${geo.w}px column beside the rows, and no row wraps (${Math.round(geo.tall)}px)`);
  if (process.env.ADMIN_SHOT) await p.screenshot({ path: process.env.ADMIN_SHOT });
  ok(await noScroll(p), "1440: no horizontal scroll");
  await p.close(); }

{ CONTACT = { display_name: null, phone: null, email: "livecheck@example.invalid", member_number: 10064 };
  const { p } = await open(1280, "orders/777123");
  await p.waitForSelector("#adminScreen-orders .admin-detail-who");
  const who = await p.locator("#adminScreen-orders .admin-detail-who").textContent();
  ok(/^Customer: #10064 · livecheck@example\.invalid · /.test(who) && !who.includes("—"), "a member without a name or phone: no dashes for the empty fields (" + who + ")");
  CONTACT = { display_name: "Omar", phone: "+16135550102", email: "omar@example.invalid", member_number: 10002 };
  await p.close(); }

for (const w of [320, 1280]) { const { p } = await open(w);
  ok(await noScroll(p), w + ": Today has no horizontal scroll"); await p.close(); }

await br.close(); srv.close(); console.log(fails ? `${fails} failed` : "all passed"); process.exit(fails ? 1 : 0);
