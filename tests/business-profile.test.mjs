import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, existsSync } from "node:fs";
import { join, relative } from "node:path";
import vm from "node:vm";

const root = new URL("../", import.meta.url);
const source = readFileSync(new URL("../business-profile.js", import.meta.url), "utf8");
const appSource = readFileSync(new URL("../script.js", import.meta.url), "utf8");
const pages = ["index.html", "menu.html", "story.html", "reserve.html", "member.html", "404.html"];

test("guest profile adapter parses as valid JavaScript", () => {
  assert.doesNotThrow(() => new vm.Script(source));
});

test("adapter is fetch-only and hands rendering to the page language renderer", () => {\n  assert.match(source, /AZAL_PROFILE_READY/);\n  assert.doesNotMatch(source, /function render|\.textContent|addEventListener\("click"/);\n  assert.match(appSource, /window\.AZAL_PROFILE_READY=renderBusinessProfile/);\n  assert.match(appSource, /function renderFooterHours/);\n});\n\ntest("guest profile uses only the documented public RPC and menu branch slug", () => {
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

test("staging-only fixture strings cannot enter production source files", () => {
  const forbidden = ["DEMO RESTAURANT", "TEST ADDRESS", "000-000-0000"];
  const textExtensions = new Set([".html", ".js", ".css", ".json", ".md", ".sql", ".txt", ".yml", ".yaml", ".svg", ".xml"]);
  function walk(dir) {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const path = join(dir, entry.name);
      const rel = relative(new URL("../", import.meta.url).pathname, path).replaceAll("\\", "/");
      if (entry.isDirectory()) {
        if (rel === "tests") continue;
        walk(path);
      } else if (textExtensions.has(path.slice(path.lastIndexOf(".")))) {
        if (rel.startsWith("supabase/seed/staging-")) continue;
        const content = readFileSync(path, "utf8");
        for (const value of forbidden) assert.ok(!content.includes(value), rel + " contains staging-only fixture text: " + value);
      }
    }
  }
  walk(new URL("../", import.meta.url).pathname);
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
