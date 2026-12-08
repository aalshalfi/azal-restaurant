// Request #28: the release gate passes only when the released files equal the tested staging SHA.
// Builds a throwaway git repository; touches nothing real.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, writeFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
const tool = new URL("../tools/release/check-release.sh", import.meta.url).pathname;
function repo() {
  const d = mkdtempSync(join(tmpdir(), "azal-rel-"));
  const git = (...a) => execFileSync("git", a, { cwd: d, encoding: "utf8", env: { ...process.env, GIT_AUTHOR_NAME: "t", GIT_AUTHOR_EMAIL: "t@example.invalid", GIT_COMMITTER_NAME: "t", GIT_COMMITTER_EMAIL: "t@example.invalid" } }).trim();
  const put = (p, s) => { mkdirSync(join(d, p, ".."), { recursive: true }); writeFileSync(join(d, p), s); };
  git("init", "-q", "-b", "main");
  put("supabase-config.js", 'var PRODUCTION = {\n  url: "https://abcdefghijklmnopqrst.supabase.co",\n};\n'); put("release/payments-mode", "test\n");
  put("script.js", "a\n"); put("supabase/production-applied.txt", "0001\n");
  git("add", "-A"); git("commit", "-qm", "base");
  git("checkout", "-qb", "staging");
  put("script.js", "b\n"); put("supabase/migrations/0002_x.sql", "x\n"); git("add", "-A"); git("commit", "-qm", "fix");
  const fix = git("rev-parse", "HEAD");
  put("supabase/migrations/0003_wait.sql", "w\n"); git("add", "-A"); git("commit", "-qm", "waiting for owner");
  const tested = git("rev-parse", "HEAD");
  git("checkout", "-q", "main"); git("checkout", "-qb", "release");
  git("cherry-pick", fix); // only the approved fix
  put("supabase/production-applied.txt", "0001\n0002\n"); git("add", "-A"); git("commit", "-qm", "record");
  return { d, git, put, tested };
}
const run = (d, ...a) => spawnSync("bash", [tool, ...a], { cwd: d, encoding: "utf8" });
test("PASS when the release equals the tested staging files; record-only and staging-only listed", () => {
  const { d, tested } = repo();
  const r = run(d, tested, "main");
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.match(r.stdout, /PASS  every released file equals the tested staging SHA/);
  assert.match(r.stdout, /RECORD  supabase\/production-applied\.txt/);
  assert.match(r.stdout, /staging-only, not in this release:\n  supabase\/migrations\/0003_wait\.sql/);
  assert.match(r.stdout, /production fingerprint  [0-9a-f]{16}  \(ref abcd…, payments mode 'test'\)/);
  assert.doesNotMatch(r.stdout, /abcdefghijklmnopqrst/, "the full project ref is not printed");
});
test("FAIL when a released file was changed after testing", () => {
  const { d, git, put, tested } = repo();
  put("script.js", "c\n"); git("add", "-A"); git("commit", "-qm", "untested edit");
  const r = run(d, tested, "main");
  assert.equal(r.status, 1);
  assert.match(r.stdout, /FAIL  script\.js differs from the tested staging SHA/);
});
test("FAIL on an unknown tested SHA", () => {
  const { d } = repo();
  assert.equal(run(d, "0000000000000000000000000000000000000000", "main").status, 2);
});
