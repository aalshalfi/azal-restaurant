-- 0036 scheduled orders keep to their slot: behaviour tests (Claude, 2026-12-01).
-- Run on a FRESH db built as: the chain, then tests/sql/scheduled-slot-seed.sql, then 0036 (twice proves it is
-- idempotent). Output lines start with PASS/FAIL. Synthetic users only (*@example.invalid), test money only.
--
-- What these pin (defect: order 810040, LIVE-CHAT 2026-11-30 21:07 Toronto): a scheduled order accepted early
-- gets its slot as the ready time, not now + prep; it cannot be cooked, marked Ready, auto-Readied or handed
-- over before its window (30 min before the slot by default); inside the window everything works as before;
-- ASAP orders are unchanged; Accept, Reject and Cancel still work early; the window length is a setting; an
-- order accepted before 0036 was moved to its slot with a 'ready_by_slot' event.
\set ON_ERROR_STOP 0

\echo ===== repair of an order accepted before 0036 (the 810040 shape)
select zz_eq('the old order now promises its slot, not accept + 20 min',
  (select (ready_by = scheduled_for)::text from public.orders where id = (select id from zz_ids where name='legacy')), 'true');
select zz_eq('… with one ready_by_slot event recording the old time',
  (select count(*)::text from public.order_events where order_id = (select id from zz_ids where name='legacy')
     and event_type = 'ready_by_slot' and details ? 'before' and actor_user_id is null), '1');

\echo ===== a scheduled order for tomorrow, accepted tonight
insert into zz_ids values ('tomorrow', zz_paid('ss-key-tomorrow-01', zz_slot(interval '1 day')));
select zz_eq('accept still works early', zz_cook(format($q$select public.staff_update_order(%L,'accept')$q$, (select id from zz_ids where name='tomorrow'))), 'ok');
select zz_eq('the kitchen''s "ready in 20 min" is accepted', zz_cook(format($q$select public.azal_kitchen_set_ready_by(%L,20)$q$, (select id from zz_ids where name='tomorrow'))), 'ok');
select zz_eq('ready_by is the slot, not now + 20 min',
  (select (ready_by = scheduled_for)::text from public.orders where id = (select id from zz_ids where name='tomorrow')), 'true');
select zz_eq('the ready_by_set event records the slot time and says so',
  (select ((details->>'ready_by')::timestamptz = o.scheduled_for and (details->>'slot')::boolean)::text from public.order_events e join public.orders o on o.id = e.order_id
    where e.order_id = (select id from zz_ids where name='tomorrow') and e.event_type = 'ready_by_set' order by e.id desc limit 1), 'true');
select zz_eq('Ready tonight is refused', zz_cook(format($q$select public.staff_update_order(%L,'ready')$q$, (select id from zz_ids where name='tomorrow'))), 'before_slot');
select zz_eq('Cooking tonight is refused', zz_cook(format($q$select public.staff_update_order(%L,'prepare')$q$, (select id from zz_ids where name='tomorrow'))), 'before_slot');
select zz_eq('… and the order is still accepted', zz_status((select id from zz_ids where name='tomorrow')), 'accepted');
select zz_eq('any other writer is refused too (Hand over written straight into the row)',
  zz_try(format($q$update public.orders set fulfilment_status = 'handed_over', handed_over_at = now() where id = %L$q$, (select id from zz_ids where name='tomorrow'))), 'before_slot');
select zz_eq('a ready_by written straight into the row is pulled back to the slot',
  zz_try(format($q$update public.orders set ready_by = now() - interval '1 minute' where id = %L$q$, (select id from zz_ids where name='tomorrow'))), 'ok');
select zz_eq('… so it equals the slot', (select (ready_by = scheduled_for)::text from public.orders where id = (select id from zz_ids where name='tomorrow')), 'true');
select zz_as('00000000-0000-0000-0000-0000000000d1'); set role authenticated;
select zz_eq('the kitchen refresh does not auto-Ready it tonight', public.azal_kitchen_settle_ready('sstest')::text, '0');
reset role; select zz_as('');
select zz_eq('… still accepted', zz_status((select id from zz_ids where name='tomorrow')), 'accepted');

\echo ===== the window opens 30 minutes before the slot
-- Bring the slot to 20 minutes from now (inside the window) and its promised time to the past.
alter table public.orders disable trigger orders_ready_by_not_before_slot;
update public.orders set scheduled_for = now() + interval '20 minutes', ready_by = now() - interval '1 minute' where id = (select id from zz_ids where name='tomorrow');
alter table public.orders enable trigger orders_ready_by_not_before_slot;
select zz_as('00000000-0000-0000-0000-0000000000d1'); set role authenticated;
select zz_eq('inside the window, auto-Ready works at the promised time', public.azal_kitchen_settle_ready('sstest')::text, '1');
reset role; select zz_as('');
select zz_eq('Hand over inside the window works', zz_cook(format($q$select public.staff_update_order(%L,'hand_over')$q$, (select id from zz_ids where name='tomorrow'))), 'ok');
select zz_eq('… handed over', zz_status((select id from zz_ids where name='tomorrow')), 'handed_over');

