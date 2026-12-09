// CONFIG-1b browser verification. Uses a fake Supabase endpoint; never contacts either project.
import { createRequire } from "node:module";
import http from "node:http";
import { readFileSync, existsSync } from "node:fs";
import { join, extname } from "node:path";

const require = createRequire(process.env.NODE_PATH ? join(process.env.NODE_PATH, "x") : import.meta.url);
const { chromium } = require("playwright");
const root = new URL("..", import.meta.url).pathname;
const types = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".woff2": "font/woff2", ".json": "application/json" };
const server = http.createServer((req, res) => {
  const file = join(root, decodeURIComponent(req.url.split("?")[0]));
  if (!existsSync(file)) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { "Content-Type": types[extname(file)] || "application/octet-stream" });
  res.end(readFileSync(file));
}).listen(0);
const browser = await chromium.launch();
let failures = 0;
const check = (condition, message) => { console.log((condition ? "ok   " : "FAIL ") + message); if (!condition) failures++; };
const base = "http://localhost:" + server.address().port;
const profile = {
  display_name: "AZAL Test",
  display_name_fr: "AZAL Essai",
  street_address: "123 Test Street",
  postal_code: "K1A 0B1",
  city: "Ottawa",
  phone_e164: "+16135550123",
  tax_label: "HST",
  tax_rate: 0.13,
  hours: Array.from({ length: 7 }, (_, dow) => ({ dow, opens: dow === 0 || dow === 6 ? "12:00" : "11:00", closes: dow === 6 ? "22:00" : "21:00", closed: false }))
};

async function open(mode, lang = "en") {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  const calls = [];
  await page.addInitScript((value) => localStorage.setItem("azal-language", value), lang);
  await page.route("**/supabase-config.js*", (route) => route.fulfill({
    contentType: "text/javascript",
    body: 'window.AZAL_SUPABASE=Object.freeze({url:"https://profile.test",anonKey:"anon-test"});'
  }));
  await page.route("https://profile.test/**", async (route) => {
    const url = route.request().url();
    if (!url.endsWith("/rpc/guest_business_profile")) return route.fulfill({ status: 404, json: {} });
    calls.push({ method: route.request().method(), body: route.request().postDataJSON(), headers: route.request().headers() });
    if (mode === "timeout") return new Promise(() => {});
    if (mode === "error") return route.fulfill({ status: 500, json: { message: "test error" } });
    return route.fulfill({ json: mode === "null" ? null : mode === "partial" ? { city: null, phone_e164: null, hours: null, street_address: null } : profile });
  });
  await page.goto(base + "/index.html");
  return { page, calls };
}

{
  const { page, calls } = await open("success");
  await page.waitForFunction(() => !!window.AZAL_BUSINESS_PROFILE);
  check(calls.length === 1 && calls[0].method === "POST" && calls[0].body.p_branch === "ottawa", "one POST uses the actual menu branch slug");
  check(calls[0].headers.apikey === "anon-test", "RPC uses only the configured publishable key");
  check(await page.locator("#visitAddress").textContent() === "123 Test Street, Ottawa, K1A 0B1", "configured address is rendered from guest fields");
  check(await page.locator("#visitAddress").isVisible(), "configured address is shown");
  check(await page.locator("#visitDirections").getAttribute("href") === "https://www.google.com/maps/dir/?api=1&destination=123%20Test%20Street%2C%20Ottawa%2C%20K1A%200B1", "directions use the exact returned address");
  check(await page.locator("a.phone-link").first().getAttribute("href") === "tel:+16135550123", "phone links use the validated E.164 number");
  check((await page.locator(".footer-info span[data-i18n='hoursWeek']").first().textContent()).includes("Mon"), "weekly hours are rendered from the RPC response");
  check(await page.locator("#heroHours").isVisible() && (await page.locator("#heroHours").textContent()).includes("Hours today"), "home hero hours are sourced from the RPC");
  await page.goto(base + "/menu.html");
  await page.waitForFunction(() => !!window.AZAL_BUSINESS_PROFILE);
  check(await page.locator(".menu-intro").textContent() === "Pickup in Ottawa. Prices in CAD, before tax.", "menu header city comes from the branch profile");
  await page.close();
}

{
  const { page } = await open("success", "fr");
  await page.waitForFunction(() => !!window.AZAL_BUSINESS_PROFILE);
  check((await page.locator(".footer-info span[data-i18n='hoursWeek']").first().textContent()).toLowerCase().includes("lun"), "French footer hours use the same configured schedule");
  await page.goto(base + "/menu.html");
  await page.waitForFunction(() => !!window.AZAL_BUSINESS_PROFILE);
  check((await page.locator(".menu-intro").textContent()).includes("Ottawa") && (await page.locator(".menu-intro").textContent()).startsWith("À emporter"), "French menu header uses the configured city");
  await page.close();
}

for (const mode of ["null", "partial", "error"]) {
  const { page } = await open(mode);
  await page.waitForTimeout(150);
  check(await page.locator("#visitAddress").isHidden(), mode + " profile leaves the address fallback untouched");
  check(await page.locator("a.phone-link").first().getAttribute("href") === "tel:+13439996199", mode + " profile leaves the phone unchanged");
  check(await page.locator(".footer-info span[data-i18n='hoursWeek']").first().textContent() === "Mon–Fri 11:00–21:00 · Sat 12:00–22:00 · Sun 12:00–21:00", mode + " profile leaves existing hours copy unchanged");
  await page.close();
}

{
  const { page } = await open("timeout");
  await page.waitForTimeout(3300);
  check(await page.locator("#visitAddress").isHidden(), "three-second timeout preserves the existing address fallback");
  check(await page.locator("a.phone-link").first().getAttribute("href") === "tel:+13439996199", "three-second timeout preserves the existing phone");
  await page.close();
}

await browser.close();
server.close();
console.log(failures ? failures + " failed" : "all passed");
process.exit(failures ? 1 : 0);
