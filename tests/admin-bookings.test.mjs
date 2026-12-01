// Management "Bookings" line rules (0038 screen), under Node.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const { lineState, fmtPhone } = createRequire(import.meta.url)("../admin-bookings.js");
const at = Date.parse("2026-12-05T23:00:00Z");
test("one action per line: Seat on time, No-show (and Seat) from 15 minutes late, Done when seated, none after", () => {
  assert.deepEqual(lineState({ status: "confirmed", starts_at: new Date(at).toISOString() }, at + 14 * 60000), { tone: "confirmed", label: "confirmed", action: "seated", cancel: true });
  const late = lineState({ status: "confirmed", starts_at: new Date(at).toISOString() }, at + 15 * 60000);
  assert.equal(late.action, "no_show"); assert.equal(late.alt, "seated"); assert.equal(late.lateMin, 15); assert.equal(late.cancel, undefined);
  for (const s of ["seated", "completed", "no_show", "cancelled"]) assert.equal(lineState({ status: s, starts_at: new Date(at).toISOString() }, at).cancel, undefined);
  assert.equal(lineState({ status: "seated", starts_at: new Date(at).toISOString() }, at).action, "completed");
  for (const s of ["completed", "no_show", "cancelled"]) assert.equal(lineState({ status: s, starts_at: new Date(at).toISOString() }, at).action, undefined);
});
test("phones read as people write them", () => {
  assert.equal(fmtPhone("+13435550123"), "+1 343 555 0123");
  assert.equal(fmtPhone("+447700900123"), "+447700900123");
});
