#!/usr/bin/env bash
# Release gate for a staging → production promotion (Request #28, docs/runbooks/promotion.md step 4).
# Run on the release branch (cut from main) after bringing the tested staging commits into it:
#   bash tools/release/check-release.sh <tested-staging-sha> [<base>, default origin/main]
# PASS only when every file this release changes is byte-identical to the tested staging SHA, apart from the
# record-only files below (production-applied list, test chains), which are listed so the PR can explain them.
# Also lists what staging has that this release leaves out (for example a migration waiting for the owner),
# and prints the production config fingerprint (hash of the public project ref + payments mode; no key material).
set -Eeuo pipefail
tested="${1:?usage: check-release.sh <tested-staging-sha> [base]}"
base="${2:-origin/main}"
RECORD_ONLY='^(supabase/production-applied\.txt|tests/sql/fresh-db\.sh|tests/sql/run-suites\.sh)$'
git rev-parse --verify -q "$tested^{commit}" >/dev/null || { echo "FAIL  unknown tested SHA $tested"; exit 2; }
git rev-parse --verify -q "$base^{commit}" >/dev/null || { echo "FAIL  unknown base $base"; exit 2; }
blob() { git rev-parse -q --verify "$1:$2" 2>/dev/null || echo missing; }
fails=0; same=0; records=()
echo "release head  $(git rev-parse HEAD)"
echo "tested (staging) $(git rev-parse "$tested")"
echo "base (main)   $(git rev-parse "$base")"
while IFS= read -r f; do
  [ -z "$f" ] && continue
  if [ "$(blob HEAD "$f")" = "$(blob "$tested" "$f")" ]; then same=$((same+1)); continue; fi
  if [[ "$f" =~ $RECORD_ONLY ]]; then records+=("$f"); continue; fi
  echo "FAIL  $f differs from the tested staging SHA"; fails=$((fails+1))
done < <(git diff --name-only "$base" HEAD)
echo "same as tested: $same file(s)"
for f in "${records[@]+"${records[@]}"}"; do echo "RECORD  $f (record-only; explain in the PR)"; done
left=$(git diff --name-only HEAD "$tested" -- . ':!docs' ':!*.md' | while IFS= read -r f; do [[ "$f" =~ $RECORD_ONLY ]] || echo "$f"; done)
if [ -n "$left" ]; then echo "staging-only, not in this release:"; echo "$left" | sed 's/^/  /'; fi
ref=$(git show HEAD:supabase-config.js | sed -n '/var PRODUCTION/,/}/p' | grep -o 'https://[a-z0-9]*\.supabase\.co' | head -1 | sed 's#https://##; s#\.supabase\.co##')
mode=$(git show HEAD:release/payments-mode 2>/dev/null | tr -d '[:space:]')
echo "production fingerprint  $(printf '%s|%s' "$ref" "$mode" | sha256sum | cut -c1-16)  (ref ${ref:0:4}…, payments mode '$mode')"
if [ "$fails" -gt 0 ]; then echo "FAIL  $fails file(s) differ: this release is not what was tested"; exit 1; fi
echo "PASS  every released file equals the tested staging SHA"
