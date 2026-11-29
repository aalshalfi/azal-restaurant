-- The pinning half of one 0021 fix, kept as its own file so CI can prove the defect was real.
-- Run this on a chain WITHOUT 0021: place_order computes the HST in 32-bit arithmetic, so a
-- $20,000 catering order (2 x $10,000) raises "integer out of range" and the guest cannot order
-- at all. With 0021 the same order is priced exactly ($2,600.00 HST), which
-- tests/sql/tip-receipt-behaviour.sql asserts. If this file ever stops raising, the fix is gone.
\set ON_ERROR_STOP 0
insert into public.branches(slug,name_en,name_fr,city,timezone,tax_rate_bps)
 values ('ovf','Overflow','Débordement','Ottawa','America/Toronto',1300);
insert into public.branch_hours(branch_slug,weekday,opens_local,closes_local,closed)
 select 'ovf', d, '00:31','00:30', false from generate_series(0,6) d;
insert into public.menu_items(id,slug,name_en,name_fr,active)
 values ('00000000-0000-0000-0000-00000000c001','ovf-tray','Catering tray','Plateau traiteur',true);
insert into public.branch_menu_items(branch_slug,menu_item_id,price_cents,available)
 values ('ovf','00000000-0000-0000-0000-00000000c001',1000000,true);
update public.app_settings set value = 'test' where key = 'payments_mode';
set role anon;
select public.place_order('ovf','[{"menu_item_id":"00000000-0000-0000-0000-00000000c001","quantity":2}]',
  null,null,'ovf-key-0000000001','Amal','ovf@example.invalid',0,'(343) 999-0103');
reset role;
