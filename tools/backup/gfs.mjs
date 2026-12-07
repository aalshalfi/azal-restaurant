// GFS retention for AZAL backup sets (#32): 14 daily, 8 weekly, 12 monthly. Pure function, no I/O.
// A set is kept if it is the NEWEST set of its day within the last 14 days (Toronto dates), or the newest of
// its ISO week within the last 8 weeks, or the newest of its month within the last 12 months.
// Everything else is pruned. The newest set overall is never pruned. Unknown times are kept (never guessed).
const TZ = 'America/Toronto';

function torontoParts(date) {
  const f = new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' });
  const p = Object.fromEntries(f.formatToParts(date).map((x) => [x.type, x.value]));
  return { y: +p.year, m: +p.month, d: +p.day };
}
const dayNumber = ({ y, m, d }) => Math.floor(Date.UTC(y, m - 1, d) / 86400000);
function isoWeekStart(dn) { const dow = (new Date(dn * 86400000).getUTCDay() + 6) % 7; return dn - dow; }

export function planRetention(sets, now = new Date(), { daily = 14, weekly = 8, monthly = 12 } = {}) {
  const dated = [], keep = new Set();
  for (const s of sets) {
    const t = new Date(s.time);
    if (Number.isNaN(t.getTime())) keep.add(s.tag); else dated.push({ tag: s.tag, t });
  }
  dated.sort((a, b) => b.t - a.t);
  if (dated.length) keep.add(dated[0].tag);
  const today = torontoParts(now), todayN = dayNumber(today), weekN = isoWeekStart(todayN);
  const monthN = today.y * 12 + (today.m - 1);
  const seen = { d: new Set(), w: new Set(), m: new Set() };
  for (const s of dated) {
    const p = torontoParts(s.t), dn = dayNumber(p), wn = isoWeekStart(dn), mn = p.y * 12 + (p.m - 1);
    if (todayN - dn < daily && !seen.d.has(dn)) { seen.d.add(dn); keep.add(s.tag); }
    if ((weekN - wn) / 7 < weekly && !seen.w.has(wn)) { seen.w.add(wn); keep.add(s.tag); }
    if (monthN - mn < monthly && !seen.m.has(mn)) { seen.m.add(mn); keep.add(s.tag); }
  }
  return { keep: sets.filter((s) => keep.has(s.tag)).map((s) => s.tag),
           prune: sets.filter((s) => !keep.has(s.tag)).map((s) => s.tag) };
}

// CLI: node tools/backup/gfs.mjs < sets.json   (sets.json = [{"tag": "...", "time": "ISO"}])  -> prints tags to prune
if (import.meta.url === `file://${process.argv[1]}`) {
  let input = '';
  process.stdin.on('data', (c) => { input += c; }).on('end', () => {
    const { prune } = planRetention(JSON.parse(input || '[]'));
    for (const t of prune) console.log(t);
  });
}
