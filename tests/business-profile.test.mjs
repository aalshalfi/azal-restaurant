import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, existsSync } from "node:fs";

const root = new URL("../", import.meta.url);
const source = readFileSync(new URL("../business-profile.js", import.meta.url), "utf8");
const pages = ["index.html", "menu.html", "story.html", "reserve.html", "member.html", "404.html"];

test("guest profile uses only the documented public RPC and menu branch slug", () => {
  assert.match(source, /\/rest\/v1\/rpc\/guest_business_profile/);
  assert.match(source, /p_branch: branch/);
  assert.match(source, /AZAL_MENU_DOC && root\.AZAL_MENU_DOC\.branch/);
  assert.doesNotMatch(source, /business_profile\?select|azal_admin_business_profile|azal_admin_business_profile_set/);
});

test("guest profile fails closed on null, errors and a three-second timeout", () => {
  assert.match(source, /TIMEOUT_MS = 3000/);
  assert.match(source, /controller\.abort\(\)/);
  assert.match(source, /if \(!data \|\| typeof data !== "object"/);
  assert.match(source, /catch\(function \(\) \{\s*\/\/ Deliberately preserve all existing copy and links/);
});

test("Management-only fields are never copied into the guest page", () => {
  for (const field of ["legal_name", "tax_registration", "is_fixture", "updated_by", "updated_at", "not_configured"]) {
    assert.doesNotMatch(source, new RegExp("\\b" + field + "\\b"));
  }
  assert.match(source, /tax_rate: typeof data\.tax_rate === "number"/);
  assert.match(source, /hours: cleanHours\(data\.hours\)/);
});

test("all public content pages load the profile adapter after their existing page scripts", () => {
  for (const page of pages) {
    const html = readFileSync(new URL("../" + page, import.meta.url), "utf8");
    assert.match(html, /business-profile\.js\?v=20261209-config1b/ , page);
    assert.ok(html.indexOf("business-profile.js") > html.lastIndexOf("<script src=") - 150, page + " profile adapter should be last");
  }
  assert.ok(existsSync(new URL("../business-profile.js", import.meta.url)));
});

test("all root pages use the same release asset version", () => {
  const htmlPages = readdirSync(root).filter((file) => file.endsWith(".html"));
  const versions = new Set();
  for (const page of htmlPages) {
    const html = readFileSync(new URL("../" + page, import.meta.url), "utf8");
    for (const match of html.matchAll(/(?:src|href)="[^"]+\?v=([\w-]+)"/g)) versions.add(match[1]);
  }
  assert.deepEqual([...versions], ["20261209-config1b"]);
});