insert into zz_ids values ('soon', zz_paid('ss-key-soon-00001', zz_slot(interval '50 minutes')));
select zz_cook(format($q$select public.staff_update_order(%L,'accept')$q$, (select id from zz_ids where name='soon'))) \g /dev/null
update public.orders set scheduled_for = now() + interval '25 minutes' where id = (select id from zz_ids where name='soon');
select zz_eq('Ready 25 min before the slot works by hand', zz_cook(format($q$select public.staff_update_order(%L,'ready')$q$, (select id from zz_ids where name='soon'))), 'ok');

\echo ===== the window length is a setting
insert into zz_ids values ('setting', zz_paid('ss-key-setting-001', zz_slot(interval '3 hours')));
select zz_cook(format($q$select public.staff_update_order(%L,'accept')$q$, (select id from zz_ids where name='setting'))) \g /dev/null
select zz_eq('3 hours ahead with the 30 min default: refused', zz_cook(format($q$select public.staff_update_order(%L,'ready')$q$, (select id from zz_ids where name='setting'))), 'before_slot');
update public.app_settings set value = '300' where key = 'scheduled_window_minutes';
select zz_eq('with a 5-hour window: allowed', zz_cook(format($q$select public.staff_update_order(%L,'ready')$q$, (select id from zz_ids where name='setting'))), 'ok');
update public.app_settings set value = '30' where key = 'scheduled_window_minutes';

\echo ===== ASAP orders are unchanged
insert into zz_ids values ('asap', zz_paid('ss-key-asap-00001', null));
select zz_eq('ASAP accept', zz_cook(format($q$select public.staff_update_order(%L,'accept')$q$, (select id from zz_ids where name='asap'))), 'ok');
select zz_eq('ASAP ready in 10 min', zz_cook(format($q$select public.azal_kitchen_set_ready_by(%L,10)$q$, (select id from zz_ids where name='asap'))), 'ok');
select zz_eq('ASAP ready_by is now + 10 min (before its stored time, not pulled to it)',
  (select (ready_by between now() + interval '9 minutes' and now() + interval '11 minutes' and ready_by < scheduled_for)::text from public.orders where id = (select id from zz_ids where name='asap')), 'true');
select zz_eq('ASAP Ready at once by hand', zz_cook(format($q$select public.staff_update_order(%L,'ready')$q$, (select id from zz_ids where name='asap'))), 'ok');
select zz_eq('ASAP Hand over', zz_cook(format($q$select public.staff_update_order(%L,'hand_over')$q$, (select id from zz_ids where name='asap'))), 'ok');

\echo ===== a kitchen that accepts too late for the slot still promises a real time
insert into zz_ids values ('late', zz_paid('ss-key-late-00001', zz_slot(interval '1 day')));
select zz_cook(format($q$select public.staff_update_order(%L,'accept')$q$, (select id from zz_ids where name='late'))) \g /dev/null
update public.orders set scheduled_for = now() + interval '5 minutes' where id = (select id from zz_ids where name='late');
select zz_eq('ready in 20 min, slot in 5', zz_cook(format($q$select public.azal_kitchen_set_ready_by(%L,20)$q$, (select id from zz_ids where name='late'))), 'ok');
select zz_eq('ready_by is now + 20 (the later of the two)',
  (select (ready_by > scheduled_for + interval '14 minutes')::text from public.orders where id = (select id from zz_ids where name='late')), 'true');

\echo ===== Reject and Cancel still work before the slot
insert into zz_ids values ('rej', zz_paid('ss-key-reject-0001', zz_slot(interval '1 day')));
select zz_eq('Reject a tomorrow order tonight', zz_cook(format($q$select public.staff_update_order(%L,'reject','Closed tomorrow')$q$, (select id from zz_ids where name='rej'))), 'ok');
insert into zz_ids values ('can', zz_paid('ss-key-cancel-0001', zz_slot(interval '1 day')));
select zz_cook(format($q$select public.staff_update_order(%L,'accept')$q$, (select id from zz_ids where name='can'))) \g /dev/null
select zz_eq('Cancel an accepted tomorrow order tonight', zz_cook(format($q$select public.staff_update_order(%L,'cancel')$q$, (select id from zz_ids where name='can'))), 'ok');
select zz_eq('… cancelled', zz_status((select id from zz_ids where name='can')), 'cancelled');
