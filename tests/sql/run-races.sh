#!/usr/bin/env bash
# Two-session race tests on disposable PostgreSQL 16 databases (Claude, 2026-11-29).
# Each race starts session A in the background (it holds its transaction open), starts session B ~0.4 s later,
# and then asserts the exact outcome the README documents. Before this script the race files existed but
# nothing ran them, so a regression in a lock would have passed CI.
# Usage: PGHOST=127.0.0.1 PGUSER=postgres bash tests/sql/run-races.sh
# Never point this at a real database: it drops and recreates the databases it names.
set -Eeuo pipefail
here="$(cd "$(dirname "$0")/../.." && pwd)"
cd "$here"
fails=0
tmp="$(mktemp -d)"; trap 'rm -rf "$tmp"' EXIT
check() { if [[ "$2" == "$3" ]]; then echo "PASS  $1"; else echo "FAIL  $1  (got '$2', want '$3')"; fails=$((fails+1)); fi; }
q() { psql -d "$1" -X -A -t -q -c "$2"; }
# race <db> <fileA> <fileB> <outA> <outB>: A in the background, B 0.4 s later, wait for both.
race() {
  psql -d "$1" -X -A -t -q -f "$2" >"$4" 2>&1 & local pa=$!
  sleep 0.4
  psql -d "$1" -X -A -t -q -f "$3" >"$5" 2>&1 || true
  wait "$pa" || true
}

echo "===== 0004 same-key order retry (ordering-concurrency.sql in two sessions)"
db=azal_race_ordering
bash tests/sql/fresh-db.sh "$db" 0002 0003 0004 >/dev/null 2>&1
DATABASE_URL="postgresql:///$db" bash tests/sql/run-one.sh tests/sql/ordering-behaviour.sql >"$tmp/ordering.log" 2>&1 \
  || { cat "$tmp/ordering.log"; echo "FAIL  ordering-behaviour fixtures"; exit 1; }
race "$db" tests/sql/ordering-concurrency.sql tests/sql/ordering-concurrency.sql "$tmp/oa" "$tmp/ob"
check "first session places the order (replayed=false)" "$(grep -E '^(true|false)$' "$tmp/oa" | tr -d '\n')" "false"
check "second session waits and replays it (replayed=true)" "$(grep -E '^(true|false)$' "$tmp/ob" | tr -d '\n')" "true"
check "exactly one order exists for that key" "$(q "$db" "select count(*) from public.orders where idempotency_key='conc-key-00000000001'")" "1"

echo "===== 0007 two payments spending the same 10,000 points (points-redeem-race-*.sql), with 0022 applied"
db=azal_race_points
bash tests/sql/fresh-db.sh "$db" 0002 0003 0004 0006 0007 0022 >/dev/null 2>&1
psql -d "$db" -X -q -v ON_ERROR_STOP=1 -f tests/sql/points-redeem-race-setup.sql >/dev/null
race "$db" tests/sql/points-redeem-race-a.sql tests/sql/points-redeem-race-b.sql "$tmp/pa" "$tmp/pb"
check "session A pays" "$(grep -E '^paid$' "$tmp/pa" | tr -d '\n')" "paid"
check "session B is refused for lack of points" "$(grep -c 'points_insufficient' "$tmp/pb")" "1"
check "exactly one redemption is in the ledger" "$(q "$db" "select count(*) from public.points_ledger where entry_type='redeem'")" "1"
check "exactly one order is paid" "$(q "$db" "select count(*) from public.orders where payment_status='paid'")" "1"

echo "===== 0005 two bookings for the last seats (reservations-concurrency-*.sql)"
db=azal_race_seats
bash tests/sql/fresh-db.sh "$db" 0002 0003 0004 0005 >/dev/null 2>&1
psql -d "$db" -X -q -v ON_ERROR_STOP=1 -f tests/sql/reservations-concurrency-setup.sql >/dev/null
race "$db" tests/sql/reservations-concurrency-a.sql tests/sql/reservations-concurrency-b.sql "$tmp/ra" "$tmp/rb"
check "session A books 8 of 10 seats" "$(grep -E '^[a-z_]+$' "$tmp/ra" | grep -v -E '^(BEGIN|COMMIT)$' | tr -d '\n')" "confirmed"
check "session B waits and is refused: slot_full" "$(grep -c 'ERROR:  slot_full' "$tmp/rb")" "1"
check "exactly one booking exists" "$(q "$db" "select count(*) from public.reservations where branch_slug='cc'")" "1"

echo "===== 0005 throttle races: 10th booking / 10th cancel guess from one IP (reservations-race-*.sql)"
db=azal_race_throttle
bash tests/sql/fresh-db.sh "$db" 0002 0003 0004 0005 >/dev/null 2>&1
psql -d "$db" -X -q -v ON_ERROR_STOP=1 -f tests/sql/reservations-race-setup.sql >/dev/null
race "$db" tests/sql/reservations-race-book-a.sql tests/sql/reservations-race-book-b.sql "$tmp/ba" "$tmp/bb"
check "booking A is confirmed" "$(grep -o 'book-a .*' "$tmp/ba" | tr -d '\n')" "book-a confirmed"
check "booking B is rate limited (limit 10 per IP per hour holds)" "$(grep -o 'book-b .*' "$tmp/bb" | tr -d '\n')$(grep -o 'ERROR:  rate_limited' "$tmp/bb" | head -1)" "ERROR:  rate_limited"
race "$db" tests/sql/reservations-race-cancel-a.sql tests/sql/reservations-race-cancel-b.sql "$tmp/ca" "$tmp/cb"
check "cancel guess A is a miss" "$(grep -o 'cancel-a .*' "$tmp/ca" | tr -d '\n')" "cancel-a not_found"
check "cancel guess B is rate limited (limit 10 per IP per 15 min holds)" "$(grep -o 'cancel-b .*' "$tmp/cb" | tr -d '\n')$(grep -o 'ERROR:  rate_limited' "$tmp/cb" | head -1)" "ERROR:  rate_limited"

for d in azal_race_ordering azal_race_points azal_race_seats azal_race_throttle; do dropdb --if-exists "$d"; done
if (( fails > 0 )); then echo "ERROR: $fails race assertion(s) failed" >&2; exit 1; fi
echo "PASS: all two-session races"
