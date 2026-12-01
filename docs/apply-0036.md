# Apply 0036: scheduled orders keep to their pickup time in the kitchen

**Operator:** Muse, through `MUSE-REQUESTS.md` (#16). Staging now. Production only on the owner's own word.
**Needs:** 0030 on the database (0027 ready_by, 0028 asap, 0029 removal, 0030 auto-Ready). Independent of 0033, 0034 and 0035; works with or without them.
**Defect:** order 810040 (LIVE-CHAT, Muse 2026-11-30 21:07 Toronto): tomorrow's 11:30 AM order was accepted at 9:00 PM with "ready by 9:20 PM", then marked Ready and handed over the same evening.

## What it changes

1. **A scheduled order's promised time is its slot.** When the kitchen accepts an order the customer placed for a later time, the ready time becomes the order's pickup time, not "now + 20 min". If the kitchen accepts so late that the slot cannot be met, it stays now + the minutes chosen. A trigger applies the same rule to every other writer of `ready_by`. Auto-Ready (0030) therefore fires at the slot, not tonight.
2. **Cooking, Ready and Hand over are refused before the slot's window.** The window opens 30 minutes before the pickup time (`app_settings.scheduled_window_minutes`). Before it, the server answers `before_slot` and the kitchen screen says: "Too early: this is a scheduled order. Ready and Hand over open 30 minutes before its pickup time." Accept, Reject and Cancel still work at any time.
3. **ASAP orders are unchanged.**
4. **Repair:** any accepted scheduled order that still carries an early ready time is moved to its slot, with a `ready_by_slot` order event.

The kitchen screen also needs the new message (`staff.js`); without it the refusal still holds and shows the generic "That did not work".

## Staging (azal-staging)

1. Apply `supabase/migrations/0036_scheduled_slot_guard.sql` (idempotent). Expected: Success, ending `commit;`. Then:

   ```sql
   select count(*) from pg_trigger where tgname in ('orders_refuse_before_slot', 'orders_ready_by_not_before_slot');  -- 2
   select value from public.app_settings where key = 'scheduled_window_minutes';                                      -- 30
   select count(*) from public.orders o
    where o.fulfilment_status in ('accepted','preparing') and o.ready_by < o.scheduled_for
      and public.azal_order_is_scheduled(o.asap, o.scheduled_for, o.placed_at);                                       -- 0
   ```

2. Live check on the kitchen screen (staging site, a test card):
   - **A.** Place and pay one order for **tomorrow** (any time). In the kitchen, open Scheduled, choose "Ready in 20 min", tap Accept. Expected: the chip reads "Ready by <tomorrow's slot time>", not 20 minutes from now.
   - **B.** Tap READY on that order. Expected: the message "Too early: this is a scheduled order…" and the order stays Accepted.
   - **C.** SQL, same order:

     ```sql
     select fulfilment_status, scheduled_for, ready_by, ready_by = scheduled_for as anchored
       from public.orders where order_code = '<code>';                                        -- accepted, …, true
     select event_type, details->>'ready_by' as ready_by, details->>'slot' as slot, created_at
       from public.order_events where order_id = (select id from public.orders where order_code = '<code>') order by id;
     ```

     Expected: `ready_by_set` with the slot time and `slot = true`; no `ready`, `auto_ready` or `hand_over` event.
   - **D.** An ASAP order still goes Accept, Ready, Hand over at once as before.
   - Clean-up: cancel order A from Management (or leave it; it goes Ready by itself at its slot).

## Production

Not before the owner's own word. Same step 1, then check A–C with the owner's own order if he wants.

## Roll back

Drop the two triggers and re-run the function definitions from 0027 (`azal_kitchen_set_ready_by`) and 0030 (`azal_settle_auto_ready`):

```sql
drop trigger if exists orders_refuse_before_slot on public.orders;
drop trigger if exists orders_ready_by_not_before_slot on public.orders;
```

Repaired ready times stay at the slot, which is correct either way.
