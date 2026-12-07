// A merge once committed "<<<<<<< HEAD" into styles.css (2026-12-07), which silently dropped CSS rules.
// No tracked text file may carry git conflict markers.
import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
const root = new URL("..", import.meta.url).pathname;
test("no tracked file contains git conflict markers", () => {
  const files = execFileSync("git", ["ls-files"], { cwd: root, encoding: "utf8" }).split("\n")
    .filter(f => /\.(html|js|mjs|css|sql|sh|ya?ml|ts|json|md)$/.test(f));
  const bad = files.filter(f => { let t = ""; try { t = readFileSync(root + f, "utf8"); } catch { return false; }
    return /^(<{7} |>{7} )/m.test(t); });
  assert.deepEqual(bad, []);
});
