-- The pinning half of 0023: on the chain WITHOUT 0023, place_order v4 takes the same arguments but
-- silently ignores an "options" list, so a Half chicken (+$8.40) is charged as a Quarter. CI runs this
-- on that chain and requires the line below to print 1555. If it ever stops doing so, either 0023 has
-- been folded into an earlier migration or v4 changed; re-pin deliberately.
\set ON_ERROR_STOP 1
insert into public.branches(slug,name_en,name_fr,city,timezone,tax_rate_bps) values ('pin22','Pin','Pin','Ottawa','America/Toronto',1300);
insert into public.branch_hours(branch_slug,weekday,opens_local,closes_local,closed) select 'pin22', d, '00:31','00:30', false from generate_series(0,6) d;
insert into public.menu_items(id,slug,name_en,name_fr,active) values ('00000000-0000-0000-0000-0000000022a1','pin22-mandi','Chicken Mandi','Mandi',true);
insert into public.branch_menu_items(branch_slug,menu_item_id,price_cents,available) values ('pin22','00000000-0000-0000-0000-0000000022a1',1555,true);
insert into public.menu_item_option_groups(id,menu_item_id,name_en,name_fr,required,min_select,max_select) values ('00000000-0000-0000-0000-0000000022b1','00000000-0000-0000-0000-0000000022a1','Size','Taille',true,1,1);
insert into public.menu_item_options(id,group_id,name_en,name_fr) values ('00000000-0000-0000-0000-0000000022c1','00000000-0000-0000-0000-0000000022b1','Half','Moitié');
insert into public.branch_option_prices(branch_slug,option_id,price_delta_cents) values ('pin22','00000000-0000-0000-0000-0000000022c1',840);
set role anon;
select 'pre0023_half_charged_as ' || (public.place_order('pin22','[{"menu_item_id":"00000000-0000-0000-0000-0000000022a1","quantity":1,"options":[{"option_id":"00000000-0000-0000-0000-0000000022c1"}]}]',
  null,null,'pin22-key-000000001','Amal','pin22@example.invalid',0,'(343) 999-0101')->>'subtotal_cents');
