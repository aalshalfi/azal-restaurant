#!/usr/bin/env bash
# Rehearse the staging flow of docs/staging.md on a disposable PostgreSQL 16 on localhost only:
# guard -> bootstrap (production's recorded schema) -> supabase db push (only the candidates) -> behaviour.
set -Eeuo pipefail
: "${PGPASSWORD:=postgres}"
export PGPASSWORD

expect_exit() {  # expect_exit <code> <description> <command...>
  local want="$1" what="$2"; shift 2
  set +e; "$@" >/tmp/staging-flow.out 2>&1; local got=$?; set -e
  if [[ "$got" != "$want" ]]; then cat /tmp/staging-flow.out; echo "FAIL: $what (exit $got, expected $want)" >&2; exit 1; fi
  echo "PASS: $what"
}

# 1. The production project is refused in every URL shape, before any connection is attempted.
prod=nrnkhnmlgkjytyryinlj
expect_exit 3 "guard refuses the direct production URL" bash tools/staging/assert-not-production.sh "postgresql://postgres:x@db.$prod.supabase.co:5432/postgres"
expect_exit 3 "guard refuses the pooler production URL" bash tools/staging/assert-not-production.sh "postgresql://postgres.$prod:x@aws-0-ca-central-1.pooler.supabase.com:6543/postgres"
expect_exit 3 "guard refuses the production ref in capitals" bash tools/staging/assert-not-production.sh "${prod^^}"
expect_exit 2 "guard refuses an empty target" bash tools/staging/assert-not-production.sh ""
expect_exit 3 "bootstrap refuses production before connecting" env STAGING_DB_URL="postgresql://postgres:x@db.$prod.supabase.co:5432/postgres" bash tools/staging/bootstrap.sh

# 2. Bootstrap a fresh database into production's recorded schema.
createdb -h 127.0.0.1 -U postgres azal_staging_flow
DB='postgresql://postgres:postgres@127.0.0.1:5432/azal_staging_flow'
STAGING_DB_URL="$DB" bash tools/staging/bootstrap.sh --stub

manifest="$(grep -Ev '^[[:space:]]*(#|$)' supabase/production-applied.txt | cut -d_ -f1 | sort | paste -sd, -)"
recorded="$(psql "$DB" -X -Atc "select string_agg(version, ',' order by version) from supabase_migrations.schema_migrations")"
[[ "$manifest" == "$recorded" ]] || { echo "FAIL: history $recorded != manifest $manifest" >&2; exit 1; }
echo "PASS: migration history equals supabase/production-applied.txt"

# 3. The CLI must plan exactly the migrations production does not have, apply them, then be up to date.
want="$(comm -23 <(ls supabase/migrations | grep -E '^[0-9]+_.*\.sql$' | sort) <(grep -Ev '^[[:space:]]*(#|$)' supabase/production-applied.txt | sort) | paste -sd, -)"
plan="$(supabase db push --include-all --dry-run --remote="$DB" --yes --output-format json 2>/dev/null | python3 -c 'import json,sys; print(",".join(sorted(json.load(sys.stdin)["migrations"])))')"
[[ "$plan" == "$want" ]] || { echo "FAIL: dry run planned [$plan], expected [$want]" >&2; exit 1; }
echo "PASS: dry run plans only the candidates: $plan"
supabase db push --include-all --remote="$DB" --yes
after="$(supabase db push --include-all --dry-run --remote="$DB" --yes --output-format json 2>/dev/null | python3 -c 'import json,sys; print(len(json.load(sys.stdin)["migrations"]))')"
[[ "$after" == "0" ]] || { echo "FAIL: $after migration(s) still pending after push" >&2; exit 1; }
echo "PASS: staging is up to date after the push"

# 4. The result behaves: tip/receipt (0021, a candidate) and the menu seed.
DATABASE_URL="$DB" bash tests/sql/run-one.sh tests/sql/tip-receipt-behaviour.sql

# 5. Bootstrap never runs twice on one target.
expect_exit 4 "bootstrap refuses a non-empty database" env STAGING_DB_URL="$DB" bash tools/staging/bootstrap.sh --stub
dropdb -h 127.0.0.1 -U postgres azal_staging_flow
echo "PASS: staging flow rehearsal complete"
