// Phase 1b menu manager screen (0024). FAKE Supabase that keeps state like the RPCs do.
// Admin: sees every dish by category, flips Available / Sold out today / Off, edits price and names, retires.
// Manager: own branch only, price + availability, no name fields. EN + AR, 390 and 1280. Run: node tests/admin-menu.browser.mjs
import { createRequire } from "node:module"; import http from "node:http"; import { readFileSync, existsSync } from "node:fs"; import { join, extname } from "node:path";
import { nullConfig } from "./null-config.mjs";
const require = createRequire(process.env.NODE_PATH ? join(process.env.NODE_PATH, "x") : import.meta.url); const { chromium } = require("playwright");
const root = new URL("..", import.meta.url).pathname; const T = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".woff": "font/woff", ".woff2": "font/woff2" };
const srv = http.createServer((q, r) => { const p = join(root, decodeURIComponent(q.url.split("?")[0])); if (!existsSync(p)) { r.writeHead(404); return r.end(); } r.writeHead(200, { "Content-Type": T[extname(p)] || "application/octet-stream" }); r.end(readFileSync(p)); }).listen(0);
let fails = 0; const ok = (c, m) => { console.log((c ? "ok   " : "FAIL ") + m); if (!c) fails++; };
const b = nullConfig(await chromium.launch()); const base = `http://localhost:${srv.address().port}`;
const MANDI = "00000000-0000-4000-8000-0000000000c1", FAHSA = "00000000-0000-4000-8000-0000000000c2", TEA = "00000000-0000-4000-8000-0000000000c3";
function fresh() { return {
  categories: [{ id: "cat-rice", slug: "rice", name_en: "Rice", name_fr: "Riz", name_ar: "الأرز", sort_order: 1, active: true }, { id: "cat-drinks", slug: "drinks", name_en: "Drinks", name_fr: "Boissons", name_ar: "المشروبات", sort_order: 2, active: true }],
  items: [
    { id: MANDI, slug: "lamb-mandi", category_id: "cat-rice", name_en: "Lamb Mandi", name_fr: "Mandi d’agneau", name_ar: "مندي لحم", description_en: "", description_fr: "", description_ar: "", active: true, on_branch: true, price_cents: 2499, available: true, sold_out_until: null },
    { id: FAHSA, slug: "fahsa", category_id: "cat-rice", name_en: "Fahsa", name_fr: "Fahsa", name_ar: "فحسة", description_en: "", description_fr: "", description_ar: "", active: true, on_branch: true, price_cents: 1899, available: false, sold_out_until: null },
    { id: TEA, slug: "adeni-tea", category_id: "cat-drinks", name_en: "Adeni Tea", name_fr: "Thé adéni", name_ar: "شاي عدني", description_en: "", description_fr: "", description_ar: "", active: true, on_branch: true, price_cents: 399, available: true, sold_out_until: null }] }; }

