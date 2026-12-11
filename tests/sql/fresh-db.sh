#!/usr/bin/env bash
# Build ONE disposable PostgreSQL 16 database with the Supabase stub, the 0001 baseline and the given
# migrations, applied in the order given (repeat a name to prove it is idempotent). Prints nothing on success.
# Usage: PGHOST=127.0.0.1 PGUSER=postgres bash tests/sql/fresh-db.sh <dbname> [0002 0003 ... | admin | path.sql | full]
#   "admin" inserts the info@ admin row that 0015 requires; a path ending in .sql is applied as a fixture.
#   "full" = the whole chain in the order the owner's database ran it (0019 before 0018), with the
#   admin row 0015 needs, then 0022, 0023 (owner order: 0022 first), 0024, 0025, 0026, 0027, 0028 and 0029, through 0048, then 0050, 0049, 0051 and 0052 (0049 is staging-only).
#   "full-before-0051" / "full-before-0052" = the same chain stopped just before that migration (for pinning tests).
# Never point this at a real database: it drops and recreates <dbname>.
set -Eeuo pipefail
db="$1"; shift
here="$(cd "$(dirname "$0")/../.." && pwd)"
dropdb --if-exists "$db" >/dev/null
createdb "$db"
run() { psql -d "$db" -X -q -v ON_ERROR_STOP=1 "$@" >/dev/null; }
run -f "$here/tests/sql/supabase-stub.sql"
run -f "$here/docs/schema-reference/0001_azal_staging_baseline.sql"
if [[ "${1:-}" == "full" || "${1:-}" == full-before-* ]]; then
  mode="$1"
  shift
  full_chain=(0002 0003 0004 0005 0006 0007 0008 0009 0010 0012 0013 0014 admin 0015 0016 0017 0019 0018 0020 0021 0022 0023 0024 0025 0026 0027 0028 0029 0030 0031 0032 0033 0034 0035 0036 0037 0038 0039 0040 0041 0042 0043 0044 0045 0046 0047 0048 0050 0049 0051 0052)
  if [[ "$mode" == full-before-* ]]; then
    stop="${mode#full-before-}"; cut=()
    for m in "${full_chain[@]}"; do [[ "$m" == "$stop" ]] && break; cut+=("$m"); done
    full_chain=("${cut[@]}")
  fi
  set -- "${full_chain[@]}" "$@"
fi
for m in "$@"; do
  if [[ "$m" == "admin" ]]; then
    run -c "insert into auth.users(id,email,email_confirmed_at) values ('00000000-0000-0000-0000-0000000000a0','info@azalrestaurant.com',now()) on conflict (id) do nothing"
    run -c "insert into public.user_roles(user_id,role) values ('00000000-0000-0000-0000-0000000000a0','admin') on conflict do nothing"
    continue
  fi
  if [[ "$m" == *.sql ]]; then run -f "$here/$m"; continue; fi   # a fixture file, e.g. tests/sql/member-number-seed.sql
  f=$(ls "$here"/supabase/migrations/"$m"_*.sql)
  run -f "$f"
done
