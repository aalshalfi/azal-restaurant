#!/usr/bin/env bash
# Refuse any database URL or project ref that names the PRODUCTION project.
# Usage: tools/staging/assert-not-production.sh "<db url or project ref>"
# The production ref is read from supabase-config.js so there is exactly one place it is written.
set -Eeuo pipefail
here="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
target="${1:-}"
if [[ -z "$target" ]]; then
  echo "STOP: no staging target given (set STAGING_DB_URL)." >&2
  exit 2
fi
prod_ref="$(sed -n '/var PRODUCTION/,/};/s#.*https://\([a-z0-9]\{20\}\)\.supabase\.co.*#\1#p' "$here/supabase-config.js" | head -n1)"
if [[ ! "$prod_ref" =~ ^[a-z0-9]{20}$ ]]; then
  echo "STOP: could not read the production project ref from supabase-config.js." >&2
  exit 2
fi
if [[ "${target,,}" == *"$prod_ref"* ]]; then
  echo "STOP: this target is the PRODUCTION project ($prod_ref). Staging tools never touch production." >&2
  exit 3
fi
echo "OK: target is not the production project."
