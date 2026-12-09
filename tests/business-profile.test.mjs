import test from "node:test";
import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const allowedFixturePath = (relative) =>
  relative.startsWith("supabase/seed/staging-") || relative.startsWith("tests/");

async function* filesBelow(directory) {
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    if (entry.name === ".git" || entry.name === "node_modules" || entry.name === ".next") continue;
    const absolute = path.join(directory, entry.name);
    if (entry.isDirectory()) yield* filesBelow(absolute);
    else if (entry.isFile()) yield absolute;
  }
}

test("staging business-profile fixture strings stay in staging seeds and tests", async () => {
  const forbidden = ["DEMO RESTAURANT", "TEST ADDRESS", "TEST-ONLY-"];
  const violations = [];
  for await (const absolute of filesBelow(root)) {
    const relative = path.relative(root, absolute).split(path.sep).join("/");
    if (allowedFixturePath(relative)) continue;
    const buffer = await readFile(absolute);
    if (buffer.includes(0)) continue;
    const source = buffer.toString("utf8");
    for (const marker of forbidden) {
      if (source.includes(marker)) violations.push(`${relative}: ${marker}`);
    }
  }
  assert.deepEqual(violations, [], "fixture-only values leaked outside staging seeds/tests");
});

test("only staging seed files and tests may set is_fixture = true", async () => {
  const violations = [];
  const assignment = /\bis_fixture\s*=\s*true\b/i;
  for await (const absolute of filesBelow(root)) {
    const relative = path.relative(root, absolute).split(path.sep).join("/");
    if (allowedFixturePath(relative)) continue;
    const buffer = await readFile(absolute);
    if (buffer.includes(0)) continue;
    const source = buffer.toString("utf8")
      .replace(/--[^\n]*/g, "")
      .replace(/\/\*[\s\S]*?\*\//g, "");
    if (assignment.test(source)) violations.push(relative);
  }
  assert.deepEqual(violations, [], "a non-test file can mark a row as a fixture");
});
