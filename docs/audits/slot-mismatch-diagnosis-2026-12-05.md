# Slot list vs. server validation — diagnosis (2026-12-05)

Read-only investigation of the Request #51 observation (MUSE-REQUESTS.md line ~1927): on staging the checkout offered Saturday slots from 11:30; 11:30 and 12:00 were rejected with "We're closed for orders at that time"; 13:00 was accepted. Repo head read: `origin/main` `cda2cf0`. No code, test, migration or config was changed.

**Not verified:** anything live. I did not load staging, read the staging `branch_hours` rows, or run a browser or SQL. Everything below is from the files in the repo.

## 1. The two code paths, side by side

**Builds the offered list** — `script.js:834-841`, `pickupPlan(nowMin, c)`, fed by the constant `PICKUP`, rendered by `renderPickup()` (`script.js:846+`):

```js
const PICKUP={open:660,close:1260,prep:20,step:15,last:1245,tz:"America/Toronto"};
function pickupPlan(nowMin,c){
 const first=c.open+c.prep,up=(m,s)=>Math.ceil(m/s)*s,range=(a)=>{const out=[];for(let m=a;m<=c.last;m+=c.step)out.push(m)};
 if(nowMin<c.open)return {status:"before_open",day:"today",asap:null,slots:range(up(first,c.step))};
 if(up(nowMin+c.prep,5)>c.last)return {status:"closed_today",day:"tomorrow",asap:null,slots:range(up(first,c.step))};
 ...
```

The browser has no weekday and no database input. `PICKUP` is 11:00–21:00 for every day. (The `range` helper above is abbreviated; the real one returns `out`.)

**Validates at placement** — `supabase/migrations/0040_no_slot_cap.sql` (latest definition of `place_order`; lines 167-186; constants at 23-25):

```sql
c_prep constant interval := interval '20 minutes';  c_step ... 15;  c_last_before_close ... '15 minutes';
...
if p_pickup_at < v_now + c_prep - interval '1 minute' then raise exception 'too_soon'; end if;
v_local := v_ready at time zone v_branch.timezone;
foreach v_day in array array[v_local::date - 1, v_local::date] loop
  select * into v_hours from public.branch_hours where branch_slug = p_branch and weekday = date_part('dow', v_day)::smallint;
  continue when not found or v_hours.closed;
  v_open  := (v_day + v_hours.opens_local)  at time zone v_branch.timezone;
  v_close := (v_day + v_hours.closes_local) at time zone v_branch.timezone;
  if v_close <= v_open then v_close := v_close + interval '1 day'; end if;
  v_first := v_open + c_prep;
  v_last  := v_close - c_last_before_close;
  if v_ready >= v_first and v_ready <= v_last then v_found := true; exit; end if;
end loop;
if not v_found then raise exception 'closed'; end if;
```

The server reads `public.branch_hours` per weekday, in the branch's `timezone` (`America/Toronto` by default, baseline schema line 16). Between them, the browser turns the choice into an instant in `checkout.js` `torontoInstant()` (lines 48-58) and `buildOrder()` (86-95), which sends `p_pickup_at`. The UI error text is `e_closed` (`checkout.js:247`).

## 2. Root cause

