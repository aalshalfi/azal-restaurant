// Staging/production split (docs/staging.md): where a page is served from decides which Supabase project
// it talks to. A local copy must never reach production; staging must never be the production project.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import vm from "node:vm";

const src = readFileSync(new URL("../supabase-config.js", import.meta.url), "utf8");
const PROD_URL = "https://nrnkhnmlgkjytyryinlj.supabase.co";

function load(location, source = src) {
  const listeners = {};
  const body = { children: [], appendChild(n) { this.children.push(n); } };
  const document = {
    body,
    addEventListener: (type, fn) => { listeners[type] = fn; },
    createElement: () => ({ style: {}, setAttribute() {}, textContent: "" }),
  };
  const win = { location, document };
  vm.runInNewContext(source, { window: win, globalThis: win });
  if (listeners.DOMContentLoaded) listeners.DOMContentLoaded();
  return { cfg: win.AZAL_SUPABASE, env: win.AZAL_ENV, tags: body.children };
}
const withStaging = (url, key = "sb_publishable_staging") =>
  src.replace(/var STAGING = \{\s*url: (null|"[^"]*"),\s*anonKey: (null|"[^"]*")\s*\}/, `var STAGING = { url: "${url}", anonKey: "${key}" }`);

test("the published site talks to production", () => {
  const { cfg, env, tags } = load({ protocol: "https:", hostname: "aalshalfi.github.io" });
  assert.equal(env, "production");
  assert.equal(cfg.url, PROD_URL);
  assert.match(cfg.anonKey, /^sb_publishable_/);
  assert.ok(Object.isFrozen(cfg));
  assert.equal(tags.length, 0, "no staging marker on the live site");
});

const shipped = src.match(/var STAGING = \{\s*url: (null|"[^"]*"),\s*anonKey: (null|"[^"]*")\s*\}/);
const SHIPPED_STAGING = { url: JSON.parse(shipped[1]), anonKey: JSON.parse(shipped[2]) };
const EMPTY = src.replace(/var STAGING = \{\s*url: (null|"[^"]*"),\s*anonKey: (null|"[^"]*")\s*\}/, "var STAGING = { url: null, anonKey: null }");

test("a local copy uses the shipped staging entry, never production", () => {
  for (const location of [{ protocol: "http:", hostname: "localhost" }, { protocol: "file:", hostname: "" }]) {
    const { cfg, env } = load(location);
    assert.equal(env, "staging");
    assert.notEqual(cfg.url, PROD_URL);
    assert.equal(cfg.url, SHIPPED_STAGING.url);
    assert.equal(cfg.anonKey, SHIPPED_STAGING.anonKey);
  }
});

test("a local copy never reaches production, even before staging exists", () => {
  for (const location of [
    { protocol: "http:", hostname: "localhost" },
    { protocol: "http:", hostname: "127.0.0.1" },
    { protocol: "http:", hostname: "[::1]" },
    { protocol: "file:", hostname: "" },
    { protocol: "http:", hostname: "LOCALHOST" },
  ]) {
    const { cfg, env } = load(location, EMPTY);
    assert.equal(env, "staging", JSON.stringify(location));
    assert.notEqual(cfg.url, PROD_URL, JSON.stringify(location));
    assert.equal(cfg.url, null, "inert until the staging project is configured");
    assert.equal(cfg.anonKey, null);
  }
});

test("once configured, a local copy uses staging and is marked as staging", () => {
  const { cfg, env, tags } = load({ protocol: "http:", hostname: "localhost" }, withStaging("https://abcdefghijklmnopqrst.supabase.co"));
  assert.equal(env, "staging");
  assert.equal(cfg.url, "https://abcdefghijklmnopqrst.supabase.co");
  assert.equal(tags.length, 1);
  assert.match(tags[0].textContent, /STAGING/);
});

test("a staging entry that names the production project fails closed to inert", () => {
  const { cfg } = load({ protocol: "http:", hostname: "localhost" }, withStaging(PROD_URL));
  assert.equal(cfg.url, null);
  assert.equal(cfg.anonKey, null);
});

test("the shipped staging entry is empty or a different project, publishable key only", () => {
  const m = src.match(/var STAGING = \{\s*url: (null|"[^"]*"),\s*anonKey: (null|"[^"]*")\s*\}/);
  assert.ok(m, "STAGING block keeps its shape");
  if (m[1] !== "null") {
    assert.match(m[1], /^"https:\/\/[a-z0-9]{20}\.supabase\.co"$/);
    assert.notEqual(m[1], `"${PROD_URL}"`);
    assert.match(m[2], /^"sb_publishable_[A-Za-z0-9_-]+"$/);
  }
  assert.doesNotMatch(src, /service_role|sb_secret_|eyJ[A-Za-z0-9_-]{20,}/);
});

test("the production manifest lists real migration files, each once", () => {
  const lines = readFileSync(new URL("../supabase/production-applied.txt", import.meta.url), "utf8")
    .split("\n").map((l) => l.trim()).filter((l) => l && !l.startsWith("#"));
  assert.ok(lines.length > 0);
  assert.equal(new Set(lines).size, lines.length, "no duplicates");
  for (const f of lines) assert.ok(existsSync(new URL(`../supabase/migrations/${f}`, import.meta.url)), f);
});

test("the staging workflow is manual, staging-only, guarded and dry-run by default", () => {
  const wf = readFileSync(new URL("../.github/workflows/staging-migrations.yml", import.meta.url), "utf8");
  assert.match(wf, /workflow_dispatch:/);
  assert.doesNotMatch(wf, /^\s*(push|pull_request|schedule):/m, "never automatic");
  assert.match(wf, /environment: staging/);
  assert.match(wf, /assert-not-production\.sh/);
  assert.match(wf, /default: plan/, "a run with no choice only plans");
  // Each workflow_dispatch input states its keys once (GitHub refuses a duplicate "default" at dispatch time).
  const inputs = wf.split(/\n      (?=[a-z_]+:\n)/).slice(1).map((b) => b.split("\npermissions:")[0]);
  for (const b of inputs) for (const k of ["description", "type", "default", "options"]) {
    assert.ok((b.match(new RegExp("^        " + k + ":", "gm")) || []).length <= 1, `input "${b.split(":")[0]}" states ${k} once`);
  }
  assert.match(wf, /action:\n(?:        .*\n)*?        default: plan\n/, "the action input itself defaults to plan");
  assert.doesNotMatch(wf, /PRODUCTION_DB_URL|SUPABASE_ACCESS_TOKEN|nrnkhnmlgkjytyryinlj/, "no production credential");
});
