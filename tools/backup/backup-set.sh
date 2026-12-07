#!/usr/bin/env bash
# AZAL encrypted backup set (#31). Builds ONE set in an output folder:
#   <name>.tar.age      the encrypted set: app.dump + auth.dump (pg_dump custom format) + counts.json, encrypted with age
#   <name>.manifest.json  what the set holds: capture window, checksums, row counts, control totals, stated gaps
# Nothing readable leaves this script: the plaintext is built in a private temp folder and deleted on exit.
#
# Usage: BACKUP_DB_URL=... AZAL_BACKUP_RECIPIENT=age1... tools/backup/backup-set.sh <env-label> <out-dir>
#   env-label  production | staging | test  (written into the set name and the manifest)
# The recipient is a PUBLIC age key. The private key is never needed, held or seen here.
set -Eeuo pipefail
umask 077
here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
label="${1:?env label}"; out="${2:?out dir}"
db="${BACKUP_DB_URL:?BACKUP_DB_URL is not set}"
recipient="${AZAL_BACKUP_RECIPIENT:?AZAL_BACKUP_RECIPIENT (public age key) is not set}"
[[ "$label" =~ ^(production|staging|test)$ ]] || { echo "STOP: env label must be production, staging or test" >&2; exit 2; }
[[ "$recipient" == age1* ]] || { echo "STOP: the recipient is not an age public key" >&2; exit 2; }
command -v age >/dev/null || { echo "STOP: age is not installed" >&2; exit 2; }

work="$(mktemp -d)"; trap 'rm -rf "$work"' EXIT
mkdir -p "$out"
start="$(date -u +%Y-%m-%dT%H:%M:%SZ)"
name="azal-${label}-$(date -u +%Y%m%dT%H%MZ)"

# 1. Counts and control totals (read-only transaction).
psql "$db" -X -q -At -v ON_ERROR_STOP=1 -f "$here/manifest.sql" > "$work/counts.json"
python3 -c 'import json,sys; json.load(open(sys.argv[1]))' "$work/counts.json"

# 2. Two dumps. (a) app.dump: schema + data of what we own (public, supabase_migrations).
#    (b) auth.dump: DATA ONLY of auth and storage, whose tables Supabase itself creates on any project or
#    local stack; a restore loads (b) into that existing structure, then (a). Auth users are inside (password
#    hashes, never plaintext passwords), so the set is encrypted before it leaves.
pg_dump "$db" --format=custom --no-owner --no-privileges \
  --schema=public --schema=supabase_migrations --file="$work/app.dump"
pg_dump "$db" --format=custom --no-owner --no-privileges --data-only \
  --schema=auth --schema=storage \
  --exclude-table-data=auth.schema_migrations --exclude-table-data=storage.migrations \
  --file="$work/auth.dump"
# (Supabase's own migration-history rows for auth and storage are left out: the target writes its own.)
pg_restore --list "$work/app.dump" > /dev/null    # both dumps must be readable before they are encrypted
pg_restore --list "$work/auth.dump" > /dev/null
end="$(date -u +%Y-%m-%dT%H:%M:%SZ)"

# 3. One tar, checksummed in the clear, then encrypted to the owner's public key only.
tar -C "$work" -cf "$work/set.tar" app.dump auth.dump counts.json
plain_sha="$(sha256sum "$work/set.tar" | cut -d' ' -f1)"
app_sha="$(sha256sum "$work/app.dump" | cut -d' ' -f1)"; auth_sha="$(sha256sum "$work/auth.dump" | cut -d' ' -f1)"
age -r "$recipient" -o "$out/$name.tar.age" "$work/set.tar"
cipher_sha="$(sha256sum "$out/$name.tar.age" | cut -d' ' -f1)"

# 4. The ciphertext must name exactly one recipient (the owner) and must not contain the clear tar.
"$here/check-ciphertext.sh" "$out/$name.tar.age"

python3 - "$work/counts.json" "$out/$name.manifest.json" <<PY
import json, sys, os
counts = json.load(open(sys.argv[1]))
gaps = []
objs = counts.get("storage_objects_by_bucket") or {}
if any(v for v in objs.values()):
    gaps.append("Storage object FILES are not in this set (only their metadata rows); buckets holding files: " + ", ".join(sorted(k for k, v in objs.items() if v)))
gaps.append("Not in this set by design: secrets, Edge Function code (it is in git), pg_cron schedules and Auth settings (recorded by the #30 inventory)")
m = {
  "format": "azal-backup-set/1",
  "set": "$name",
  "environment": "$label",
  "capture_window_utc": {"start": "$start", "end": "$end"},
  "files": {
    "$name.tar.age": {"sha256": "$cipher_sha", "bytes": os.path.getsize("$out/$name.tar.age")},
  },
  "plaintext": {"set.tar_sha256": "$plain_sha", "app.dump_sha256": "$app_sha", "auth.dump_sha256": "$auth_sha",
                "dump_format": "pg_dump custom (-Fc): app.dump = public + supabase_migrations (schema + data); auth.dump = auth + storage (data only)",
                "dump_tool": os.popen("pg_dump --version").read().strip()},
  "encryption": {"tool": os.popen("age --version").read().strip(), "recipients": 1,
                 "recipient_public_key_prefix": "${recipient:0:12}"},
  "counts": counts,
  "stated_gaps": gaps,
  "valid": True,
}
json.dump(m, open(sys.argv[2], "w"), indent=2, sort_keys=True)
PY
echo "set=$name"
echo "bytes=$(stat -c %s "$out/$name.tar.age") tables=$(python3 -c 'import json,sys;print(len(json.load(open(sys.argv[1]))["counts"]["table_rows"]))' "$out/$name.manifest.json")"
