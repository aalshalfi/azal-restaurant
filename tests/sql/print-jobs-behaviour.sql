-- 0046 kitchen print jobs: behaviour tests (Claude, 2026-12-07; PRINT-APP-1 step S1, Request #52).
-- Run on a FRESH db: the full chain, then 0046 again. Lines start PASS/FAIL. Synthetic data only (*@example.invalid).
-- Pins #52's conditions: one ticket per order created when the server accepts it, nothing twice on a retried accept
-- or a second station, never an automatic second print once bytes may have gone out, reprints numbered and logged,
-- print state never touching the order, and the counts the app's service needs to keep ringing.
\set ON_ERROR_STOP 0
create or replace function public.zz_try(sql text) returns text language plpgsql as $$
begin execute sql; return 'ok'; exception when others then return coalesce(nullif(sqlerrm,''), sqlstate) || '|' || sqlstate; end $$;
create or replace function public.zz_eq(name text, got text, want text) returns text language sql as $$
select case when got = want or split_part(got,'|',1) = want or split_part(got,'|',2) = want then 'PASS  ' || name else 'FAIL  ' || name || '  (got ' || coalesce(got,'NULL') || ', want ' || want || ')' end $$;
create or replace function public.zz_val(sql text) returns text language plpgsql as $$
declare v text; begin execute sql into v; return v; exception when others then return coalesce(nullif(sqlerrm,''), sqlstate) || '|' || sqlstate; end $$;
grant execute on function public.zz_try(text), public.zz_eq(text,text,text), public.zz_val(text) to anon, authenticated;
create or replace function public.zz_as(p text) returns void language sql as $$ select set_config('request.jwt.claim.sub', coalesce(p, ''), false) $$;
grant execute on function public.zz_as(text) to anon, authenticated;

insert into public.branches(slug,name_en,name_fr,city,timezone,tax_rate_bps) values
 ('pjtest','Ottawa','Ottawa','Ottawa','America/Toronto',1300), ('pjother','Other','Autre','Ottawa','America/Toronto',1300);
insert into public.branch_hours(branch_slug,weekday,opens_local,closes_local,closed)
 select b, d, '00:31','00:30', false from generate_series(0,6) d, unnest(array['pjtest','pjother']) b;
insert into public.menu_items(id,slug,name_en,name_fr,name_ar,active) values
 ('00000000-0000-0000-0000-00000000f001','pj-mandi','Lamb Mandi','Mandi d''agneau','مندي لحم',true);
insert into public.branch_menu_items(branch_slug,menu_item_id,price_cents,available) values
 ('pjtest','00000000-0000-0000-0000-00000000f001',2499,true), ('pjother','00000000-0000-0000-0000-00000000f001',2499,true);
insert into auth.users(id,email) values
 ('00000000-0000-0000-0000-0000000000d1','pjcook@example.invalid'), ('00000000-0000-0000-0000-0000000000d2','pjmgr@example.invalid'),
 ('00000000-0000-0000-0000-0000000000d3','pjothercook@example.invalid'), ('00000000-0000-0000-0000-0000000000d4','pjguest@example.invalid');
insert into public.user_roles(user_id,role) values
 ('00000000-0000-0000-0000-0000000000d1','staff'), ('00000000-0000-0000-0000-0000000000d2','manager'), ('00000000-0000-0000-0000-0000000000d3','staff');
insert into public.staff_branch_access(user_id,branch_slug) values
 ('00000000-0000-0000-0000-0000000000d1','pjtest'), ('00000000-0000-0000-0000-0000000000d2','pjtest'), ('00000000-0000-0000-0000-0000000000d3','pjother');
update public.app_settings set value = 'test' where key = 'payments_mode';

create or replace function public.zz_new(p_branch text, p_key text, p_pay boolean default true) returns uuid language plpgsql as $$
declare v jsonb;
begin
  perform set_config('request.jwt.claim.sub', '', false);
  v := public.place_order(p_branch,'[{"menu_item_id":"00000000-0000-0000-0000-00000000f001","quantity":2}]',null,null,p_key,'Amal','pj@example.invalid',0,'(343) 999-0101');
  if p_pay then perform public.pay_order_test((v->>'order_id')::uuid,'tok_test_ok','pj@example.invalid'); end if;
  return (v->>'order_id')::uuid;
end $$;
create or replace function public.zz_cook(sql text) returns text language plpgsql as $$
begin perform set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000d1', false); return public.zz_try(sql); end $$;
create or replace function public.zz_jobs(p uuid) returns text language sql security definer as $$
select coalesce(string_agg(kind || ':' || reprint_no || ':' || state, ',' order by id), 'none') from public.print_jobs where order_id = p $$;

select set_config('zz.a', public.zz_new('pjtest','pj-key-print-jobs-a')::text, false) \g /dev/null
select set_config('zz.b', public.zz_new('pjtest','pj-key-print-jobs-b')::text, false) \g /dev/null
select set_config('zz.c', public.zz_new('pjtest','pj-key-print-jobs-c')::text, false) \g /dev/null
select set_config('zz.d', public.zz_new('pjtest','pj-key-print-jobs-d')::text, false) \g /dev/null
select set_config('zz.r', public.zz_new('pjtest','pj-key-print-jobs-r')::text, false) \g /dev/null
select set_config('zz.o', public.zz_new('pjother','pj-key-print-jobs-o')::text, false) \g /dev/null
select set_config('zz.u', public.zz_new('pjtest','pj-key-print-jobs-u', false)::text, false) \g /dev/null

\echo ===== one ticket per order, created when the server accepts it
select zz_eq('a new paid order has no ticket yet', zz_jobs(current_setting('zz.a')::uuid), 'none');
select zz_eq('A accepted', zz_cook(format($q$select public.staff_update_order(%L,'accept')$q$, current_setting('zz.a'))), 'ok');
select zz_eq('...exactly one queued order ticket', zz_jobs(current_setting('zz.a')::uuid), 'order:0:queued');
select zz_eq('a second accept is refused', zz_cook(format($q$select public.staff_update_order(%L,'accept')$q$, current_setting('zz.a'))), 'bad_transition');
select zz_eq('A ready in 20 min', zz_cook(format($q$select public.azal_kitchen_set_ready_by(%L,20)$q$, current_setting('zz.a'))), 'ok');
select zz_eq('A moves to Ready', zz_cook(format($q$select public.staff_update_order(%L,'ready')$q$, current_setting('zz.a'))), 'ok');
select zz_eq('...still one ticket (later moves add none)', zz_jobs(current_setting('zz.a')::uuid), 'order:0:queued');
select zz_eq('B prepared straight from New also gets its one ticket', (select zz_cook(format($q$select public.staff_update_order(%L,'prepare')$q$, current_setting('zz.b'))) || '|' || zz_jobs(current_setting('zz.b')::uuid)), 'ok|order:0:queued');
select zz_eq('a rejected order gets no ticket', (select zz_cook(format($q$select public.staff_update_order(%L,'reject','Too busy')$q$, current_setting('zz.r'))) || '|' || zz_jobs(current_setting('zz.r')::uuid)), 'ok|none');
select zz_eq('an unpaid order cannot be accepted and has no ticket', (select split_part(zz_cook(format($q$select public.staff_update_order(%L,'accept')$q$, current_setting('zz.u'))),'|',1) || '|' || zz_jobs(current_setting('zz.u')::uuid)), 'unpaid_order|none');
select zz_eq('the unique key refuses a second order ticket', zz_try(format($q$insert into public.print_jobs(order_id,branch_slug,kind,reprint_no) values (%L,'pjtest','order',0)$q$, current_setting('zz.a'))), '23505');
select zz_eq('C accepted', zz_cook(format($q$select public.staff_update_order(%L,'accept')$q$, current_setting('zz.c'))), 'ok');
select zz_eq('O (other branch) accepted', (select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000000000d3',false) is not null)::text || zz_try(format($q$select public.staff_update_order(%L,'accept')$q$, current_setting('zz.o'))), 'trueok');
select zz_as('');

\echo ===== who may do what
set role anon;
select zz_eq('anon cannot read the board', zz_try($$select public.azal_print_board('pjtest')$$), '42501');
select zz_eq('anon cannot register a station', zz_try($$select public.azal_print_station_register('pjtest','Kitchen tablet')$$), '42501');
reset role; set role authenticated;
select zz_as('00000000-0000-0000-0000-0000000000d4');
select zz_eq('a customer cannot read the board', zz_try($$select public.azal_print_board('pjtest')$$), 'not_allowed');
select zz_eq('a customer cannot reprint', zz_try(format($q$select public.azal_print_reprint(%L)$q$, current_setting('zz.a'))), 'order_not_found');
select zz_eq('nobody reads print_jobs directly', zz_try($$select count(*) from public.print_jobs$$), '42501');
select zz_eq('nobody reads print_stations directly', zz_try($$select count(*) from public.print_stations$$), '42501');
select zz_as('00000000-0000-0000-0000-0000000000d2');
select zz_eq('the manager reads the board', zz_try($$select public.azal_print_board('pjtest')$$), 'ok');
select zz_eq('the manager cannot register a print station (kitchen only)', zz_try($$select public.azal_print_station_register('pjtest','Office')$$), 'not_allowed');
select zz_as('00000000-0000-0000-0000-0000000000d3');
select zz_eq('another branch''s kitchen cannot register here', zz_try($$select public.azal_print_station_register('pjtest','Tablet')$$), 'not_allowed');
select (public.azal_print_station_register('pjother','Other tablet')->>'station_id') as so \gset
select zz_as('00000000-0000-0000-0000-0000000000d1');
select (public.azal_print_station_register('pjtest','Kitchen tablet')->>'station_id') as s1 \gset
select zz_eq('registering the same name again returns the same station', public.azal_print_station_register('pjtest','Kitchen tablet')->>'station_id', :'s1');
select (public.azal_print_station_register('pjtest','Second tablet')->>'station_id') as s2 \gset
select zz_eq('a blank station name is refused', zz_try($$select public.azal_print_station_register('pjtest','   ')$$), 'invalid_name');
select zz_eq('the kitchen cannot use another branch''s station', zz_try(format($q$select public.azal_print_claim(%L)$q$, :'so')), 'not_allowed');

\echo ===== the app heartbeat: printer status in, the counts it needs to ring and print out
select zz_eq('an unknown status is refused', zz_try(format($q$select public.azal_print_heartbeat(%L,'on_fire')$q$, :'s1')), 'invalid_status');
select public.azal_print_heartbeat(:'s1','ready','Star TSP143IIIBI') as hb \gset
select zz_eq('new orders waiting for acceptance: D (paid, placed)', (:'hb'::jsonb->>'new_orders'), '1');
select zz_eq('tickets waiting: A, B, C', (:'hb'::jsonb->>'jobs_waiting'), '3');
select zz_eq('the board shows the station ready with its printer', (select s->>'status' || '|' || (s->>'printer') from jsonb_array_elements(public.azal_print_board('pjtest')->'stations') s where s->>'name' = 'Kitchen tablet'), 'ready|Star TSP143IIIBI');
select zz_eq('...and the queue positions 1, 2, 3 in order', (select string_agg(j->>'position', ',' order by (j->>'job_id')::bigint) from jsonb_array_elements(public.azal_print_board('pjtest')->'jobs') j), '1,2,3');

\echo ===== claim: one station owns a ticket; the ticket carries the order
select public.azal_print_claim(:'s1') as j1 \gset
select zz_eq('the oldest ticket (A) is claimed first', (:'j1'::jsonb->'ticket'->>'order_id'), current_setting('zz.a'));
select zz_eq('...with its code, ready time, items and the guest phone for pickup', (select ((t->>'order_code') ~ '^\d{6}$')::text || '|' || (t->>'ready_by' is not null)::text || '|' || (t->'items'->0->>'quantity') || ' ' || (t->'items'->0->>'name_en') || '|' || (t->'items'->0->>'name_ar') || '|' || (t->>'contact_phone' is not null)::text from (select :'j1'::jsonb->'ticket' t) x), 'true|true|2 Lamb Mandi|مندي لحم|true');
select zz_eq('...and no card details', ((:'j1'::jsonb->'ticket') ? 'card_last4' or (:'j1'::jsonb::text ~* 'stripe|pm_|card'))::text, 'false');
select public.azal_print_claim(:'s2') as j2 \gset
select zz_eq('a second station gets the NEXT ticket (B), never the same', (:'j2'::jsonb->'ticket'->>'order_id'), current_setting('zz.b'));
select zz_eq('another branch''s kitchen cannot report on our ticket (with its own station)', (select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000000000d3',false) is not null)::text || zz_try(format($q$select public.azal_print_report(%s,%L,'printed')$q$, :'j1'::jsonb->>'job_id', :'so')), 'truejob_not_found');
select zz_as('00000000-0000-0000-0000-0000000000d1');
select zz_eq('a station that does not hold the ticket cannot report on it', zz_try(format($q$select public.azal_print_report(%s,%L,'printed')$q$, :'j1'::jsonb->>'job_id', :'s2')), 'not_holder');

\echo ===== the normal path: sending -> printed
select zz_eq('A: sending', public.azal_print_report((:'j1'::jsonb->>'job_id')::bigint, :'s1', 'sending')->>'state', 'sent');
select zz_eq('A: printed', public.azal_print_report((:'j1'::jsonb->>'job_id')::bigint, :'s1', 'printed')->>'state', 'printed');
select zz_eq('...the board shows A printed with a time', (select j->>'state' || '|' || (j->>'printed_at' is not null)::text from jsonb_array_elements(public.azal_print_board('pjtest')->'jobs') j where j->>'order_id' = current_setting('zz.a')), 'printed|true');
select zz_eq('a printed ticket cannot be reported again', zz_try(format($q$select public.azal_print_report(%s,%L,'printed')$q$, :'j1'::jsonb->>'job_id', :'s1')), 'not_holder');

\echo ===== failed before sending: nothing came out, so it goes back in line (and prints first)
select zz_eq('B: printer offline before sending', public.azal_print_report((:'j2'::jsonb->>'job_id')::bigint, :'s2', 'failed_before_send', 'offline')->>'state', 'queued');
select zz_eq('...B is first in line again with its reason', (select j->>'position' || '|' || (j->>'reason') from jsonb_array_elements(public.azal_print_board('pjtest')->'jobs') j where j->>'order_id' = current_setting('zz.b')), '1|offline');
select public.azal_print_claim(:'s1') as j3 \gset
select zz_eq('...and is the next one claimed (attempt 2)', (:'j3'::jsonb->'ticket'->>'order_id'), current_setting('zz.b'));
reset role;
select zz_eq('...attempts counted', (select attempts::text from public.print_jobs where id = (:'j3'::jsonb->>'job_id')::bigint), '2');

\echo ===== a claim whose lease runs out before sending goes back to the queue
update public.print_jobs set lease_until = now() - interval '1 second' where id = (:'j3'::jsonb->>'job_id')::bigint;
set role authenticated;
select zz_eq('the old holder can no longer start sending', (select (public.azal_print_board('pjtest') is not null)::text) || zz_try(format($q$select public.azal_print_report(%s,%L,'sending')$q$, :'j3'::jsonb->>'job_id', :'s1')), 'truenot_holder');
select zz_eq('...B is queued again', zz_jobs(current_setting('zz.b')::uuid), 'order:0:queued');

\echo ===== bytes went out and the result is unknown: never printed again by itself
select public.azal_print_claim(:'s2') as j4 \gset
select zz_eq('B claimed by the second tablet', (:'j4'::jsonb->'ticket'->>'order_id'), current_setting('zz.b'));
select zz_eq('B: sending', public.azal_print_report((:'j4'::jsonb->>'job_id')::bigint, :'s2', 'sending')->>'state', 'sent');
reset role;
update public.print_jobs set lease_until = now() - interval '1 second' where id = (:'j4'::jsonb->>'job_id')::bigint;
set role authenticated;
select public.azal_print_claim(:'s1') as j6 \gset
select zz_eq('the app went silent mid-ticket: the claim gives C, not B again', (:'j6'::jsonb->'ticket'->>'order_id'), current_setting('zz.c'));
select zz_eq('...B is "unconfirmed" (the card asks: did it come out?)', zz_jobs(current_setting('zz.b')::uuid), 'order:0:unconfirmed');
select zz_eq('...a late "printed" from the same tablet still closes it', public.azal_print_report((:'j4'::jsonb->>'job_id')::bigint, :'s2', 'printed')->>'state', 'printed');
reset role;
update public.print_jobs set state = 'unconfirmed', printed_at = null where id = (:'j4'::jsonb->>'job_id')::bigint;
set role authenticated;
select zz_eq('the app itself reports unconfirmed only after sending', zz_try(format($q$select public.azal_print_report(%s,%L,'unconfirmed')$q$, :'j4'::jsonb->>'job_id', :'s2')), 'not_holder');
select zz_as('00000000-0000-0000-0000-0000000000d2');
select zz_eq('"Yes, it printed" (manager) closes it as printed', public.azal_print_confirm((:'j4'::jsonb->>'job_id')::bigint)->>'state', 'printed');
reset role;
select zz_eq('...logged with who answered', (select confirmed_by::text || '|' || reason from public.print_jobs where id = (:'j4'::jsonb->>'job_id')::bigint), '00000000-0000-0000-0000-0000000000d2|confirmed_by_hand');
set role authenticated;
select zz_eq('"Yes" on a printed ticket is refused', zz_try(format($q$select public.azal_print_confirm(%s)$q$, :'j4'::jsonb->>'job_id')), 'bad_transition');

\echo ===== reprint: one new stamped ticket, numbered, never two from a double tap
select zz_as('00000000-0000-0000-0000-0000000000d1');
select zz_eq('reprint A', public.azal_print_reprint(current_setting('zz.a')::uuid)->>'reprint_no', '1');
select zz_eq('a double tap is refused while it is on its way', zz_try(format($q$select public.azal_print_reprint(%L)$q$, current_setting('zz.a'))), 'already_printing');
select zz_eq('...A has its order ticket and reprint 1', zz_jobs(current_setting('zz.a')::uuid), 'order:0:printed,reprint:1:queued');
select public.azal_print_claim(:'s1') as j5 \gset
select zz_eq('the reprint is claimed as a reprint, number 1, for A', (:'j5'::jsonb->>'kind') || ':' || (:'j5'::jsonb->>'reprint_no') || ':' || (:'j5'::jsonb->'ticket'->>'order_id'), 'reprint:1:' || current_setting('zz.a'));
select zz_eq('reprint 1 printed', public.azal_print_report((:'j5'::jsonb->>'job_id')::bigint, :'s1', 'printed')->>'state', 'printed');
select zz_as('00000000-0000-0000-0000-0000000000d2');
select zz_eq('a reprint from Management is number 2', public.azal_print_reprint(current_setting('zz.a')::uuid)->>'reprint_no', '2');
reset role;
select zz_eq('...logged with who asked', (select requested_by::text from public.print_jobs where order_id = current_setting('zz.a')::uuid and reprint_no = 2), '00000000-0000-0000-0000-0000000000d2');
set role authenticated; select zz_as('00000000-0000-0000-0000-0000000000d1');
select zz_eq('an order still New cannot be reprinted', zz_try(format($q$select public.azal_print_reprint(%L)$q$, current_setting('zz.d'))), 'not_printable');
select zz_eq('another branch''s order cannot be reprinted from here', zz_try(format($q$select public.azal_print_reprint(%L)$q$, current_setting('zz.o'))), 'order_not_found');

\echo ===== a reprint replaces an unconfirmed ticket
select zz_eq('C is still held by the first tablet', zz_jobs(current_setting('zz.c')::uuid), 'order:0:claimed');
select zz_eq('C: sending', public.azal_print_report((:'j6'::jsonb->>'job_id')::bigint, :'s1', 'sending')->>'state', 'sent');
select zz_eq('C: Bluetooth dropped mid-ticket', public.azal_print_report((:'j6'::jsonb->>'job_id')::bigint, :'s1', 'unconfirmed', 'link_lost')->>'state', 'unconfirmed');
select zz_eq('the kitchen taps Reprint on C', public.azal_print_reprint(current_setting('zz.c')::uuid)->>'reprint_no', '1');
select zz_eq('...the unconfirmed ticket is closed as reprinted, one new ticket queued', zz_jobs(current_setting('zz.c')::uuid), 'order:0:reprinted,reprint:1:queued');

\echo ===== tickets that should no longer print are closed, not printed
select zz_as('00000000-0000-0000-0000-0000000000d1');
select zz_eq('D accepted', zz_try(format($q$select public.staff_update_order(%L,'accept')$q$, current_setting('zz.d'))), 'ok');
reset role;
update public.orders set fulfilment_status = 'cancelled', updated_at = now() where id = current_setting('zz.d')::uuid;
update public.print_jobs set created_at = now() - interval '13 hours' where order_id = current_setting('zz.c')::uuid and kind = 'reprint';
set role authenticated;
select zz_eq('the next claim is reprint 2 of A', (public.azal_print_claim(:'s1')->>'reprint_no'), '2');
select zz_eq('...nothing else is claimable', coalesce(public.azal_print_claim(:'s2')::text, 'null'), 'null');
select zz_eq('D (cancelled before printing) is skipped', zz_jobs(current_setting('zz.d')::uuid), 'order:0:skipped');
reset role;
select zz_eq('...with the reason', (select reason from public.print_jobs where order_id = current_setting('zz.d')::uuid), 'order_cancelled');
select zz_eq('a ticket older than 12 hours is skipped', (select state || '|' || reason from public.print_jobs where order_id = current_setting('zz.c')::uuid and kind = 'reprint'), 'skipped|too_old');

\echo ===== a silent station shows offline; printing never touched the orders
update public.print_stations set last_seen_at = now() - interval '2 minutes' where id = :'s2';
set role authenticated; select zz_as('00000000-0000-0000-0000-0000000000d1');
select zz_eq('a station silent for 2 minutes shows offline', (select s->>'status' from jsonb_array_elements(public.azal_print_board('pjtest')->'stations') s where s->>'name' = 'Second tablet'), 'offline');
reset role;
select zz_eq('A is still Ready, B and C still in production, payments untouched', (select string_agg(fulfilment_status || '/' || payment_status, ',' order by placed_at) from public.orders where id in (current_setting('zz.a')::uuid, current_setting('zz.b')::uuid, current_setting('zz.c')::uuid)), 'ready/paid,preparing/paid,accepted/paid');
select zz_eq('the other branch''s ticket was never claimed here', zz_jobs(current_setting('zz.o')::uuid), 'order:0:queued');
