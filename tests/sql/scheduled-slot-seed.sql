-- 0036 fixtures (Claude, 2026-12-01). Applied BEFORE 0036 on a fresh chain, so it reproduces the defect as it
-- stood: a scheduled order accepted with the kitchen's "ready in 20 min" gets ready_by = now + 20, before its slot.
-- 0036's repair must move that order to its slot. Synthetic users only (*@example.invalid), test money only.
create or replace function public.zz_try(sql text) returns text language plpgsql as $$
begin execute sql; return 'ok'; exception when others then return coalesce(nullif(sqlerrm,''), sqlstate) || '|' || sqlstate; end $$;
create or replace function public.zz_eq(name text, got text, want text) returns text language sql as $$
select case when got = want or split_part(got,'|',1) = want or split_part(got,'|',2) = want then 'PASS  ' || name else 'FAIL  ' || name || '  (got ' || coalesce(got,'NULL') || ', want ' || want || ')' end $$;
grant execute on function public.zz_try(text), public.zz_eq(text,text,text) to anon, authenticated;

insert into public.branches(slug,name_en,name_fr,city,timezone,tax_rate_bps) values ('sstest','Test','Test','Ottawa','America/Toronto',1300);
insert into public.branch_hours(branch_slug,weekday,opens_local,closes_local,closed)
 select 'sstest', d, '00:31','00:30', false from generate_series(0,6) d;
insert into public.menu_items(id,slug,name_en,name_fr,name_ar,active) values
 ('00000000-0000-0000-0000-00000000f001','ss-juice','Fresh Mango Juice','Jus de mangue frais','عصير مانجو',true);
insert into public.branch_menu_items(branch_slug,menu_item_id,price_cents,available) values ('sstest','00000000-0000-0000-0000-00000000f001',549,true);
insert into auth.users(id,email) values ('00000000-0000-0000-0000-0000000000d1','sscook@example.invalid');
insert into public.user_roles(user_id,role) values ('00000000-0000-0000-0000-0000000000d1','staff');
insert into public.staff_branch_access(user_id,branch_slug) values ('00000000-0000-0000-0000-0000000000d1','sstest');
update public.app_settings set value = 'test' where key = 'payments_mode';

create or replace function public.zz_as(p_user text) returns void language sql as $$ select set_config('request.jwt.claim.sub', p_user, false) $$;
-- A pickup time p_ahead from now on the 15-minute grid, kept out of the branch's 00:15-00:51 Toronto closed gap.
create or replace function public.zz_slot(p_ahead interval) returns timestamptz language plpgsql as $$
declare v timestamptz := to_timestamp(ceil(extract(epoch from now() + p_ahead) / 900) * 900);
begin
  if (v at time zone 'America/Toronto')::time < time '01:00' then v := v + interval '1 hour'; end if;
  return v;
end $$;
-- Place and pay a guest order; p_at null = ASAP. Returns its id.
create or replace function public.zz_paid(p_key text, p_at timestamptz) returns uuid language plpgsql as $$
declare v jsonb; begin
  perform set_config('request.jwt.claim.sub', '', false);
  v := public.place_order('sstest','[{"menu_item_id":"00000000-0000-0000-0000-00000000f001","quantity":4}]', p_at, null, p_key, 'Amal','ss@example.invalid',0,'(343) 999-0101');
  perform public.pay_order_test((v->>'order_id')::uuid,'tok_test_ok','ss@example.invalid');
  return (v->>'order_id')::uuid; end $$;
create or replace function public.zz_cook(sql text) returns text language plpgsql as $$
begin perform set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000d1', false); return public.zz_try(sql); end $$;
create or replace function public.zz_status(p uuid) returns text language sql as $$ select fulfilment_status from public.orders where id = p $$;

-- The 810040 shape, before 0036: tomorrow's order accepted tonight with "ready in 20 min".
create table public.zz_ids(name text primary key, id uuid);
insert into public.zz_ids values ('legacy', public.zz_paid('ss-key-legacy-0001', public.zz_slot(interval '1 day')));
select public.zz_cook(format($q$select public.staff_update_order(%L,'accept')$q$, (select id from public.zz_ids where name='legacy')));
select public.zz_cook(format($q$select public.azal_kitchen_set_ready_by(%L,20)$q$, (select id from public.zz_ids where name='legacy')));
select public.zz_as('');
