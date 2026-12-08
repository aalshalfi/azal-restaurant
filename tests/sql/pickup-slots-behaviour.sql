-- 0050 one rule for pickup times (launch plan P1-2, diagnosis PR #192): behaviour tests (Claude, 2026-12-08).
-- Run on a FRESH db with the full chain (which ends with 0050). Without 0050 this suite FAILS: there is no
-- pickup_plan, so the page keeps its constant 11:00-21:00 list (pinned in run-suites.sh).
-- Output lines start with PASS/FAIL. Synthetic guests only (*@example.invalid), no real money.
-- Hours used are the published ones (seed azal-menu-real.sql): Sun 12-21, Mon-Fri 11-21, Sat 12-22, Toronto.
\set ON_ERROR_STOP 0
create or replace function public.zz_try(sql text) returns text language plpgsql as $$
begin execute sql; return 'ok'; exception when others then return coalesce(nullif(sqlerrm,''), sqlstate) || '|' || sqlstate; end $$;
create or replace function public.zz_eq(name text, got text, want text) returns text language sql as $$
select case when got = want or split_part(got,'|',1) = want or split_part(got,'|',2) = want then 'PASS  ' || name else 'FAIL  ' || name || '  (got ' || coalesce(got,'NULL') || ', want ' || want || ')' end $$;

insert into public.branches(slug,name_en,name_fr,city,timezone,tax_rate_bps) values
  ('pstest','Ottawa','Ottawa','Ottawa','America/Toronto',1300),
  ('psshut','Ottawa','Ottawa','Ottawa','America/Toronto',1300),
  ('psnight','Ottawa','Ottawa','Ottawa','America/Toronto',1300);
insert into public.branch_hours(branch_slug,weekday,opens_local,closes_local,closed) values
  ('pstest',0,'12:00','21:00',false),('pstest',1,'11:00','21:00',false),('pstest',2,'11:00','21:00',false),
  ('pstest',3,'11:00','21:00',false),('pstest',4,'11:00','21:00',false),('pstest',5,'11:00','21:00',false),
  ('pstest',6,'12:00','22:00',false);
insert into public.branch_hours(branch_slug,weekday,opens_local,closes_local,closed) select 'psshut', d, case when d = 6 then time '11:00' end, case when d = 6 then time '21:00' end, d <> 6 from generate_series(0,6) d;
insert into public.branch_hours(branch_slug,weekday,opens_local,closes_local,closed) select 'psnight', d, '18:00','02:00', false from generate_series(0,6) d;
insert into public.menu_items(id,slug,name_en,name_fr,name_ar,active) values ('00000000-0000-0000-0000-00000000c501','ps-chai','Adeni Chai','Thé adéni','شاي عدني',true);
insert into public.branch_menu_items(branch_slug,menu_item_id,price_cents,available) values ('pstest','00000000-0000-0000-0000-00000000c501',475,true);
update public.app_settings set value = 'test' where key = 'payments_mode';
select set_config('request.jwt.claim.sub', '', false) \g /dev/null

-- Toronto wall clock -> instant, for readable fixed clocks.
create or replace function public.zz_at(t text) returns timestamptz language sql as $$ select (t::timestamp) at time zone 'America/Toronto' $$;
create or replace function public.zz_plan(b text, t text) returns jsonb language sql as $$ select public.azal_pickup_plan_at(b, public.zz_at(t)) $$;
create or replace function public.zz_hm(m integer) returns text language sql as $$ select lpad((m/60)::text,2,'0') || ':' || lpad((m%60)::text,2,'0') $$;
create or replace function public.zz_first(p jsonb) returns text language sql as $$ select public.zz_hm((p->'slots'->>0)::integer) $$;
create or replace function public.zz_last(p jsonb) returns text language sql as $$ select public.zz_hm((p->'slots'->>(jsonb_array_length(p->'slots')-1))::integer) $$;

\echo ===== the reported case: Friday 20:40, ordering for Saturday (MUSE-REQUESTS #51)
select zz_eq('Friday 20:40: today is over, the list is for tomorrow', (select p->>'status' || '/' || (p->>'day') from (select zz_plan('pstest','2026-12-11 20:40') p) x), 'closed_today/tomorrow');
select zz_eq('the list carries Saturday''s date', zz_plan('pstest','2026-12-11 20:40')->>'date', '2026-12-12');
select zz_eq('Saturday''s first time offered is 12:30, not 11:30', zz_first(zz_plan('pstest','2026-12-11 20:40')), '12:30');
select zz_eq('11:30, 11:45, 12:00 and 12:15 are never offered on Saturday',
  (select count(*)::text from jsonb_array_elements_text(zz_plan('pstest','2026-12-11 20:40')->'slots') s where s::integer < 750), '0');
select zz_eq('Saturday''s last time offered is 21:45 (it used to stop at 20:45)', zz_last(zz_plan('pstest','2026-12-11 20:40')), '21:45');
select zz_eq('every 15 minutes from 12:30 to 21:45 (38 times)', jsonb_array_length(zz_plan('pstest','2026-12-11 20:40')->'slots')::text, '38');
select zz_eq('no ASAP when the list is for tomorrow', coalesce(zz_plan('pstest','2026-12-11 20:40')->>'asap','none'), 'none');

\echo ===== Saturday itself
select zz_eq('Saturday 11:00: before opening, first time 12:30, opens at 12:00',
  (select (p->>'status') || ' ' || zz_first(p) || ' opens ' || zz_hm((p->>'opens')::integer) from (select zz_plan('pstest','2026-12-12 11:00') p) x), 'before_open 12:30 opens 12:00');
select zz_eq('Saturday 11:00: no ASAP before opening', coalesce(zz_plan('pstest','2026-12-12 11:00')->>'asap','none'), 'none');
select zz_eq('Saturday 12:40: open, ASAP about 13:00, next choice 13:15',
  (select (p->>'status') || ' ' || zz_hm((p->>'asap')::integer) || ' ' || zz_first(p) from (select zz_plan('pstest','2026-12-12 12:40') p) x), 'open 13:00 13:15');
select zz_eq('Saturday 21:20: still taking orders (ASAP 21:40, then 21:45)',
  (select (p->>'status') || ' ' || zz_hm((p->>'asap')::integer) || ' ' || (p->'slots')::text from (select zz_plan('pstest','2026-12-12 21:20') p) x), 'open 21:40 [1305]');
select zz_eq('Saturday 21:30: too late for today, Sunday from 12:30 to 20:45',
  (select (p->>'status') || ' ' || (p->>'date') || ' ' || zz_first(p) || '-' || zz_last(p) from (select zz_plan('pstest','2026-12-12 21:30') p) x), 'closed_today 2026-12-13 12:30-20:45');

\echo ===== weekdays keep their times
select zz_eq('Monday 10:00: before opening, 11:30 to 20:45, opens at 11:00',
  (select (p->>'status') || ' ' || zz_first(p) || '-' || zz_last(p) || ' opens ' || zz_hm((p->>'opens')::integer) from (select zz_plan('pstest','2026-12-14 10:00') p) x), 'before_open 11:30-20:45 opens 11:00');
select zz_eq('Monday 20:26: ASAP (20:50) is past the last pickup, but 20:45 can still be chosen',
  (select (p->>'status') || ' ' || coalesce(p->>'asap','none') || ' ' || (p->'slots')::text from (select zz_plan('pstest','2026-12-14 20:26') p) x), 'open none [1245]');
select zz_eq('Monday 20:30: too late for today, Tuesday from 11:30',
  (select (p->>'status') || ' ' || zz_first(p) from (select zz_plan('pstest','2026-12-14 20:30') p) x), 'closed_today 11:30');

\echo ===== closed days, overnight hours, daylight-saving day
select zz_eq('a branch closed today and tomorrow offers nothing', (select (p->>'status') || ' ' || jsonb_array_length(p->'slots') from (select zz_plan('psshut','2026-12-13 10:00') p) x), 'closed 0');
select zz_eq('a closed day is skipped: Friday evening shows Saturday', (select (p->>'status') || ' ' || (p->>'date') from (select zz_plan('psshut','2026-12-11 22:00') p) x), 'closed_today 2026-12-12');
select zz_eq('after midnight inside an overnight window: open, ASAP 00:30, next 00:45',
  (select (p->>'status') || ' ' || zz_hm((p->>'asap')::integer) || ' ' || zz_first(p) from (select zz_plan('psnight','2026-12-15 00:10') p) x), 'open 00:30 00:45');
select zz_eq('... nothing between 01:45 and the evening''s 18:20',
  (select count(*)::text from jsonb_array_elements_text(zz_plan('psnight','2026-12-15 00:10')->'slots') s where s::integer > 105 and s::integer < 1100), '0');
select zz_eq('an evening list stops at midnight (times after it belong to tomorrow''s date)',
  zz_last(zz_plan('psnight','2026-12-15 17:00')), '23:45');
select zz_eq('spring-forward Sunday (2027-03-14): 12:30 to 20:45 in Toronto time',
  (select zz_first(p) || '-' || zz_last(p) || ' ' || jsonb_array_length(p->'slots') from (select zz_plan('pstest','2027-03-14 09:00') p) x), '12:30-20:45 34');
select zz_eq('an unknown branch is refused', public.zz_try($q$select public.azal_pickup_plan_at('nowhere', now())$q$), 'branch_closed_or_unknown');

\echo ===== place_order agrees (it reads the same window); real clock, a coming Saturday
create or replace function public.zz_sat() returns date language sql as $$
  select d::date from generate_series(current_date + 2, current_date + 8, interval '1 day') d where extract(dow from d) = 6 limit 1 $$;
create or replace function public.zz_order(t time, n text) returns text language plpgsql as $$
declare v jsonb; begin
  v := public.place_order('pstest', '[{"menu_item_id":"00000000-0000-0000-0000-00000000c501","quantity":1}]'::jsonb,
         (public.zz_sat() + t) at time zone 'America/Toronto', null, 'ps-key-saturday-' || n, 'Amal', 'ps-' || n || '@example.invalid', 0, '(343) 999-0101');
  return 'ok';
exception when others then return coalesce(nullif(sqlerrm,''), sqlstate) || '|' || sqlstate; end $$;
select zz_eq('Saturday 11:30 is refused by place_order', zz_order('11:30','a'), 'closed');
select zz_eq('Saturday 12:00 is refused by place_order', zz_order('12:00','b'), 'closed');
select zz_eq('Saturday 12:15 is refused by place_order', zz_order('12:15','c'), 'closed');
select zz_eq('Saturday 12:30 is accepted', zz_order('12:30','d'), 'ok');
select zz_eq('Saturday 21:45 is accepted', zz_order('21:45','e'), 'ok');
select zz_eq('Saturday 22:00 is refused', zz_order('22:00','f'), 'closed');
select zz_eq('a time off the 15-minute grid is still refused', zz_order('12:40','g'), 'invalid_pickup_time');

\echo ===== every time the public list offers right now is accepted by place_order
create or replace function public.zz_all_now() returns text language plpgsql as $$
declare p jsonb := public.pickup_plan('pstest'); m integer; d date; v text; bad text := ''; n integer := 0; begin
  d := (p->>'date')::date;
  for m in select x::integer from jsonb_array_elements_text(p->'slots') x loop
    n := n + 1;
    begin
      perform public.place_order('pstest', '[{"menu_item_id":"00000000-0000-0000-0000-00000000c501","quantity":1}]'::jsonb,
        (d + make_interval(mins => m)) at time zone 'America/Toronto', null, 'ps-key-now-slot-' || m, 'Amal', 'ps-now-' || m || '@example.invalid', 0, '(343) 999-0101');
    exception when others then bad := bad || ' ' || m || ':' || sqlerrm; end;
  end loop;
  if (p->>'asap') is not null then
    begin
      perform public.place_order('pstest', '[{"menu_item_id":"00000000-0000-0000-0000-00000000c501","quantity":1}]'::jsonb,
        null, null, 'ps-key-now-asap-0', 'Amal', 'ps-now-asap@example.invalid', 0, '(343) 999-0101');
    exception when others then bad := bad || ' asap:' || sqlerrm; end;
  end if;
  return case when bad = '' then 'ok' else n || ' offered, refused:' || bad end;
end $$;
select zz_eq('all offered times (and ASAP when offered) are accepted', zz_all_now(), 'ok');
select zz_eq('the list is never empty on an open week', (jsonb_array_length(pickup_plan('pstest')->'slots') > 0 or pickup_plan('pstest')->>'asap' is not null)::text, 'true');

\echo ===== access
set role anon;
select zz_eq('a visitor (anon) can read the plan', public.zz_try($q$select public.pickup_plan('pstest')$q$), 'ok');
select zz_eq('a visitor cannot call the fixed-clock form', public.zz_try($q$select public.azal_pickup_plan_at('pstest', now())$q$), '42501');
select zz_eq('a visitor cannot call the window helper', public.zz_try($q$select * from public.azal_pickup_window('pstest', current_date)$q$), '42501');
reset role;
select zz_eq('pickup_plan writes nothing (stable)', (select provolatile::text from pg_proc where proname = 'pickup_plan'), 's');