Two separate copies of the opening rules exist and only one of them knows the weekday. The browser list is built from the hard-coded constant `PICKUP` (open 11:00, last 20:45, every day), and "tomorrow" is just `today + 1` with the same constant; the server reads the real `branch_hours` row for the target weekday. The published hours in `supabase/seed/azal-menu-real.sql:1068-1075` are Sun 12:00–21:00, Mon–Fri 11:00–21:00, **Sat 12:00–22:00** (these match your note). Both sides apply the same rule *relative to opening*: first slot = open + 20 min prep, rounded up to the 15-minute grid; last = close − 15 min. So on Saturday the browser computed first = 11:00 + 20 = 11:20 → **11:30**, while the server computed first = 12:00 + 20 = 12:20 → on the grid **12:30**. Therefore: 11:30 was offered because the browser used a Saturday opening of 11:00; 11:30 was rejected because it is before the server's 12:20. **12:00 was rejected because it is *not* a valid slot under the server's own rule, not because the server thinks the restaurant is closed at 12:00**: the first orderable pickup after a 12:00 opening is 12:30 (opening + 20 min prep). The message "closed for orders at that time" is misleading for this case; the same `closed` code covers "before opening + prep" and "after close − 15". 13:00 is inside 12:20–21:45, hence accepted. Timezone is **not** involved: the browser computes the date and minutes in `America/Toronto` (`torontoMinutes`, `torontoInstant`, DST-safe candidate loop) and the server converts with the branch timezone, which is the same zone. The evidence (11:30 and 12:00 rejected, 13:00 accepted) matches this reading exactly, but I did not read the staging rows. **What would settle it:** `select weekday, opens_local, closes_local, closed from branch_hours where branch_slug='ottawa' order by weekday;` on staging should show Sat 12:00/22:00; and a test order at 12:30 on a Saturday should be accepted. If staging instead held 11:00 on Saturday, 11:30 would have been accepted, so the evidence already argues against that.

**Same defect as PR #178?** No — a related but different one. #178 (`docs/audits/anomaly-investigations-2026-12-03.md`, on its own branch, not on main) found item #3: different screens read different columns (`scheduled_for` on a 5-minute grid vs `pickup_slot` on a 15-minute grid) for the same order. That is two *server-side consumers* disagreeing about the stored time. This one is the *browser list* disagreeing with the *server rule* about which times may be ordered at all. Both are "two sources for one fact", but the columns and code paths differ and fixing one does not fix the other.

## 3. Paper reproduction (Friday evening, order for Saturday)

