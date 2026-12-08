// #32 retention: which backup sets survive the 14 daily / 8 weekly / 12 monthly rule.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { planRetention } from '../tools/backup/gfs.mjs';

const now = new Date('2026-12-07T15:00:00Z'); // Monday, Toronto 10:00
const at = (iso) => ({ tag: `set-${iso}`, time: iso });

test('a daily set for 400 days keeps 14 daily + older week/month representatives, prunes the rest', () => {
  const sets = [];
  for (let i = 0; i < 400; i++) sets.push(at(new Date(now.getTime() - i * 86400000 - 3600000).toISOString()));
  const { keep, prune } = planRetention(sets, now);
  assert.equal(keep.length + prune.length, 400);
  // the newest 14 days are all kept
  for (let i = 0; i < 14; i++) assert.ok(keep.includes(sets[i].tag), `day ${i} kept`);
  // about 14 + 6 extra weeks + 10 extra months; bounded well under 40 sets
  assert.ok(keep.length >= 28 && keep.length <= 36, `kept ${keep.length}`);
  // nothing older than 12 months survives
  for (const t of keep) assert.ok(new Date(t.slice(4)) > new Date('2025-12-01T00:00:00Z'), `${t} is within 12 months`);
});

test('two sets on the same Toronto day: only the newer one is kept', () => {
  const a = at('2026-12-05T14:00:00Z'), b = at('2026-12-05T20:00:00Z'), c = at('2026-12-07T09:00:00Z');
  const { prune } = planRetention([a, b, c], now);
  assert.deepEqual(prune, [a.tag]);
});

test('Toronto date, not UTC date: 03:30 UTC on Dec 6 is still Dec 5 in Toronto', () => {
  const late = at('2026-12-06T03:30:00Z'), sameDay = at('2026-12-05T15:00:00Z'), today = at('2026-12-07T12:00:00Z');
  const { prune } = planRetention([late, sameDay, today], now);
  assert.deepEqual(prune, [sameDay.tag]);
});

test('the newest set is never pruned, even if it is very old', () => {
  const old = at('2024-01-01T12:00:00Z');
  assert.deepEqual(planRetention([old], now).prune, []);
});

test('a set with an unreadable time is kept, never guessed', () => {
  const { prune } = planRetention([{ tag: 'weird', time: 'not a date' }, at('2026-12-07T12:00:00Z')], now);
  assert.deepEqual(prune, []);
});
