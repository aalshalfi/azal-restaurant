#!/usr/bin/env bash
# Rehearse migration 0018 against orders that ALREADY EXIST, on a disposable PostgreSQL 16.
#
# Why this exists alongside rehearse-0018-cli-history.sh: that script proves the CLI applies the
# missing 0018 in the right ORDER, but it does so on empty order tables. 0018 runs
# `alter table public.orders add constraint order_owner_present check (...)`, and PostgreSQL
# VALIDATES that constraint against every existing row. If any shape the live table already holds
# fails the new five-state check, the apply aborts and the whole migration rolls back — on the
# owner's real data, not in CI. Nothing had tested that. This does, by building the exact
# pre-0018 schema (through 0019, 0018 omitted), seeding every shape the PREVIOUS constraint
# permitted through the real order/payment/erasure functions, and only then applying 0018.
#
# Creates and mutates only a disposable localhost database. Synthetic users only (*@example.invalid).
set -Eeuo pipefail

HOST="${REHEARSAL_HOST:-127.0.0.1}"
PORT="${REHEARSAL_PORT:-5432}"
DBNAME="${REHEARSAL_DBNAME:-azal_claim_history_data_shapes}"
if [ -n "${REHEARSAL_NO_PASSWORD:-}" ]; then
  DB="postgresql://postgres@${HOST}:${PORT}/${DBNAME}"
  ADMIN="postgresql://postgres@${HOST}:${PORT}/postgres"
else
  : "${PGPASSWORD:=postgres}"; export PGPASSWORD
  DB="postgresql://postgres:postgres@${HOST}:${PORT}/${DBNAME}"
  ADMIN="postgresql://postgres:postgres@${HOST}:${PORT}/postgres"
fi

fails=0
check() { # check <name> <got> <want>
  if [ "$2" = "$3" ]; then printf ' PASS  %s\n' "$1"; else printf ' FAIL  %s  (got %s, want %s)\n' "$1" "$2" "$3"; fails=$((fails+1)); fi
}
q() { psql "$DB" -X -q -t -A -v ON_ERROR_STOP=1 -c "$1"; }

psql "$ADMIN" -X -q -c "drop database if exists ${DBNAME}" >/dev/null
psql "$ADMIN" -X -q -c "create database ${DBNAME}" >/dev/null

psql "$DB" -X -q -v ON_ERROR_STOP=1 -f tests/sql/supabase-stub.sql >/dev/null
psql "$DB" -X -q -v ON_ERROR_STOP=1 -f docs/schema-reference/0001_azal_staging_baseline.sql >/dev/null
for migration in 0002_p2_fixes.sql 0003_membership_provisioning.sql 0004_ordering_functions.sql \
  0005_reservations.sql 0006_points_redeem.sql 0007_points_increments.sql 0008_profile_contact.sql \
  0009_order_notifications.sql 0010_order_contact_phone.sql 0012_kitchen_reject.sql \
  0013_member_number.sql 0014_admin_customer_directory.sql; do
  psql "$DB" -X -q -v ON_ERROR_STOP=1 -f "supabase/migrations/$migration" >/dev/null
done
q "insert into auth.users(id,email,email_confirmed_at) values ('00000000-0000-0000-0000-0000000000a0','info@azalrestaurant.com',pg_catalog.now()) on conflict (id) do update set email=excluded.email, email_confirmed_at=coalesce(auth.users.email_confirmed_at,excluded.email_confirmed_at)" >/dev/null
q "insert into public.user_roles(user_id,role) values ('00000000-0000-0000-0000-0000000000a0','admin') on conflict do nothing" >/dev/null
# 0019 is already applied on the live project; 0018 is deliberately absent. This is the real state.
for migration in 0015_admin_team_access.sql 0016_t14_service_role_grants.sql 0017_reporting_aggregation.sql 0019_order_code.sql; do
  psql "$DB" -X -q -v ON_ERROR_STOP=1 -f "supabase/migrations/$migration" >/dev/null
done

echo '===== baseline: this really is the pre-0018 schema'
check "pre-0018 constraint does not mention guest_claimed_at" \
  "$(q "select count(*) from pg_constraint where conname='order_owner_present' and pg_get_constraintdef(oid) like '%guest_claimed_at%'")" "0"
