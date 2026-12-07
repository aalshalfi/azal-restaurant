// Management "Bookings report" (#44, 0044): range, totals and CSV rules, under Node.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const { range, totals, csv, fmtPhone } = createRequire(import.meta.url)("../admin-bookings.js");
test("ranges are Toronto calendar days; weeks start on Monday", () => {
  assert.deepEqual(range("today", "2026-12-07"), ["2026-12-07", "2026-12-07"]);
  assert.deepEqual(range("thisWeek", "2026-12-07"), ["2026-12-07", "2026-12-13"]); // Monday
  assert.deepEqual(range("thisWeek", "2026-12-06"), ["2026-11-30", "2026-12-06"]); // Sunday
  assert.deepEqual(range("lastWeek", "2026-12-07"), ["2026-11-30", "2026-12-06"]);
  assert.deepEqual(range("thisMonth", "2026-02-10"), ["2026-02-01", "2026-02-28"]);
  assert.deepEqual(range("thisMonth", "2028-02-10"), ["2028-02-01", "2028-02-29"]);
  assert.equal(range("custom", "2026-12-07"), null);
});
test("totals add every day; a missing count is zero", () => {
  assert.deepEqual(totals([{ bookings: 2, guests: 7, seated: 1, no_show: 0, cancelled: 1 }, { bookings: 3, guests: 9, seated: 3, no_show: 1 }]), { bookings: 5, guests: 16, seated: 4, no_show: 1, cancelled: 1 });
  assert.deepEqual(totals([]), { bookings: 0, guests: 0, seated: 0, no_show: 0, cancelled: 0 });
});
test("CSV has counts only, with a header, and never lets a cell start a formula", () => {
  const out = csv([{ day: "2026-12-05", bookings: 9, guests: 33, seated: 8, no_show: 1, cancelled: 0 }, { day: "=cmd", bookings: 1, guests: 2, seated: 0, no_show: 0, cancelled: 0 }]);
  assert.equal(out.split("\r\n")[0], "day,bookings,guests,seated,no_shows,cancelled");
  assert.equal(out.split("\r\n")[1], "2026-12-05,9,33,8,1,0");
  assert.equal(out.split("\r\n")[2], "'=cmd,1,2,0,0,0");
});
test("phones read as people write them", () => {
  assert.equal(fmtPhone("+13435550123"), "+1 343 555 0123");
  assert.equal(fmtPhone("+447700900123"), "+447700900123");
});
