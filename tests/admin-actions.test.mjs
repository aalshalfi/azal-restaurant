// Phase 1c pure helpers: points input parsing and the per-form request key. Run: node --test tests/admin-actions.test.mjs
import { test } from "node:test"; import assert from "node:assert/strict"; import { createRequire } from "node:module";
const A = createRequire(import.meta.url)("../admin-actions.js");

test("points input: signed whole numbers, typographic minus, thousands separators; never 0 or over 100,000", () => {
  assert.equal(A.parseDelta("250"), 250); assert.equal(A.parseDelta("+40"), 40); assert.equal(A.parseDelta("-40"), -40);
  assert.equal(A.parseDelta("−150"), -150); assert.equal(A.parseDelta(" 1,000 "), 1000);
  for (const bad of ["0", "-0", "", "abc", "1.5", "100001", "-100001", "1e3", "--5"]) assert.equal(A.parseDelta(bad), null, bad);
});

test("request key: 32 lowercase hex characters, different for each form", () => {
  const a = A.newKey(), b = A.newKey();
  assert.match(a, /^[0-9a-f]{32}$/); assert.notEqual(a, b);
});

test("every server error code has plain English wording, and refunds are labelled test mode", () => {
  for (const code of ["reason_required", "handed_over", "already_cancelled", "already_refunded", "not_paid", "cancel_instead", "refund_requires_provider", "refund_in_progress", "points_insufficient", "invalid_delta", "not_allowed", "request_key_reused"])
    assert.ok(A.T["e_" + code], code);
  assert.match(A.T.testMode, /no money moves/);
});
