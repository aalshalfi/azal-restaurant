// Kitchen → Bookings line rules (#44, 0044), under Node.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const { lineState } = createRequire(import.meta.url)("../kitchen-bookings.js");
const at = Date.parse("2026-12-08T00:15:00Z"); // 7:15 p.m. Toronto
const b = (status, extra) => Object.assign({ status, starts_at: new Date(at).toISOString(), events: [] }, extra);
test("a confirmed booking: Confirmed, then 'In N min' within 30 minutes, Seat and Cancel only", () => {
  assert.deepEqual(lineState(b("confirmed"), at - 45 * 60000), { tone: "", tag: "confirmed", acts: ["seat", "cancel"] });
  const s = lineState(b("confirmed"), at - 3 * 60000); assert.equal(s.tag, "inMin"); assert.equal(s.min, 3); assert.deepEqual(s.acts, ["seat", "cancel"]);
});
test("late: No-show is shown but waits until 15 minutes after the time, then unlocks", () => {
  const a = lineState(b("confirmed"), at + 12 * 60000); assert.equal(a.tag, "lateMin"); assert.equal(a.min, 12); assert.deepEqual(a.acts, ["seat", "cancel", "no_show_wait"]);
  assert.equal(a.noShowAt, at + 15 * 60000);
  assert.deepEqual(lineState(b("confirmed"), at + 15 * 60000).acts, ["seat", "cancel", "no_show"]);
});
test("seated shows its time and Complete; finished lines have no action; a cancel carries its reason", () => {
  const s = lineState(b("seated", { events: [{ to: "seated", at: "2026-12-08T00:19:00Z" }] }), at);
  assert.equal(s.tag, "seatedAt"); assert.equal(s.at, "2026-12-08T00:19:00Z"); assert.deepEqual(s.acts, ["complete"]);
  for (const st of ["completed", "no_show", "cancelled"]) assert.deepEqual(lineState(b(st), at).acts, []);
  assert.equal(lineState(b("cancelled", { events: [{ to: "cancelled", at: "x", reason: "Guest called to cancel" }] }), at).reason, "Guest called to cancel");
});