check "orders has no guest_claimed_at column yet" \
  "$(q "select count(*) from information_schema.columns where table_schema='public' and table_name='orders' and column_name='guest_claimed_at'")" "0"
check "0019 is present, so order_code is already NOT NULL" \
  "$(q "select is_nullable from information_schema.columns where table_schema='public' and table_name='orders' and column_name='order_code'")" "NO"

echo '===== seed every shape the PREVIOUS constraint permitted, through the real functions'
psql "$DB" -X -q -v ON_ERROR_STOP=1 >/dev/null <<'SEED'
insert into public.branches(slug,name_en,name_fr,city,timezone,tax_rate_bps) values ('test','Test','Test','Toronto','America/Toronto',1300);
insert into public.branch_hours(branch_slug,weekday,opens_local,closes_local,closed) select 'test', d, '00:00','23:59', false from generate_series(0,6) d;
insert into public.menu_items(id,slug,name_en,name_fr,active) values ('00000000-0000-0000-0000-00000000a001','mandi','Lamb Mandi','Mandi',true);
insert into public.branch_menu_items(branch_slug,menu_item_id,price_cents,available) values ('test','00000000-0000-0000-0000-00000000a001',2499,true);
insert into auth.users(id,email,email_confirmed_at) values
  ('00000000-0000-0000-0000-0000000000e1','member@example.invalid',pg_catalog.now()),
  ('00000000-0000-0000-0000-0000000000e2','tobeclaimed@example.invalid',pg_catalog.now()),
  ('00000000-0000-0000-0000-0000000000e3','tobescrubbed@example.invalid',pg_catalog.now());
update public.app_settings set value = 'test' where key = 'payments_mode';
SEED
ITEMS='[{"menu_item_id":"00000000-0000-0000-0000-00000000a001","quantity":1}]'
# Pickup times used to be "now, rounded down to the hour, plus N hours N days out", which drifted with
# the clock: run late in the afternoon it landed on local midnight, where place_order refuses with
# 'closed' (the window opens 20 minutes before the first slot). CI failed for that reason and nothing
# else. Each order now asks for 18:00 Toronto, N days ahead: in the future whatever the hour, inside
# the window, on the 15-minute grid, and a different slot per order so the per-slot cap is never hit.
pickup() { printf "((date_trunc('day', (pg_catalog.now() at time zone 'America/Toronto')) + interval '%s days' + interval '18 hours') at time zone 'America/Toronto')" "$1"; }
# Shape 2 (unclaimed guest), one paid and one unpaid, plus the pair used later for claim and erasure.
for n in 1 2 3 4; do
  q "set role anon; select public.place_order('test','${ITEMS}'::jsonb, $(pickup "${n}"), null, 'shape-key-000000000${n}', 'Guest${n}', 'guest${n}@example.invalid', 0, '(343) 999-000${n}')->>'order_id'" >/dev/null
done
CLAIMABLE=$(q "set role anon; select public.place_order('test','${ITEMS}'::jsonb, $(pickup "5"), null, 'shape-key-0000000005', 'ToBeClaimed', 'tobeclaimed@example.invalid', 0, '(343) 999-0005')->>'order_id'")
SCRUBME=$(q "set role anon; select public.place_order('test','${ITEMS}'::jsonb, $(pickup "6"), null, 'shape-key-0000000006', 'ToBeScrubbed', 'tobescrubbed@example.invalid', 0, '(343) 999-0006')->>'order_id'")
q "select public.pay_order_test('${CLAIMABLE}'::uuid,'tok_test_ok','tobeclaimed@example.invalid')->>'outcome'" >/dev/null
q "select public.pay_order_test('${SCRUBME}'::uuid,'tok_test_ok','tobescrubbed@example.invalid')->>'outcome'" >/dev/null
# Shape 1 (member's own order).
MEMBER=$(q "select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000000000e1',false); set role authenticated; select public.place_order('test','${ITEMS}'::jsonb, $(pickup "7"), null, 'shape-key-0000000007', null, null, 0, '(343) 999-0007')->>'order_id'" | tail -1)
# Shape 3 (unclaimed guest, identity erased by an Admin) via the real 0015 erasure path.
q "select set_config('request.jwt.claim.sub','',false); set role service_role; select public.azal_admin_anonymize_customer_server('00000000-0000-0000-0000-0000000000a0','00000000-0000-0000-0000-0000000000e3','rehearsal','tobescrubbed@example.invalid') is not null" >/dev/null

