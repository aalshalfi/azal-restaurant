#!/usr/bin/env bash
# Build a fresh, EMPTY staging database into a schema twin of production, once.
#
#   STAGING_DB_URL='postgresql://...' tools/staging/bootstrap.sh [--stub] [--no-seed]
#
# What it does, in order:
#   1. refuses the production project (tools/staging/assert-not-production.sh);
#   2. refuses any database that already has tables in `public` (it never runs twice on one target);
#   3. applies the 0001 baseline, then every migration in supabase/production-applied.txt, in that order;
#   4. records those versions in supabase_migrations.schema_migrations, so `supabase db push` afterwards
#      applies only what production does not have yet (the candidates under test);
#   5. loads the provisional menu seed (the same illustrative dishes and prices production shows).
#
# --stub     plain PostgreSQL only (CI or a throwaway local cluster): first loads tests/sql/supabase-stub.sql,
#            a stand-in for Supabase's roles and auth schema. Never use it on a real Supabase project.
# --no-seed  skip the menu seed.
#
# Needs: psql (PostgreSQL 16 client). Touches only the database in STAGING_DB_URL.
set -Eeuo pipefail

root="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
stub=0
seed=1
for arg in "$@"; do
  case "$arg" in
    --stub) stub=1 ;;
    --no-seed) seed=0 ;;
    *) echo "Unknown option: $arg" >&2; exit 2 ;;
  esac
done

db="${STAGING_DB_URL:-}"
"$root/tools/staging/assert-not-production.sh" "$db"
command -v psql >/dev/null 2>&1 || { echo "STOP: psql is required." >&2; exit 2; }

run() { psql "$db" -X -q -v ON_ERROR_STOP=1 "$@"; }

existing="$(psql "$db" -X -Atc "select count(*) from information_schema.tables where table_schema = 'public'")"
if [[ "$existing" != "0" ]]; then
  echo "STOP: the target already has $existing table(s) in public. Bootstrap runs only on an empty database." >&2
  echo "      For a staging project that is already bootstrapped, use the 'Staging migrations' workflow." >&2
  exit 4
fi

mapfile -t migrations < <(grep -Ev '^[[:space:]]*(#|$)' "$root/supabase/production-applied.txt")
for m in "${migrations[@]}"; do
  [[ -f "$root/supabase/migrations/$m" ]] || { echo "STOP: listed migration not found: $m" >&2; exit 2; }
done

if (( stub )); then
  echo "-> Supabase stand-in (plain PostgreSQL only)"
  run -f "$root/tests/sql/supabase-stub.sql"
fi

# 0015 requires the owner identity (info@azalrestaurant.com, hard-coded in 0015) as the sole Admin.
# On a real Supabase project the owner creates that user first in the staging dashboard
# (Authentication -> Users -> Add user), so it is a normal sign-in-able account on STAGING only.
# On plain PostgreSQL (--stub) a password-less stand-in row is inserted instead.
owner_email="info@azalrestaurant.com"
owner_count="$(psql "$db" -X -Atc "select count(*) from auth.users where lower(email) = '$owner_email'")"
if [[ "$owner_count" == "0" ]]; then
  if (( stub )); then
    run -c "insert into auth.users (id, email, email_confirmed_at) values ('00000000-0000-0000-0000-0000000000a0', '$owner_email', now())"
  else
    echo "STOP: create the user $owner_email in the STAGING project first (Authentication -> Users -> Add user)." >&2
    echo "      Nothing has been changed. Run bootstrap again afterwards." >&2
    exit 5
  fi
fi
echo "-> 0001 baseline"
run -f "$root/docs/schema-reference/0001_azal_staging_baseline.sql"

for m in "${migrations[@]}"; do
  if [[ "$m" == 0015_* ]]; then
    run -c "insert into public.user_roles (user_id, role) select id, 'admin' from auth.users where lower(email) = '$owner_email' on conflict do nothing"
  fi
  echo "-> $m"
  run -f "$root/supabase/migrations/$m"
done

echo "-> migration history (so the Supabase CLI knows what is already applied)"
run <<'SQL'
create schema if not exists supabase_migrations;
create table if not exists supabase_migrations.schema_migrations (version text primary key, statements text[], name text);
SQL
for m in "${migrations[@]}"; do
  version="${m%%_*}"; name="${m#*_}"; name="${name%.sql}"
  run -c "insert into supabase_migrations.schema_migrations (version, name) values ('$version', '$name') on conflict (version) do nothing"
done

if (( seed )); then
  echo "-> provisional menu seed (illustrative dishes and prices, as on production)"
  run -f "$root/supabase/seed/azal-menu-provisional.sql"
fi

echo "DONE: staging matches production's recorded schema (${#migrations[@]} migrations after the baseline)."
echo "Next: run the 'Staging migrations' workflow (or supabase db push --include-all) for the candidates."
