#!/usr/bin/env bash
# Restore check (#31 validity, #33 Proof 1 seed): decrypt a set, check it against its manifest, restore it
# into an EMPTY target database, recount, and compare with the manifest. Prints OK or the differences.
#
# Usage: AGE_IDENTITY=<key file> RESTORE_DB_URL=<empty db> tools/backup/restore-check.sh <set.tar.age> <set.manifest.json>
# The identity is only ever: the owner's own key on his own machine, or a throwaway test key in CI.
# The target must be empty and must not be production or staging: this script refuses a supabase.co host.
set -Eeuo pipefail
umask 077
here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
set_file="${1:?set file}"; manifest="${2:?manifest}"
ident="${AGE_IDENTITY:?AGE_IDENTITY is not set}"; target="${RESTORE_DB_URL:?RESTORE_DB_URL is not set}"
if [[ "${target,,}" == *supabase.co* || "${target,,}" == *pooler.supabase.com* ]]; then
  echo "STOP: restore target is a hosted Supabase project. Restore checks run only into a local, empty database." >&2; exit 3
fi
work="$(mktemp -d)"; trap 'rm -rf "$work"' EXIT

want() { python3 -c 'import json,sys; m=json.load(open(sys.argv[1])); print(eval(sys.argv[2], {"m": m}))' "$manifest" "$1"; }
name="$(basename "$set_file")"
[[ "$(sha256sum "$set_file" | cut -d' ' -f1)" == "$(want "m['files']['$name']['sha256']")" ]] \
  || { echo "STOP: encrypted file checksum does not match the manifest" >&2; exit 5; }
age -d -i "$ident" -o "$work/set.tar" "$set_file"
[[ "$(sha256sum "$work/set.tar" | cut -d' ' -f1)" == "$(want "m['plaintext']['set.tar_sha256']")" ]] \
  || { echo "STOP: decrypted set checksum does not match the manifest" >&2; exit 5; }
tar -C "$work" -xf "$work/set.tar"

existing="$(psql "$target" -X -Atc "select (select count(*) from information_schema.tables where table_schema = 'public')
  + coalesce((select count(*) from auth.users), 0)")"
[[ "$existing" == 0 ]] || { echo "STOP: restore target is not empty (public tables + auth users = $existing)" >&2; exit 3; }
# The target already has Supabase's own auth and storage tables (a local stack, or tests/sql/supabase-stub.sql).
# Load their DATA first, then our schemas with their data (foreign keys to auth.users are created last).
pg_restore --dbname="$target" --no-owner --no-privileges --exit-on-error --single-transaction \
  --data-only --disable-triggers "$work/auth.dump"
# Every Postgres database already has the public schema: skip only that one CREATE SCHEMA line.
pg_restore --list "$work/app.dump" | grep -v -E '^[0-9]+; [0-9]+ [0-9]+ SCHEMA - public ' > "$work/app.list"
pg_restore --dbname="$target" --no-owner --no-privileges --exit-on-error --single-transaction \
  --use-list="$work/app.list" "$work/app.dump"

psql "$target" -X -q -At -v ON_ERROR_STOP=1 -f "$here/manifest.sql" > "$work/after.json"
python3 - "$work/counts.json" "$work/after.json" <<'PY'
import json, sys
a, b = json.load(open(sys.argv[1])), json.load(open(sys.argv[2]))
diffs = []
for k in ("table_rows", "orders", "points_ledger", "refund_requests", "storage_objects_by_bucket"):
    if k == "table_rows":
        for t in sorted(set(a[k]) | set(b[k])):
            if t in ("auth.schema_migrations", "storage.migrations"):
                continue   # platform migration history: the target's own, not restored
            if t in a[k] and a[k].get(t) != b[k].get(t):
                diffs.append(f"{t}: set {a[k].get(t)} restored {b[k].get(t)}")
    elif a.get(k) != b.get(k):
        diffs.append(f"{k}: set {a.get(k)} restored {b.get(k)}")
if diffs:
    print("RESTORE CHECK FAILED"); [print(" ", d) for d in diffs]; sys.exit(6)
print(f"RESTORE CHECK OK: {len(a['table_rows'])} tables, {sum(v for v in a['table_rows'].values())} rows, "
      f"orders and points-ledger control totals equal")
PY
