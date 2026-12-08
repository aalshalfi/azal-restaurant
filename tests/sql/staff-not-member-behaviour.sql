-- 0049 behaviour (Claude, 2026-12-07; Request #44 item 1): a staff identity is never a Majlis member. Full chain.
create or replace function public.zz_try(sql text) returns text language plpgsql as $$
begin execute sql; return 'ok'; exception when others then return coalesce(nullif(sqlerrm,''), sqlstate) || '|' || sqlstate; end $$;
create or replace function public.zz_eq(name text, got text, want text) returns text language sql as $$
select case when got = want or split_part(got,'|',1) = want or split_part(got,'|',2) = want then 'PASS  ' || name else 'FAIL  ' || name || '  (got ' || coalesce(got,'NULL') || ', want ' || want || ')' end $$;
grant execute on function public.zz_try(text), public.zz_eq(text,text,text) to anon, authenticated;
\set ON_ERROR_STOP 0
insert into public.branches(slug,name_en,name_fr,city,timezone,tax_rate_bps) values ('ottawa','Ottawa','Ottawa','Ottawa','America/Toronto',1300) on conflict (slug) do update set active = true;
insert into auth.users(id,email,email_confirmed_at) values
 ('00000000-0000-0000-0000-0000000000f1','kitchen@example.invalid',now()),
 ('00000000-0000-0000-0000-0000000000f2','orders@example.invalid',now()),
 ('00000000-0000-0000-0000-0000000000f3','guest@example.invalid',now()) on conflict do nothing;

\echo ===== a new account starts as a member (0003), before any role
select zz_eq('a new account gets a membership at signup', (select count(*)::text from public.memberships where user_id='00000000-0000-0000-0000-0000000000f1'), '1');

\echo ===== assigning the kitchen role retires it in the same transaction
update public.profiles set offers_email = true where id = '00000000-0000-0000-0000-0000000000f1';
insert into public.user_roles(user_id,role) values ('00000000-0000-0000-0000-0000000000f1','staff');
select zz_eq('no membership after the staff role', (select count(*)::text from public.memberships where user_id='00000000-0000-0000-0000-0000000000f1'), '0');
select zz_eq('the member number is retired (no card)', (select member_number_retired::text from public.profiles where id='00000000-0000-0000-0000-0000000000f1'), 'true');
select zz_eq('offers are switched off', (select (offers_email or offers_sms)::text from public.profiles where id='00000000-0000-0000-0000-0000000000f1'), 'false');
select zz_eq('the switch-off is on the CASL record', (select count(*)::text from public.marketing_consent_events where user_id='00000000-0000-0000-0000-0000000000f1' and not granted), '1');

\echo ===== at use, whatever writes it
insert into public.memberships(user_id) values ('00000000-0000-0000-0000-0000000000f1');
select zz_eq('a membership cannot be created again for staff', (select count(*)::text from public.memberships where user_id='00000000-0000-0000-0000-0000000000f1'), '0');
insert into public.points_ledger(user_id,event_key,entry_type,delta_points,reason) values ('00000000-0000-0000-0000-0000000000f1','t:earn','earn',50,'award job');
select zz_eq('a points award to staff is skipped', (select count(*)::text from public.points_ledger where user_id='00000000-0000-0000-0000-0000000000f1'), '0');
select zz_eq('a redemption by staff is refused', zz_try($$insert into public.points_ledger(user_id,event_key,entry_type,delta_points,reason) values ('00000000-0000-0000-0000-0000000000f1','t:redeem','redeem',-10,'x')$$), 'not_member');
select zz_eq('a manual adjustment to staff is refused', zz_try($$insert into public.points_ledger(user_id,event_key,entry_type,delta_points,reason) values ('00000000-0000-0000-0000-0000000000f1','t:adj','adjustment',10,'x')$$), 'not_member');
select zz_eq('offers cannot be switched back on for staff', zz_try($$update public.profiles set offers_sms = true where id = '00000000-0000-0000-0000-0000000000f1'$$), 'not_member');
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000000000f1',false) \gset
set role authenticated;
select zz_eq('the kitchen account cannot opt in to offers', zz_try($$select public.azal_set_offers(true,null,'profile')$$), 'not_member');
select zz_eq('the kitchen account cannot claim a guest order', zz_try($$select public.claim_guest_points()$$), 'not_member');
select zz_eq('the claim core is not callable directly', zz_try($$select public.claim_guest_points__core()$$), '42501');
reset role;

\echo ===== a branch Orders account is staff too
insert into public.branch_orders_accounts(branch_slug,auth_user_id,login_email) values ('ottawa','00000000-0000-0000-0000-0000000000f2','orders@example.invalid');
select zz_eq('linking an Orders account retires its membership', (select count(*)::text from public.memberships where user_id='00000000-0000-0000-0000-0000000000f2'), '0');

\echo ===== customers are untouched
select zz_eq('a customer keeps the membership', (select status from public.memberships where user_id='00000000-0000-0000-0000-0000000000f3'), 'active');
insert into public.points_ledger(user_id,event_key,entry_type,delta_points,reason) values ('00000000-0000-0000-0000-0000000000f3','t:earn3','earn',50,'award job');
select zz_eq('a customer still earns points', (select coalesce(sum(delta_points),0)::text from public.points_ledger where user_id='00000000-0000-0000-0000-0000000000f3'), '50');
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000000000f3',false) \gset
set role authenticated;
select zz_eq('a customer can still opt in to offers', coalesce(zz_try($$select public.azal_set_offers(true,null,'profile')$$),'ok'), 'ok');
reset role;
select zz_eq('the customer number is not retired', (select member_number_retired::text from public.profiles where id='00000000-0000-0000-0000-0000000000f3'), 'false');