async function open({ role = "admin", lang = "en", w = 1280 } = {}) {
  const p = await b.newPage({ viewport: { width: w, height: 900 } }); const calls = []; const db = fresh(); const errs = []; p.on("pageerror", (e) => errs.push(e.message));
  await p.route("**/supabase-config.js*", (r) => r.fulfill({ contentType: "text/javascript", body: 'window.AZAL_SUPABASE=Object.freeze({url:"https://fake.supabase.co",anonKey:"anon"});' }));
  await p.route("https://fake.supabase.co/**", (r) => {
    const req = r.request(), u = decodeURIComponent(req.url()); let body = null; try { body = req.postDataJSON(); } catch {}
    if (u.includes("azal_admin_menu")) calls.push({ u, body });
    if (u.includes("/rpc/azal_is_admin")) return r.fulfill({ json: role === "admin" });
    if (u.includes("/rest/v1/user_roles")) return r.fulfill({ json: [{ role }] });
    if (u.includes("/rest/v1/staff_branch_access")) return r.fulfill({ json: role === "manager" ? [{ branch_slug: "ottawa" }] : [] });
    if (u.includes("/rest/v1/branches")) return r.fulfill({ json: [{ slug: "kanata", name_en: "Kanata" }, { slug: "ottawa", name_en: "Ottawa" }] });
    if (u.endsWith("/rpc/azal_admin_menu")) return r.fulfill({ json: { branch_slug: body.p_branch_slug, can_edit_names: role === "admin", categories: db.categories, items: db.items } });
    if (u.endsWith("/rpc/azal_admin_menu_set_availability")) { const i = db.items.find((x) => x.id === body.p_item);
      i.available = body.p_state !== "off"; i.sold_out_until = body.p_state === "sold_out_today" ? new Date(Date.now() + 3 * 3600e3).toISOString() : null;
      return r.fulfill({ json: { menu_item_id: i.id, state: body.p_state, available: i.available, sold_out_until: i.sold_out_until } }); }
    if (u.endsWith("/rpc/azal_admin_menu_update_item")) { if (body.p_name_en != null && role !== "admin") return r.fulfill({ status: 403, json: { message: "not_allowed" } });
      const i = db.items.find((x) => x.id === body.p_item); i.price_cents = body.p_price_cents; if (body.p_name_en) i.name_en = body.p_name_en; return r.fulfill({ json: { menu_item_id: i.id, price_cents: i.price_cents, texts_changed: body.p_name_en != null } }); }
    if (u.endsWith("/rpc/azal_admin_menu_set_active")) { const i = db.items.find((x) => x.id === body.p_item); i.active = body.p_active; return r.fulfill({ json: { menu_item_id: i.id, active: i.active } }); }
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
  await p.goto(`${base}/admin.html#menu`);
  await p.waitForSelector(".admin-menu-item", { timeout: 6000 }).catch(() => {});
  return { p, calls, db, errs };
}
const item = (p, id) => p.locator(`.admin-menu-item[data-item="${id}"]`);

{ const { p, calls, db, errs } = await open();
  ok(await p.locator('.admin-shell-link[aria-current="page"]').textContent() === "Menu", "admin: #menu opens the Menu destination");
  ok(await p.locator(".admin-menu-category").allTextContents().then((t) => t.join("|")) === "Rice|Drinks", "dishes grouped by category, in category order");
  ok(await p.locator("#adminMenuBranch option").count() === 2 && calls[0].body.p_branch_slug === "kanata", "admin: branch picker lists every active branch");
  await p.selectOption("#adminMenuBranch", "ottawa"); await p.waitForTimeout(200);
  ok(calls.at(-1).body.p_branch_slug === "ottawa" && /Menu · Ottawa/.test(await p.locator("#adminMenu h2").textContent()), "switching branch reloads that branch's menu");
  ok(await item(p, FAHSA).getAttribute("data-state") === "off" && await item(p, FAHSA).locator('[data-state="off"]').getAttribute("aria-pressed") === "true", "an Off dish shows Off pressed");
  ok(/2 available · 0 sold out · 1 off/.test(await p.locator(".admin-menu-summary").textContent()), "summary counts by state");
  await item(p, MANDI).locator('[data-state="sold_out_today"]').click();
  await p.waitForFunction((id) => document.querySelector(`.admin-menu-item[data-item="${id}"]`)?.dataset.state === "sold_out_today", MANDI, { timeout: 3000 }).catch(() => {});
  ok(calls.some((c) => c.u.endsWith("set_availability") && c.body.p_state === "sold_out_today" && c.body.p_item === MANDI), "Sold out today calls the server with that state");
  ok(/Back on sale/.test(await item(p, MANDI).textContent()), "a sold-out dish says when it comes back");
  ok(/1 available · 1 sold out · 1 off/.test(await p.locator(".admin-menu-summary").textContent()) && /Sold out today 1/.test(await p.locator(".admin-menu-filters").textContent()), "counts follow the change");
  await p.click('.admin-menu-filters [data-filter="sold_out_today"]');
  ok(await p.locator(".admin-menu-item").count() === 1, "filter shows only sold-out dishes");
  await p.click('.admin-menu-filters [data-filter="all"]');
  await item(p, TEA).locator(".admin-menu-edit").click();
  const ed = p.locator(`.admin-menu-editor[data-item="${TEA}"]`);
  ok(await ed.locator('input[name="nameEn"]').count() === 1 && await ed.locator('textarea[name="descEn"]').count() === 1 && await ed.locator('[name="nameFr"],[name="nameAr"],[name="descFr"],[name="descAr"]').count() === 0 && /French and Arabic names guests see stay/.test(await ed.textContent()), "admin: English name and description only; French and Arabic are left as they are");
  await ed.locator('input[name="price"]').fill("4.5"); await ed.locator('input[name="nameEn"]').fill("Aden Tea");
  await ed.locator('button[type="submit"]').click(); await p.waitForTimeout(250);
  const up = calls.find((c) => c.u.endsWith("update_item"));
  ok(up && up.body.p_price_cents === 450 && up.body.p_name_en === "Aden Tea" && up.body.p_branch_slug === "ottawa" && !("p_name_fr" in up.body) && !("p_name_ar" in up.body) && !("p_description_fr" in up.body) && !("p_description_ar" in up.body), "save sends integer cents and the new English name, and never touches French or Arabic");
  ok(/Aden Tea/.test(await item(p, TEA).textContent()) && /\$4\.50/.test(await item(p, TEA).textContent()) && /Saved/.test(await p.locator(".admin-menu-status").textContent()), "the row shows the saved name and price, and says Saved");
  await item(p, TEA).locator(".admin-menu-edit").click();
  await ed.locator('input[name="price"]').fill("12.345"); await ed.locator('button[type="submit"]').click(); await p.waitForTimeout(100);
  ok(/between \$0 and \$1,000/.test(await p.locator(".admin-menu-status").textContent()) && calls.filter((c) => c.u.endsWith("update_item")).length === 1, "a malformed price is refused before anything is sent");
  await ed.locator(".admin-menu-retire").click(); await p.waitForTimeout(250);
  ok(db.items.find((x) => x.id === TEA).active === false && await item(p, TEA).getAttribute("data-state") === "retired", "admin: retire hides the dish from sale and marks it Retired");
  ok(await item(p, TEA).locator(".admin-menu-state").count() === 0, "a retired dish has no availability switch");
  ok(await p.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), "no horizontal scroll at 1280");
  ok(errs.length === 0, "no script errors: " + errs.join(" | "));
  await p.close(); }

{ const { p, calls } = await open({ role: "manager", w: 390 });
  ok(await p.locator('.admin-shell-link[aria-current="page"]').textContent() === "Menu", "manager: Menu is a destination");
  ok(await p.locator("#adminMenuBranch").count() === 0 && calls[0].body.p_branch_slug === "ottawa", "manager: only the assigned branch, no picker");
  await item(p, MANDI).locator(".admin-menu-edit").click();
  ok(await p.locator(".admin-menu-editor input").count() === 1 && /only an admin/.test(await p.locator(".admin-menu-editor").textContent()), "manager: price only; names explained as admin-only");
  ok(await p.locator(".admin-menu-retire").count() === 0, "manager: no retire button");
  const box = await item(p, MANDI).locator('[data-state="sold_out_today"]').boundingBox();
  ok(box && box.height >= 44, "state buttons are at least 44px tall on a phone");
  ok(await p.evaluate(() => document.documentElement.scrollWidth <= 390), "no horizontal scroll at 390");
  await p.close(); }

{ const { p } = await open({ lang: "ar", w: 390 });
  await p.waitForSelector("#adminMenu .admin-menu-filters", { timeout: 5000 }).catch(() => {}); // the counts row (with "Sold out today") appears once the menu loads
  ok(await p.locator('.admin-shell-link[aria-current="page"]').textContent() === "Menu" && /Sold out today/.test(await p.locator("#adminMenu").textContent()) && await p.evaluate(() => document.documentElement.dir === "ltr"), "saved Arabic: the menu manager stays English and left-to-right");
  ok(await p.evaluate(() => document.documentElement.scrollWidth <= 390), "saved Arabic: no horizontal scroll at 390");
  await p.close(); }

await b.close(); srv.close();
if (fails) { console.log(fails + " failing"); process.exit(1); } else console.log("all passed");