BEFORE_ROWS=$(q "select count(*) from public.orders")
BEFORE_CODES=$(q "select coalesce(string_agg(order_code::text, ',' order by order_code), '')from public.orders")
check "shape 1 present (member's own order)" "$(q "select count(*) from public.orders where user_id is not null and guest_email is null and not guest_identity_scrubbed")" "1"
check "shape 2 present (unclaimed guest orders)" "$(q "select count(*) from public.orders where user_id is null and guest_email is not null and not guest_identity_scrubbed")" "5"
check "shape 3 present (unclaimed guest, identity erased)" "$(q "select count(*) from public.orders where user_id is null and guest_email is null and guest_identity_scrubbed")" "1"
echo " seeded ${BEFORE_ROWS} orders across all three pre-0018 shapes"

echo '===== apply 0018 to that populated table: the constraint must validate every existing row'
if psql "$DB" -X -q -v ON_ERROR_STOP=1 -f supabase/migrations/0018_claim_links_orders.sql >/tmp/0018-data-shapes.log 2>&1; then
  check "0018 applies to a populated orders table" "applied" "applied"
else
  check "0018 applies to a populated orders table" "aborted: $(grep -m1 -oE 'ERROR:.*' /tmp/0018-data-shapes.log | cut -c1-120)" "applied"
fi
check "no order was lost or added by the migration" "$(q "select count(*) from public.orders")" "$BEFORE_ROWS"
check "every pickup code survived the migration unchanged" "$(q "select coalesce(string_agg(order_code::text, ',' order by order_code), '') from public.orders")" "$BEFORE_CODES"
check "the migration stamped no order as claimed" "$(q "select count(*) from public.orders where guest_claimed_at is not null")" "0"
check "the erased order is still erased after the migration" "$(q "select (guest_email is null and guest_name is null and contact_phone is null and guest_identity_scrubbed)::text from public.orders where id = '${SCRUBME}'::uuid")" "true"

echo '===== now create the fifth state in DATA, then re-apply 0018 over it'
q "select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000000000e2',false), set_config('request.jwt.claim.email','tobeclaimed@example.invalid',false); set role authenticated; select public.claim_guest_points()->>'orders_linked'" >/dev/null
check "the paid guest order was claimed by its member" "$(q "select (user_id is not null and guest_claimed_at is not null)::text from public.orders where id = '${CLAIMABLE}'::uuid")" "true"
q "select set_config('request.jwt.claim.sub','',false), set_config('request.jwt.claim.email','',false); set role service_role; select public.azal_admin_anonymize_customer_server('00000000-0000-0000-0000-0000000000a0','00000000-0000-0000-0000-0000000000e2','rehearsal','tobeclaimed@example.invalid') is not null" >/dev/null
check "state 5 now exists in data (claimed, then erased)" "$(q "select (user_id is not null and guest_email is null and guest_claimed_at is not null and not guest_identity_scrubbed)::text from public.orders where id = '${CLAIMABLE}'::uuid")" "true"
if psql "$DB" -X -q -v ON_ERROR_STOP=1 -f supabase/migrations/0018_claim_links_orders.sql >/tmp/0018-data-shapes-rerun.log 2>&1; then
  check "0018 re-applies with a state-5 row already in the table" "applied" "applied"
else
  check "0018 re-applies with a state-5 row already in the table" "aborted: $(grep -m1 -oE 'ERROR:.*' /tmp/0018-data-shapes-rerun.log | cut -c1-120)" "applied"
fi
check "the claim stamp survived re-application" "$(q "select (guest_claimed_at is not null)::text from public.orders where id = '${CLAIMABLE}'::uuid")" "true"

psql "$ADMIN" -X -q -c "drop database if exists ${DBNAME}" >/dev/null
if [ "$fails" -ne 0 ]; then echo "FAIL: tests/sql/rehearse-0018-data-shapes.sh ($fails assertion(s) failed)"; exit 1; fi
echo "PASS: tests/sql/rehearse-0018-data-shapes.sh (0018 validates every pre-existing order shape)"
