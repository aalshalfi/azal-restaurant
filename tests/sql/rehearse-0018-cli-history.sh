#!/usr/bin/env bash
# Rehearse Supabase CLI migration ordering against an isolated PostgreSQL 16 service.
# This creates and mutates only a disposable CI database on localhost.
set -Eeuo pipefail

: "${PGPASSWORD:=postgres}"
export PGPASSWORD
createdb -h 127.0.0.1 -U postgres azal_claim_history_cli_review
DB='postgresql://postgres:postgres@127.0.0.1:5432/azal_claim_history_cli_review'

psql "$DB" -X -v ON_ERROR_STOP=1 -f tests/sql/supabase-stub.sql
psql "$DB" -X -v ON_ERROR_STOP=1 -f docs/schema-reference/0001_azal_staging_baseline.sql

# Build the exact prerequisite schema through 0017, plus 0019 already present remotely.
# 0018 is deliberately omitted so the CLI must discover and apply that missing older version.
for migration in \
  0002_p2_fixes.sql \
  0003_membership_provisioning.sql \
  0004_ordering_functions.sql \
  0005_reservations.sql \
  0006_points_redeem.sql \
  0007_points_increments.sql \
  0008_profile_contact.sql \
  0009_order_notifications.sql \
  0010_order_contact_phone.sql \
  0012_kitchen_reject.sql \
  0013_member_number.sql \
  0014_admin_customer_directory.sql; do
  psql "$DB" -X -v ON_ERROR_STOP=1 -f "supabase/migrations/$migration"
done

psql "$DB" -X -v ON_ERROR_STOP=1 -c "insert into auth.users(id,email,email_confirmed_at) values ('00000000-0000-0000-0000-0000000000a0','info@azalrestaurant.com',now()) on conflict (id) do update set email=excluded.email,email_confirmed_at=coalesce(auth.users.email_confirmed_at,excluded.email_confirmed_at)"
psql "$DB" -X -v ON_ERROR_STOP=1 -c "insert into public.user_roles(user_id,role) values ('00000000-0000-0000-0000-0000000000a0','admin') on conflict do nothing"

for migration in 0015_admin_team_access.sql 0016_t14_service_role_grants.sql 0017_reporting_aggregation.sql 0019_order_code.sql; do
  psql "$DB" -X -v ON_ERROR_STOP=1 -f "supabase/migrations/$migration"
done

# Seed migration history through Supabase's own supported repair command, but ONLY on this
# localhost disposable DB. The SQL above proves these migrations really are present in schema.
for version in 0002 0003 0004 0005 0006 0007 0008 0009 0010 0012 0013 0014 0015 0016 0017 0019; do
  supabase migration repair "$version" --status applied --remote="$DB" --yes
done

# Assert the exact divergence to reproduce: 0019 is recorded; older 0018 is absent.
psql "$DB" -X -v ON_ERROR_STOP=1 -Atc "select case when exists (select 1 from supabase_migrations.schema_migrations where version='0019') and not exists (select 1 from supabase_migrations.schema_migrations where version='0018') then 'PASS: history has 0019 but is missing 0018' else 'FAIL: unexpected migration history' end" | grep -Fx "PASS: history has 0019 but is missing 0018"

supabase migration list --remote="$DB"

# This is the command under test: include-all should apply the sole missing local migration (0018)
# even though 0019 is already present in the target history.
supabase migration up --include-all --remote="$DB" --yes

psql "$DB" -X -v ON_ERROR_STOP=1 -Atc "select case when exists (select 1 from supabase_migrations.schema_migrations where version='0018') and exists (select 1 from supabase_migrations.schema_migrations where version='0019') then 'PASS: CLI recorded both 0018 and 0019' else 'FAIL: CLI did not reconcile 0018 after 0019' end" | grep -Fx "PASS: CLI recorded both 0018 and 0019"

supabase migration list --remote="$DB"
DATABASE_URL="$DB" bash tests/sql/run-one.sh tests/sql/claim-history-behaviour.sql