Assume now = Friday 20:40 Toronto (after the browser's last order), cart non-empty.

1. `pickupPlan(1240, PICKUP)`: `nowMin<660` no; `up(1240+20,5)=1260 > 1245` yes → `closed_today`, `day:"tomorrow"`, slots = `range(up(680,15)=690)` = 690, 705, 720, … 1245 = **11:30, 11:45, 12:00 … 20:45**. First slot pre-selected (`renderPickup`, `String(plan.slots[0])`) = 11:30. Matches the observation.
2. Guest submits 11:30 → `torontoInstant(now, 1, 690)` = Saturday 11:30 EST = 16:30Z → `p_pickup_at`.
3. Server: 16:30Z is on the 15-min epoch grid (passes `invalid_pickup_time`); `too_soon` no. `v_local` = Sat 11:30. Loop: day−1 = Friday: 11:00–21:00 → open 11:00, first 11:20, last 20:45 Fri; `v_ready` (Sat 11:30) is not in range → continue. Day = Saturday (dow 6): open 12:00, close 22:00, first **12:20**, last 21:45; 11:30 < 12:20 → not found → `closed`. ✔
4. Guest tries 12:00: `v_ready`=12:00 < first 12:20 → `closed`. ✔ (First accepted on-grid time: **12:30**.)
5. Guest tries 13:00: 12:20 ≤ 13:00 ≤ 21:45 → accepted. ✔

## 4. What a fix has to decide (options only)

- **Single source of truth.** The server is already the authority (`branch_hours`, `branches.timezone`). Options: (a) a new read-only RPC (e.g. "pickup slots for branch/day") that uses the same constants and loop as `place_order`, and is called by the checkout instead of `pickupPlan`; (b) extract the open/first/last arithmetic into one SQL function used by both `place_order` and that RPC (so the two cannot drift); (c) keep a client calculation but feed it the day's `branch_hours` row (the table has public read policy `hours_public_read`, baseline line 337) plus a shared constants block. (a)+(b) is the only option where the rule lives in one place; (c) still duplicates `c_prep`, `c_step`, `c_last_before_close`.
- **Where it lives:** a migration (next number after 0040), and `place_order` re-using it. The interim D3 decision (special-dates closures must block ordering server-side and the checkout must not offer a forbidden slot) points to the same place: special dates would be one more input to the same function.
- **Decisions needed:** the message for "before opening + prep" vs. "closed" (separate error codes?); whether ASAP shown in the UI should also come from the server (see §5); whether a slot offered must be re-validated on the server at submit (it already is) — the list should simply never offer what the server refuses.
- **Existing tests touching the area:** `tests/pickup.test.mjs` (extracts `pickupPlan` and `PICKUP` from `script.js` and **pins the hard-coded 11:00–21:00 behaviour**: PK2 asserts first slot 11:30 before opening, PK3 closing at 20:45, the last-slot test asserts 20:45) — these would need to change with any fix, and none asserts weekday behaviour; `tests/sql/no-slot-cap-behaviour.sql`, `tests/sql/scheduled-slot-seed.sql` (seed hours for server tests, branch `nctest` open nearly 24h, so they never exercise Sat 12:00–22:00 against the 12:20 rule); `tests/sql/asap-reject-behaviour.sql`, `partial-availability-behaviour.sql`, `options-stripe-behaviour.sql` (placement paths using seeded hours). I found no test comparing the offered list to the server's accepted set.

## 5. Same disagreement elsewhere in the two code paths (listed, not fixed)

Using the seeded hours above and the same arithmetic:

| Case | Browser offers | Server accepts | Result |
|---|---|---|---|
| Sunday (12:00–21:00) | 11:30 … 20:45 | 12:30 … 20:45 | 11:30, 11:45, 12:00, 12:15 rejected |
| Saturday (12:00–22:00), upper end | up to 20:45 | up to 21:45 | **Under-offers** 21:00–21:45 (not rejected, simply never shown) |
| Saturday "today", now before 12:00 | status `open`/`before_open` from 11:00 | opens 12:00 | list too early |
| Saturday "today", now 20:26–21:30 | `closed_today` → pushes to tomorrow | still accepting until 21:45 | Guests turned away early on Saturday |
| Sunday "today" evenings | uses 20:45 end; same as Sunday server end | matches | OK |
| Mon–Fri | 11:30 … 20:45 | 11:30 … 20:45 | **Match** (only coincidentally, because `PICKUP` equals the weekday hours) |
| ASAP label | shows `max(now+20 rounded to 5, 11:20)` | server clamps ASAP up to `open + 20` (`v_ready < v_first`, line 183) | On Sat/Sun before 12:20 the shown ASAP time is earlier than the real ready time; the receipt then shows the server's time |
| Overnight / closed weekdays | not modelled (no closed days) | `branch_hours.closed = true` → `closed`; overnight wrap handled | any closed weekday or later hours change is invisible to the browser |
| Special dates (D3) | not modelled | not modelled (not built; see PR #188 specs) | both sides ignore them |
| Dates beyond tomorrow | not offered (only today/tomorrow) | accepts any future instant within hours | no disagreement, a narrower UI |
| Scheduled orders → kitchen | n/a | `pickup_slot` rounds up to 15 min and caps at `v_last`; `scheduled_for` 5-min (the #178 split) | separate defect, see §2 |
| Bookings (reserve.js) | `reservation-config.js` has a hard-coded 11:00–21:00 `openingTime`/`closingTime` but its own header says display only; times come from `rpc("reservation_availability")` (`reserve.js:51`, defined in 0005 from `branch_hours`) | same function | I did not find a disagreement; the hard-coded config is a latent drift risk if anything displays it. Not verified in a browser |

Also: the error `closed` is returned for two different reasons (before first slot, after last slot), and the client maps both to one message (`e_closed`); a guest cannot tell "pick a later time" from "come back another day".

## 6. Confidence

- Root cause (browser uses a constant 11:00 opening for every weekday; server uses `branch_hours` + 20-min prep): **high**, from the code and the seed.
- Staging data being the Sat 12:00–22:00 seed: **inferred** from the observed accept/reject pattern, not read.
- 12:30 being the first accepted Saturday time: **derived**, not observed.
