#!/usr/bin/env bash
# Every SQL behaviour suite that the older CI steps never ran, each on its own fresh PostgreSQL 16 database
# with the migration chain its header documents (Claude, 2026-11-29). CI runs this; so can anyone locally.
#
# Two kinds of run:
#   * the suite on the chain it was written for, so each migration's own promises keep holding;
#   * the suites that still describe today's behaviour, again on the FULL chain (0002..0024), so a later
#     migration cannot quietly break an earlier promise. Older suites that pin behaviour a later migration
#     deliberately changed (for example "a guest needs no phone", changed by 0010) run on their own chain only.
#
# Usage: PGHOST=127.0.0.1 PGUSER=postgres bash tests/sql/run-suites.sh
# Never point this at a real database: it drops and recreates the databases it names.
set -Eeuo pipefail
here="$(cd "$(dirname "$0")/../.." && pwd)"
cd "$here"
fails=0
log="$(mktemp)"; trap 'rm -f "$log"' EXIT
PRE22=(0002 0003 0004 0005 0006 0007 0008 0009 0010 0012 0013 0014 admin 0015 0016 0017 0019 0018 0020 0021)

# suite <label> <behaviour file> <chain...>
suite() {
  local label="$1" file="$2"; shift 2
  local db="azal_suite_$(echo "$label" | tr -c 'a-z0-9' '_')"
  bash tests/sql/fresh-db.sh "$db" "$@" >"$log" 2>&1 || { cat "$log"; echo "FAIL  $label: could not build the chain"; fails=$((fails+1)); return; }
  if DATABASE_URL="postgresql:///$db" bash tests/sql/run-one.sh "$file" >"$log" 2>&1; then
    echo "PASS  $label: $(grep -c '^ *PASS  ' "$log") checks ($file)"
  else
    grep -E 'FAIL  |ERROR' "$log" | head -20; echo "FAIL  $label ($file)"; fails=$((fails+1))
  fi
  dropdb --if-exists "$db"
}

echo "===== each suite on the chain it was written for"
suite review        tests/sql/review-behaviour.sql         0002
suite ordering      tests/sql/ordering-behaviour.sql       0002 0003 0004
suite reservations  tests/sql/reservations-behaviour.sql   0002 0003 0004 0005 0005
suite profile       tests/sql/profile-behaviour.sql        0002 0003 0008 0008
suite contact-phone tests/sql/contact-phone-behaviour.sql  0002 0003 0004 0005 0006 0007 0008 0009 0010 0010
suite order-detail  tests/sql/order-detail-rls.sql         0002 0003 0004 0006
suite member-number tests/sql/member-number-behaviour.sql  0002 0003 0004 0005 0006 0007 0008 0009 0010 tests/sql/member-number-seed.sql 0013 0013

echo "===== P2 staging assertions (supabase/tests, self-rolling-back)"
db=azal_suite_p2
bash tests/sql/fresh-db.sh "$db" 0002 >/dev/null 2>&1
if psql -d "$db" -X -q -v ON_ERROR_STOP=1 -f supabase/tests/p2_fix_assertions.sql >"$log" 2>&1; then echo "PASS  p2 assertions"; else cat "$log"; echo "FAIL  p2 assertions"; fails=$((fails+1)); fi
dropdb --if-exists "$db"

echo "===== the full chain, 0022, 0023 and 0024 included"
suite full-reservations  tests/sql/reservations-behaviour.sql          full
suite full-profile       tests/sql/profile-behaviour.sql               full
suite full-contact-phone tests/sql/contact-phone-behaviour.sql         full
suite full-order-detail  tests/sql/order-detail-rls.sql                full
suite full-tip-receipt   tests/sql/tip-receipt-behaviour.sql           full
suite full-menu-manager  tests/sql/menu-manager-behaviour.sql          full
suite prod-menu-manager  tests/sql/menu-manager-behaviour.sql          0002 0003 0004 0006 0007 0008 0009 0010 0012 0013 0014 admin 0015 0016 0017 0019 0018 0020 0024 0024
suite full-cancel-refund tests/sql/cancel-refund-points-behaviour.sql     full
suite prod-cancel-refund tests/sql/cancel-refund-points-behaviour.sql     0002 0003 0004 0006 0007 0008 0009 0010 0012 0013 0014 admin 0015 0016 0017 0019 0018 0020 0024 0025 0025
# Production's menu as it really is: the staging sample, then the provisional seed AS IT WAS before 2026-11-30
# (without the slug-freeing update), which left five dishes under retired sample ids. 0026 must repair that;
# the fixed seed must not produce it in the first place.
OLDSEED=tests/sql/.seed-before-0026.sql
sed '/^update public.menu_items set slug = slug || .-sample-retired./,/^ where id::text like/d' supabase/seed/azal-menu-provisional.sql >"$OLDSEED"
trap 'rm -f "$log" "$here/$OLDSEED"' EXIT
PRODMENU=(0002 0003 0004 0006 0007 0008 0009 0010 0012 0013 0014 admin 0015 0016 0017 0019 0018 0020 supabase/seed/staging-sample-menu.sql "$OLDSEED" 0024 0025)
suite prod-menu-repair   tests/sql/menu-identity-repair-behaviour.sql  "${PRODMENU[@]}" 0026 0026
suite seed-fixed-no-0026 tests/sql/menu-identity-repair-behaviour.sql  0002 0003 0004 0006 0007 0008 0009 0010 0012 0013 0014 admin 0015 0016 0017 0019 0018 0020 supabase/seed/staging-sample-menu.sql supabase/seed/azal-menu-provisional.sql 0024 0025
suite prod-pause-ready-by tests/sql/pause-ready-by-behaviour.sql  0002 0003 0004 0006 0007 0008 0009 0010 0012 0013 0014 admin 0015 0016 0017 0019 0018 0020 0024 0025 0026 0027 0027
suite full-pause-ready-by tests/sql/pause-ready-by-behaviour.sql  full
suite prod-asap-reject  tests/sql/asap-reject-behaviour.sql  0002 0003 0004 0006 0007 0008 0009 0010 0012 0013 0014 admin 0015 0016 0017 0019 0018 0020 0024 0025 0026 0027 0028 0028
suite full-asap-reject  tests/sql/asap-reject-behaviour.sql  full
suite prod-partial      tests/sql/partial-availability-behaviour.sql  0002 0003 0004 0006 0007 0008 0009 0010 0012 0013 0014 admin 0015 0016 0017 0019 0018 0020 0024 0025 0026 0027 0028 0029 0029
suite full-partial      tests/sql/partial-availability-behaviour.sql  full
suite prod-auto-ready   tests/sql/auto-ready-behaviour.sql  0002 0003 0004 0006 0007 0008 0009 0010 0012 0013 0014 admin 0015 0016 0017 0019 0018 0020 0024 0025 0026 0027 0028 0029 0030 0030
suite full-auto-ready   tests/sql/auto-ready-behaviour.sql  full
suite prod-tracking     tests/sql/order-tracking-behaviour.sql  0002 0003 0004 0006 0007 0008 0009 0010 0012 0013 0014 admin 0015 0016 0017 0019 0018 0020 0024 0025 0026 0027 0028 0029 0030 0031 0031
suite full-tracking     tests/sql/order-tracking-behaviour.sql  full
# 0036: the seed places and accepts the 810040-shaped order BEFORE 0036, so 0036's repair is tested too.
suite prod-scheduled-slot tests/sql/scheduled-slot-behaviour.sql  0002 0003 0004 0006 0007 0008 0009 0010 0012 0013 0014 admin 0015 0016 0017 0019 0018 0020 0024 0025 0026 0027 0028 0029 0030 0031 0032 tests/sql/scheduled-slot-seed.sql 0036 0036
suite full-scheduled-slot tests/sql/scheduled-slot-behaviour.sql  0002 0003 0004 0005 0006 0007 0008 0009 0010 0012 0013 0014 admin 0015 0016 0017 0019 0018 0020 0021 0022 0023 0024 0025 0026 0027 0028 0029 0030 0031 0032 0033 0034 tests/sql/scheduled-slot-seed.sql 0036
suite prod-email-sender   tests/sql/email-sender-behaviour.sql  0002 0003 0004 0006 0007 0008 0009 0010 0012 0013 0014 admin 0015 0016 0017 0019 0018 0020 0024 0025 0026 0027 0028 0029 0030 0031 0032 0033 0033
suite full-email-sender   tests/sql/email-sender-behaviour.sql  full
suite full-stripe-refunds tests/sql/stripe-refunds-behaviour.sql  full 0034 0052
# 0052: points re-checked under lock on a Stripe payment, kitchen reject refunds, extra payments refunded. Applied twice.
suite full-payment-refund-fixes tests/sql/payment-refund-fixes-behaviour.sql full 0052
suite prod-email-fixes    tests/sql/email-fixes-behaviour.sql  0002 0003 0004 0006 0007 0008 0009 0010 0012 0013 0014 admin 0015 0016 0017 0019 0018 0020 0024 0025 0026 0027 0028 0029 0030 0031 0032 0033 0035 0035
suite full-email-fixes    tests/sql/email-fixes-behaviour.sql  full
# 0037: production gets 0005 and 0037 together; the seed books a table BEFORE 0037 so the backlog rule is tested.
suite prod-reservation-emails tests/sql/reservation-emails-behaviour.sql  0002 0003 0004 0006 0007 0008 0009 0010 0012 0013 0014 admin 0015 0016 0017 0019 0018 0020 0024 0025 0026 0027 0028 0029 0030 0031 0032 0033 0035 0036 0021 0022 0023 0005 tests/sql/reservation-emails-seed.sql 0037 0037
suite full-reservation-emails tests/sql/reservation-emails-behaviour.sql  0002 0003 0004 0005 0006 0007 0008 0009 0010 0012 0013 0014 admin 0015 0016 0017 0019 0018 0020 0021 0022 0023 0024 0025 0026 0027 0028 0029 0030 0031 0032 0033 0034 0035 0036 tests/sql/reservation-emails-seed.sql 0037
# 0038: the Management "Bookings" screen (host list, close a day, manager may seat).
suite prod-reservation-host tests/sql/reservation-host-behaviour.sql  0002 0003 0004 0006 0007 0008 0009 0010 0012 0013 0014 admin 0015 0016 0017 0019 0018 0020 0024 0025 0026 0027 0028 0029 0030 0031 0032 0033 0035 0036 0021 0022 0023 0005 0037 0038 0038
# The 0038 suite pins 0038 as built (Admin and manager could host). 0044 moves hosting to the kitchen, so it runs on the chain up to 0043.
suite full-reservation-host tests/sql/reservation-host-behaviour.sql  0002 0003 0004 0005 0006 0007 0008 0009 0010 0012 0013 0014 admin 0015 0016 0017 0019 0018 0020 0021 0022 0023 0024 0025 0026 0027 0028 0029 0030 0031 0032 0033 0034 0035 0036 0037 0038 0039 0040 0041 0042 0043
suite prod-offers-reorder tests/sql/member-offers-reorder-behaviour.sql  0002 0003 0004 0006 0007 0008 0009 0010 0012 0013 0014 admin 0015 0016 0017 0019 0018 0020 0024 0025 0026 0027 0028 0029 0030 0031 0032 0032
suite full-offers-reorder tests/sql/member-offers-reorder-behaviour.sql  full
suite full-track-options  tests/sql/track-options-behaviour.sql  full 0039
suite full-no-slot-cap   tests/sql/no-slot-cap-behaviour.sql  full 0040
suite full-photo-fail    tests/sql/photo-failures-behaviour.sql  full 0041
suite full-guest-points  tests/sql/track-guest-points-behaviour.sql  full 0042
# 0043: the kitchen header learns who paused (as a role) and when (Request #41, Decision 18).
suite full-pause-info    tests/sql/pause-info-behaviour.sql   full 0043
# 0044: bookings move into the Kitchen; Management keeps a report (Request #44, Decision 17).
suite full-kitchen-bookings tests/sql/kitchen-bookings-behaviour.sql  full 0044
# 0045: Management can set a team member password; the owner changes their own (owner, 2026-12-07).
suite full-team-password tests/sql/team-password-behaviour.sql full
# 0046: kitchen print jobs, step S1 of PRINT-APP-1 (Request #52): one ticket per accepted order, leases, reprints.
suite full-print-jobs    tests/sql/print-jobs-behaviour.sql   full 0046
# 0047: the kitchen's Sales section: today, this week and this month (owner, 2026-12-07).
suite full-kitchen-sales tests/sql/kitchen-sales-behaviour.sql full 0047
# CONFIG-1a: business profile table/functions, plus a second application to prove migration idempotency.
suite full-business-profile tests/sql/business-profile-behaviour.sql full
suite full-business-profile-twice tests/sql/business-profile-behaviour.sql full 0051
# 0048: the Kitchen's order actions refuse a Management-only (Admin) identity (Request #44 remainder).
suite full-kitchen-admin-deny tests/sql/kitchen-admin-deny-behaviour.sql full
# 0048 v2 on production's own apply order (supabase/production-applied.txt), run twice: it must guard and stay idempotent.
suite prod-kitchen-admin-deny tests/sql/kitchen-admin-deny-behaviour.sql 0002 0003 0004 0006 0007 0008 0009 0010 0012 0013 0014 admin 0015 0016 0017 0019 0018 0020 0024 0025 0026 0027 0028 0029 0030 0031 0032 0033 0035 0036 0021 0022 0023 0005 0037 0038 0039 0040 0041 0042 0043 0044 0045 0046 0047 0050 0048 0048
# 0050: one rule for pickup times; the checkout's list comes from pickup_plan (launch plan P1-2, PR #192).
suite full-pickup-slots  tests/sql/pickup-slots-behaviour.sql  full
suite twice-pickup-slots tests/sql/pickup-slots-behaviour.sql  0002 0003 0004 0005 0006 0007 0008 0009 0010 0012 0013 0014 admin 0015 0016 0017 0019 0018 0020 0021 0022 0023 0024 0025 0026 0027 0028 0029 0030 0031 0032 0033 0034 0035 0036 0037 0038 0039 0040 0041 0042 0043 0044 0045 0046 0047 0048 0050 0050
# 0049: a staff identity is never a Majlis member, checked at use; a staff role retires the membership (#44 item 1).
suite full-staff-not-member tests/sql/staff-not-member-behaviour.sql full
suite full-pay-guard     tests/sql/test-payments-guard-behaviour.sql   full 0022
suite full-pay-live-mode tests/sql/test-payments-guard-live-mode.sql   full
suite pay-guard-on-live  tests/sql/test-payments-guard-apply.sql       "${PRE22[@]}"

echo "===== pinning: without 0050 the pickup-slots suite must FAIL (the page has no server list; Saturday 11:30 offered)"
db=azal_suite_pin50
bash tests/sql/fresh-db.sh "$db" 0002 0003 0004 0005 0006 0007 0008 0009 0010 0012 0013 0014 admin 0015 0016 0017 0019 0018 0020 0021 0022 0023 0024 0025 0026 0027 0028 0029 0030 0031 0032 0033 0034 0035 0036 0037 0038 0039 0040 0041 0042 0043 0044 0045 0046 0047 0048 >/dev/null 2>&1
if DATABASE_URL="postgresql:///$db" bash tests/sql/run-one.sh tests/sql/pickup-slots-behaviour.sql >"$log" 2>&1; then
  echo "FAIL  the pickup-slots suite passed WITHOUT 0050, so it does not pin the fix"; fails=$((fails+1))
elif grep -q 'ERROR:  function public.azal_pickup_plan_at(text, timestamp with time zone) does not exist' "$log"; then
  echo "PASS  without 0050, there is no server list for the checkout (the page falls back to 11:00-21:00 every day)"
else
  grep -E 'FAIL  |ERROR' "$log" | head; echo "FAIL  the pickup-slots suite failed without 0050, but not for the expected reason"; fails=$((fails+1))
fi
dropdb --if-exists "$db"

echo "===== pinning: without 0022 the guard suite must FAIL (a fake token pays a real order)"
db=azal_suite_pin22
bash tests/sql/fresh-db.sh "$db" "${PRE22[@]}" >/dev/null 2>&1
pin="$(mktemp --suffix=.sql)"; sed '/^\\ir /d' tests/sql/test-payments-guard-behaviour.sql >"$pin"
if DATABASE_URL="postgresql:///$db" bash tests/sql/run-one.sh "$pin" >"$log" 2>&1; then
  echo "FAIL  the guard suite passed WITHOUT 0022, so it does not pin the fix"; fails=$((fails+1))
elif grep -q 'FAIL  latched: tok_test_ok is refused although mode is test  (got ok' "$log"; then
  echo "PASS  without 0022, tok_test_ok still pays after a real provider arrived (the hole 0022 closes)"
else
  grep -E 'FAIL  |ERROR' "$log" | head; echo "FAIL  the guard suite failed without 0022, but not for the expected reason"; fails=$((fails+1))
fi
rm -f "$pin"; dropdb --if-exists "$db"

echo "===== pinning: without 0037 the reservation-email suite must FAIL (booking emails are never claimed)"
db=azal_suite_pin37
bash tests/sql/fresh-db.sh "$db" 0002 0003 0004 0006 0007 0008 0009 0010 0012 0013 0014 admin 0015 0016 0017 0019 0018 0020 0024 0025 0026 0027 0028 0029 0030 0031 0032 0033 0035 0036 0021 0022 0023 0005 tests/sql/reservation-emails-seed.sql >/dev/null 2>&1
pin="$(mktemp --suffix=.sql)"; sed '/^\\ir /d' tests/sql/reservation-emails-behaviour.sql >"$pin"
if DATABASE_URL="postgresql:///$db" bash tests/sql/run-one.sh "$pin" >"$log" 2>&1; then
  echo "FAIL  the reservation-email suite passed WITHOUT 0037, so it does not pin the fix"; fails=$((fails+1))
elif grep -q 'FAIL  anon cannot claim  (got function public.azal_reservation_email_claim(integer) does not exist' "$log"; then
  echo "PASS  without 0037, booking emails have no sender door: every reservation_outbox row waits forever (the gap 0037 closes)"
else
  grep -E 'FAIL  |ERROR' "$log" | head; echo "FAIL  the reservation-email suite failed without 0037, but not for the expected reason"; fails=$((fails+1))
fi
rm -f "$pin"; dropdb --if-exists "$db"

echo "===== pinning: without 0038 the host suite must FAIL (no Bookings screen data, managers cannot seat)"
db=azal_suite_pin38
bash tests/sql/fresh-db.sh "$db" 0002 0003 0004 0006 0007 0008 0009 0010 0012 0013 0014 admin 0015 0016 0017 0019 0018 0020 0024 0025 0026 0027 0028 0029 0030 0031 0032 0033 0035 0036 0021 0022 0023 0005 0037 >/dev/null 2>&1
if DATABASE_URL="postgresql:///$db" bash tests/sql/run-one.sh tests/sql/reservation-host-behaviour.sql >"$log" 2>&1; then
  echo "FAIL  the host suite passed WITHOUT 0038, so it does not pin the change"; fails=$((fails+1))
elif grep -q 'FAIL  the branch manager reads it  (got function public.azal_host_bookings' "$log"; then
  echo "PASS  without 0038, the Bookings screen has no data door"
else
  grep -E 'FAIL  |ERROR' "$log" | head; echo "FAIL  the host suite failed without 0038, but not for the expected reason"; fails=$((fails+1))
fi
dropdb --if-exists "$db"

echo "===== pinning: without 0026 the menu repair suite must FAIL (five dishes refused at checkout)"
db=azal_suite_pin26
bash tests/sql/fresh-db.sh "$db" "${PRODMENU[@]}" >/dev/null 2>&1
if DATABASE_URL="postgresql:///$db" bash tests/sql/run-one.sh tests/sql/menu-identity-repair-behaviour.sql >"$log" 2>&1; then
  echo "FAIL  the repair suite passed WITHOUT 0026, so it does not pin the fix"; fails=$((fails+1))
elif grep -q 'FAIL  an order with the five repaired dishes is accepted  (got item_unavailable' "$log"; then
  echo "PASS  without 0026, an order with Lamb Mandi, Hummus or Adeni Chai is refused (production's bug)"
else
  grep -E 'FAIL  |ERROR' "$log" | head; echo "FAIL  the repair suite failed without 0026, but not for the expected reason"; fails=$((fails+1))
fi
dropdb --if-exists "$db"

echo "===== pinning: without 0028 the ASAP/reject suite must FAIL (an accepted order can be rejected)"
db=azal_suite_pin28
bash tests/sql/fresh-db.sh "$db" 0002 0003 0004 0006 0007 0008 0009 0010 0012 0013 0014 admin 0015 0016 0017 0019 0018 0020 0024 0025 0026 0027 >/dev/null 2>&1
if DATABASE_URL="postgresql:///$db" bash tests/sql/run-one.sh tests/sql/asap-reject-behaviour.sql >"$log" 2>&1; then
  echo "FAIL  the ASAP/reject suite passed WITHOUT 0028, so it does not pin the fix"; fails=$((fails+1))
elif grep -q 'FAIL  an accepted order cannot be rejected  (got ok' "$log" && grep -q 'column "asap" does not exist' "$log"; then
  echo "PASS  without 0028, an accepted order is rejected and nothing marks an order ASAP (the owner's two defects)"
else
  grep -E 'FAIL  |ERROR' "$log" | head; echo "FAIL  the ASAP/reject suite failed without 0028, but not for the expected reason"; fails=$((fails+1))
fi
dropdb --if-exists "$db"

echo "===== pinning: without 0029 the partial-availability suite must FAIL (no way to ask the customer)"
db=azal_suite_pin29
bash tests/sql/fresh-db.sh "$db" 0002 0003 0004 0006 0007 0008 0009 0010 0012 0013 0014 admin 0015 0016 0017 0019 0018 0020 0024 0025 0026 0027 0028 >/dev/null 2>&1
if DATABASE_URL="postgresql:///$db" bash tests/sql/run-one.sh tests/sql/partial-availability-behaviour.sql >"$log" 2>&1; then
  echo "FAIL  the partial suite passed WITHOUT 0029, so it does not pin the feature"; fails=$((fails+1))
elif grep -q 'FAIL  the kitchen marks the Chai as missing  (got function public.azal_kitchen_propose_removal' "$log"; then
  echo "PASS  without 0029, the kitchen cannot mark missing items (the owner's gap)"
else
  grep -E 'FAIL  |ERROR' "$log" | head; echo "FAIL  the partial suite failed without 0029, but not for the expected reason"; fails=$((fails+1))
fi
dropdb --if-exists "$db"

echo "===== pinning: without 0030 the auto-ready suite must FAIL (orders never turn Ready by themselves)"
db=azal_suite_pin30
bash tests/sql/fresh-db.sh "$db" 0002 0003 0004 0006 0007 0008 0009 0010 0012 0013 0014 admin 0015 0016 0017 0019 0018 0020 0024 0025 0026 0027 0028 0029 >/dev/null 2>&1
if DATABASE_URL="postgresql:///$db" bash tests/sql/run-one.sh tests/sql/auto-ready-behaviour.sql >"$log" 2>&1; then
  echo "FAIL  the auto-ready suite passed WITHOUT 0030, so it does not pin the feature"; fails=$((fails+1))
elif grep -q 'FAIL  A is Ready by itself  (got accepted' "$log"; then
  echo "PASS  without 0030, an order past its ready time stays in Cooking (the owner's gap)"
else
  grep -E 'FAIL  |ERROR' "$log" | head; echo "FAIL  the auto-ready suite failed without 0030, but not for the expected reason"; fails=$((fails+1))
fi
dropdb --if-exists "$db"

echo "===== pinning: without 0031 the tracking suite must FAIL (a guest cannot follow the order)"
db=azal_suite_pin31
bash tests/sql/fresh-db.sh "$db" 0002 0003 0004 0006 0007 0008 0009 0010 0012 0013 0014 admin 0015 0016 0017 0019 0018 0020 0024 0025 0026 0027 0028 0029 0030 >/dev/null 2>&1
if DATABASE_URL="postgresql:///$db" bash tests/sql/run-one.sh tests/sql/order-tracking-behaviour.sql >"$log" 2>&1; then
  echo "FAIL  the tracking suite passed WITHOUT 0031, so it does not pin the feature"; fails=$((fails+1))
elif grep -q "FAIL  the order's email opens it: status new  (got function public.azal_order_track" "$log" && grep -q "FAIL  … and the removal view refuses it too  (got ok" "$log"; then
  echo "PASS  without 0031, a guest cannot follow the order, and 0029's check lets a stranger see a member's choice"
else
  grep -E 'FAIL  |ERROR' "$log" | head; echo "FAIL  the tracking suite failed without 0031, but not for the expected reason"; fails=$((fails+1))
fi
dropdb --if-exists "$db"

echo "===== pinning: without 0032 the offers suite must FAIL (no consent record, no Order again)"
db=azal_suite_pin32
bash tests/sql/fresh-db.sh "$db" 0002 0003 0004 0006 0007 0008 0009 0010 0012 0013 0014 admin 0015 0016 0017 0019 0018 0020 0024 0025 0026 0027 0028 0029 0030 0031 >/dev/null 2>&1
if DATABASE_URL="postgresql:///$db" bash tests/sql/run-one.sh tests/sql/member-offers-reorder-behaviour.sql >"$log" 2>&1; then
  echo "FAIL  the offers suite passed WITHOUT 0032, so it does not pin the feature"; fails=$((fails+1))
elif grep -q 'FAIL  ticking the box after the order turns both on  (got function public.azal_set_offers' "$log" && grep -q 'FAIL  the member gets both dishes of their order  (got function public.azal_reorder_lines' "$log"; then
  echo "PASS  without 0032, consent cannot be recorded and a past order cannot be ordered again"
else
  grep -E 'FAIL  |ERROR' "$log" | head; echo "FAIL  the offers suite failed without 0032, but not for the expected reason"; fails=$((fails+1))
fi
dropdb --if-exists "$db"

echo "===== pinning: without 0033 the email suite must FAIL (nothing reaches the customer)"
db=azal_suite_pin33
bash tests/sql/fresh-db.sh "$db" 0002 0003 0004 0006 0007 0008 0009 0010 0012 0013 0014 admin 0015 0016 0017 0019 0018 0020 0024 0025 0026 0027 0028 0029 0030 0031 0032 >/dev/null 2>&1
if DATABASE_URL="postgresql:///$db" bash tests/sql/run-one.sh tests/sql/email-sender-behaviour.sql >"$log" 2>&1; then
  echo "FAIL  the email suite passed WITHOUT 0033, so it does not pin the feature"; fails=$((fails+1))
elif grep -q 'FAIL  confirmation queued for the guest' "$log" && grep -q 'FAIL  the restaurant alert is queued too' "$log"; then
  echo "PASS  without 0033, no customer email is written and the restaurant alert stays blocked"
else
  grep -E 'FAIL  |ERROR' "$log" | head; echo "FAIL  the email suite failed without 0033, but not for the expected reason"; fails=$((fails+1))
fi
dropdb --if-exists "$db"

echo "===== pinning: without 0034 the refunds suite must FAIL (a Stripe order cannot be cancelled or refunded)"
db=azal_suite_pin34
bash tests/sql/fresh-db.sh "$db" 0002 0003 0004 0005 0006 0007 0008 0009 0010 0012 0013 0014 admin 0015 0016 0017 0019 0018 0020 0021 0022 0023 0024 0025 0026 0027 0028 0029 0030 0031 0032 0033 >/dev/null 2>&1
if DATABASE_URL="postgresql:///$db" bash tests/sql/run-one.sh tests/sql/stripe-refunds-behaviour.sql >"$log" 2>&1; then
  echo "FAIL  the refunds suite passed WITHOUT 0034, so it does not pin the feature"; fails=$((fails+1))
elif grep -q 'FAIL  the cancel goes through (it used to stop at refund_requires_provider)  (got refund_requires_provider' "$log"; then
  echo "PASS  without 0034, Management cannot cancel a Stripe-paid order (refund_requires_provider)"
else
  grep -E 'FAIL  |ERROR' "$log" | head; echo "FAIL  the refunds suite failed without 0034, but not for the expected reason"; fails=$((fails+1))
fi
dropdb --if-exists "$db"

echo "===== pinning: without 0052 the payment-fixes suite must FAIL (points spent twice, reject keeps the money)"
db=azal_suite_pin52
bash tests/sql/fresh-db.sh "$db" full-before-0052 >/dev/null 2>&1
if DATABASE_URL="postgresql:///$db" bash tests/sql/run-one.sh tests/sql/payment-refund-fixes-behaviour.sql >"$log" 2>&1; then
  echo "FAIL  the payment-fixes suite passed WITHOUT 0052, so it does not pin the fixes"; fails=$((fails+1))
elif grep -q 'FAIL  the second card payment does not spend the same points again' "$log" && grep -q 'FAIL  the reject asks Stripe for the whole payment back' "$log"; then
  echo "PASS  without 0052, the same points are spent twice and a kitchen reject keeps the customer's money"
else
  grep -E 'FAIL  |ERROR' "$log" | head; echo "FAIL  the payment-fixes suite failed without 0052, but not for the expected reason"; fails=$((fails+1))
fi
dropdb --if-exists "$db"

echo "===== pinning: without 0042 the guest-points suite must FAIL (the tracking page cannot show the order's points)"
db=azal_suite_pin42
bash tests/sql/fresh-db.sh "$db" 0002 0003 0004 0005 0006 0007 0008 0009 0010 0012 0013 0014 admin 0015 0016 0017 0019 0018 0020 0021 0022 0023 0024 0025 0026 0027 0028 0029 0030 0031 0032 0033 0034 0035 0036 0037 0038 0039 0040 0041 >/dev/null 2>&1
if DATABASE_URL="postgresql:///$db" bash tests/sql/run-one.sh tests/sql/track-guest-points-behaviour.sql >"$log" 2>&1; then
  echo "FAIL  the guest-points suite passed WITHOUT 0042, so it does not pin the change"; fails=$((fails+1))
elif grep -q 'FAIL  paid guest order: points pending without a number' "$log"; then
  echo "PASS  without 0042, the tracking page carries no points for a paid guest order"
else
  grep -E 'FAIL  |ERROR' "$log" | head; echo "FAIL  the guest-points suite failed without 0042, but not for the expected reason"; fails=$((fails+1))
fi
dropdb --if-exists "$db"

echo "===== pinning: without 0041 the photo-failure suite must FAIL (a failed menu photo cannot be logged)"
db=azal_suite_pin41
bash tests/sql/fresh-db.sh "$db" 0002 0003 0004 0005 0006 0007 0008 0009 0010 0012 0013 0014 admin 0015 0016 0017 0019 0018 0020 0021 0022 0023 0024 0025 0026 0027 0028 0029 0030 0031 0032 0033 0034 0035 0036 0037 0038 0039 0040 >/dev/null 2>&1
if DATABASE_URL="postgresql:///$db" bash tests/sql/run-one.sh tests/sql/photo-failures-behaviour.sql >"$log" 2>&1; then
  echo "FAIL  the photo-failure suite passed WITHOUT 0041, so it does not pin the change"; fails=$((fails+1))
elif grep -q 'FAIL  anon can log a failure for a real dish' "$log"; then
  echo "PASS  without 0041, logging a failed menu photo is refused (no such function)"
else
  grep -E 'FAIL  |ERROR' "$log" | head; echo "FAIL  the photo-failure suite failed without 0041, but not for the expected reason"; fails=$((fails+1))
fi
dropdb --if-exists "$db"

echo "===== pinning: without the accept trigger of 0046 the print-jobs suite must FAIL (an accepted order gets no ticket)"
db=azal_suite_pin46
bash tests/sql/fresh-db.sh "$db" full >/dev/null 2>&1
psql -d "$db" -X -q -c "drop trigger orders_print_on_accept on public.orders" >/dev/null
if DATABASE_URL="postgresql:///$db" bash tests/sql/run-one.sh tests/sql/print-jobs-behaviour.sql >"$log" 2>&1; then
  echo "FAIL  the print-jobs suite passed WITHOUT the accept trigger, so it does not pin it"; fails=$((fails+1))
elif grep -q 'FAIL  ...exactly one queued order ticket  (got none' "$log"; then
  echo "PASS  without the accept trigger, an accepted order has no ticket"
else
  grep -E 'FAIL  |ERROR' "$log" | head; echo "FAIL  the print-jobs suite failed without the trigger, but not for the expected reason"; fails=$((fails+1))
fi
dropdb --if-exists "$db"

echo "===== race: two print stations claim the one waiting ticket at the same moment (0046)"
db=azal_suite_race46
bash tests/sql/fresh-db.sh "$db" full >/dev/null 2>&1
psql -d "$db" -X -q -v ON_ERROR_STOP=1 >/dev/null <<'SQL'
insert into public.branches(slug,name_en,name_fr,city,timezone,tax_rate_bps) values ('pjrace','R','R','Ottawa','America/Toronto',1300);
insert into auth.users(id,email) values ('00000000-0000-0000-0000-0000000000e1','pjrace@example.invalid');
insert into public.user_roles(user_id,role) values ('00000000-0000-0000-0000-0000000000e1','staff');
insert into public.staff_branch_access(user_id,branch_slug) values ('00000000-0000-0000-0000-0000000000e1','pjrace');
insert into public.print_stations(id,branch_slug,name,created_by) values
 ('00000000-0000-0000-0000-00000000e5a1','pjrace','Tablet A','00000000-0000-0000-0000-0000000000e1'),
 ('00000000-0000-0000-0000-00000000e5a2','pjrace','Tablet B','00000000-0000-0000-0000-0000000000e1');
insert into public.profiles(id) values ('00000000-0000-0000-0000-0000000000e1') on conflict do nothing;
SQL
oid=$(psql -d "$db" -X -At -c "insert into public.orders(branch_slug,user_id,idempotency_key,request_hash,subtotal_cents,tax_rate_bps,tax_cents,total_cents) values ('pjrace','00000000-0000-0000-0000-0000000000e1','pj-race-key-0000001',repeat('a',64),1000,1300,130,1130) returning id" | head -1)
psql -d "$db" -X -q -c "insert into public.print_jobs(order_id,branch_slug,kind,reprint_no) values ('$oid','pjrace','order',0)" >/dev/null
claim() { psql -d "$db" -X -q -At -c "begin; set role authenticated; select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000000000e1',false); select 'got:' || coalesce(public.azal_print_claim('$1')->>'job_id','none'); select pg_sleep($2); commit;" | grep '^got:'; }
ra=$(mktemp); rb=$(mktemp)
claim 00000000-0000-0000-0000-00000000e5a1 1 >"$ra" & sleep 0.4; claim 00000000-0000-0000-0000-00000000e5a2 0 >"$rb"; wait
if grep -q '^got:[0-9]' "$ra" && grep -q '^got:none' "$rb" && [[ "$(psql -d "$db" -X -At -c "select count(*) from public.print_jobs where state='claimed'")" == 1 ]]; then
  echo "PASS  race: tablet A claimed the ticket, tablet B got none (one print)"
else
  echo "FAIL  race: A=$(cat "$ra") B=$(cat "$rb")"; fails=$((fails+1))
fi
rm -f "$ra" "$rb"; dropdb --if-exists "$db"

echo "===== pinning: without 0049 the staff-not-member suite must FAIL (a kitchen account keeps its card and earns points)"
db=azal_suite_pin49
bash tests/sql/fresh-db.sh "$db" 0002 0003 0004 0005 0006 0007 0008 0009 0010 0012 0013 0014 admin 0015 0016 0017 0019 0018 0020 0021 0022 0023 0024 0025 0026 0027 0028 0029 0030 0031 0032 0033 0034 0035 0036 0037 0038 0039 0040 0041 0042 0043 0044 0045 0046 0047 0048 >/dev/null 2>&1
if DATABASE_URL="postgresql:///$db" bash tests/sql/run-one.sh tests/sql/staff-not-member-behaviour.sql >"$log" 2>&1; then
  echo "FAIL  the staff-not-member suite passed WITHOUT 0049, so it does not pin the change"; fails=$((fails+1))
elif grep -q 'FAIL  no membership after the staff role' "$log" && grep -q 'FAIL  a points award to staff is skipped' "$log"; then
  echo "PASS  without 0049, a kitchen account keeps its membership and earns points"
else
  grep -E 'FAIL  |ERROR' "$log" | head; echo "FAIL  the staff-not-member suite failed without 0049, but not for the expected reason"; fails=$((fails+1))
fi
dropdb --if-exists "$db"

echo "===== pinning: without 0048 the kitchen-admin suite must FAIL (Admin can still accept and pause in the Kitchen)"
db=azal_suite_pin48
bash tests/sql/fresh-db.sh "$db" 0002 0003 0004 0005 0006 0007 0008 0009 0010 0012 0013 0014 admin 0015 0016 0017 0019 0018 0020 0021 0022 0023 0024 0025 0026 0027 0028 0029 0030 0031 0032 0033 0034 0035 0036 0037 0038 0039 0040 0041 0042 0043 0044 0045 0046 0047 >/dev/null 2>&1
if DATABASE_URL="postgresql:///$db" bash tests/sql/run-one.sh tests/sql/kitchen-admin-deny-behaviour.sql >"$log" 2>&1; then
  echo "FAIL  the kitchen-admin suite passed WITHOUT 0048, so it does not pin the change"; fails=$((fails+1))
elif grep -q 'FAIL  Admin cannot accept an order' "$log" && grep -q 'FAIL  Admin cannot pause the branch' "$log"; then
  echo "PASS  without 0048, an Admin token still accepts orders and pauses the kitchen"
else
  grep -E 'FAIL  |ERROR' "$log" | head; echo "FAIL  the kitchen-admin suite failed without 0048, but not for the expected reason"; fails=$((fails+1))
fi
dropdb --if-exists "$db"

echo "===== pinning: without 0044 the kitchen-bookings suite must FAIL (Admin can still host and phones are open)"
db=azal_suite_pin44
bash tests/sql/fresh-db.sh "$db" 0002 0003 0004 0005 0006 0007 0008 0009 0010 0012 0013 0014 admin 0015 0016 0017 0019 0018 0020 0021 0022 0023 0024 0025 0026 0027 0028 0029 0030 0031 0032 0033 0034 0035 0036 0037 0038 0039 0040 0041 0042 0043 >/dev/null 2>&1
if DATABASE_URL="postgresql:///$db" bash tests/sql/run-one.sh tests/sql/kitchen-bookings-behaviour.sql >"$log" 2>&1; then
  echo "FAIL  the kitchen-bookings suite passed WITHOUT 0044, so it does not pin the change"; fails=$((fails+1))
elif grep -q 'FAIL  Admin (with branch access) cannot read the kitchen list' "$log" && grep -q 'FAIL  a line has the last four digits' "$log"; then
  echo "PASS  without 0044, an Admin token still reads the kitchen bookings and phones are open in the list"
else
  grep -E 'FAIL  |ERROR' "$log" | head; echo "FAIL  the kitchen-bookings suite failed without 0044, but not for the expected reason"; fails=$((fails+1))
fi
dropdb --if-exists "$db"

echo "===== pinning: without 0043 the pause-info suite must FAIL (the kitchen cannot learn who paused)"
db=azal_suite_pin43
bash tests/sql/fresh-db.sh "$db" 0002 0003 0004 0005 0006 0007 0008 0009 0010 0012 0013 0014 admin 0015 0016 0017 0019 0018 0020 0021 0022 0023 0024 0025 0026 0027 0028 0029 0030 0031 0032 0033 0034 0035 0036 0037 0038 0039 0040 0041 0042 >/dev/null 2>&1
if DATABASE_URL="postgresql:///$db" bash tests/sql/run-one.sh tests/sql/pause-info-behaviour.sql >"$log" 2>&1; then
  echo "FAIL  the pause-info suite passed WITHOUT 0043, so it does not pin the change"; fails=$((fails+1))
elif grep -q 'FAIL  customer: cannot read pause info  (got function public.azal_branch_pause_info' "$log"; then
  echo "PASS  without 0043, the kitchen has no way to learn who paused"
else
  grep -E 'FAIL  |ERROR' "$log" | head; echo "FAIL  the pause-info suite failed without 0043, but not for the expected reason"; fails=$((fails+1))
fi
dropdb --if-exists "$db"

echo "===== pinning: without 0040 the no-slot-cap suite must FAIL (the 7th order in one pickup time is refused)"
db=azal_suite_pin40
bash tests/sql/fresh-db.sh "$db" 0002 0003 0004 0005 0006 0007 0008 0009 0010 0012 0013 0014 admin 0015 0016 0017 0019 0018 0020 0021 0022 0023 0024 0025 0026 0027 0028 0029 0030 0031 0032 0033 0034 0035 0036 0037 0038 0039 >/dev/null 2>&1
if DATABASE_URL="postgresql:///$db" bash tests/sql/run-one.sh tests/sql/no-slot-cap-behaviour.sql >"$log" 2>&1; then
  echo "FAIL  the no-slot-cap suite passed WITHOUT 0040, so it does not pin the change"; fails=$((fails+1))
elif grep -q 'FAIL  the 7th order in that slot is taken too (no cap)  (got slot_full' "$log"; then
  echo "PASS  without 0040, the 7th order for one pickup time is refused with slot_full (the cap the owner removed)"
else
  grep -E 'FAIL  |ERROR' "$log" | head; echo "FAIL  the no-slot-cap suite failed without 0040, but not for the expected reason"; fails=$((fails+1))
fi
dropdb --if-exists "$db"

echo "===== pinning: without 0039 the track-options suite must FAIL (the order page hides size and extras)"
db=azal_suite_pin39
bash tests/sql/fresh-db.sh "$db" 0002 0003 0004 0005 0006 0007 0008 0009 0010 0012 0013 0014 admin 0015 0016 0017 0019 0018 0020 0021 0022 0023 0024 0025 0026 0027 0028 0029 0030 0031 0032 0033 0034 0035 0036 0037 0038 >/dev/null 2>&1
if DATABASE_URL="postgresql:///$db" bash tests/sql/run-one.sh tests/sql/track-options-behaviour.sql >"$log" 2>&1; then
  echo "FAIL  the track-options suite passed WITHOUT 0039, so it does not pin the fix"; fails=$((fails+1))
elif grep -q 'FAIL  the Mandi line carries its size and extras  (got NULL' "$log"; then
  echo "PASS  without 0039, the order page lists Chicken Mandi with no size or extras (the live test's defect)"
else
  grep -E 'FAIL  |ERROR' "$log" | head; echo "FAIL  the track-options suite failed without 0039, but not for the expected reason"; fails=$((fails+1))
fi
dropdb --if-exists "$db"

echo "===== pinning: without 0035 the email-fixes suite must FAIL (alert has no code, accepted email has no time)"
db=azal_suite_pin35
bash tests/sql/fresh-db.sh "$db" 0002 0003 0004 0006 0007 0008 0009 0010 0012 0013 0014 admin 0015 0016 0017 0019 0018 0020 0024 0025 0026 0027 0028 0029 0030 0031 0032 0033 >/dev/null 2>&1
if DATABASE_URL="postgresql:///$db" bash tests/sql/run-one.sh tests/sql/email-fixes-behaviour.sql >"$log" 2>&1; then
  echo "FAIL  the email-fixes suite passed WITHOUT 0035, so it does not pin the fixes"; fails=$((fails+1))
elif grep -q 'FAIL  the alert carries the six-digit code' "$log" && grep -q 'FAIL  the accepted email now says the kitchen' "$log"; then
  echo "PASS  without 0035, the restaurant alert has no order code and the accepted email misses the kitchen's time"
else
  grep -E 'FAIL  |ERROR' "$log" | head; echo "FAIL  the email-fixes suite failed without 0035, but not for the expected reason"; fails=$((fails+1))
fi
dropdb --if-exists "$db"

echo "===== pinning: without 0036 the scheduled-slot suite must FAIL (a tomorrow order is readied tonight)"
db=azal_suite_pin36
bash tests/sql/fresh-db.sh "$db" 0002 0003 0004 0006 0007 0008 0009 0010 0012 0013 0014 admin 0015 0016 0017 0019 0018 0020 0024 0025 0026 0027 0028 0029 0030 0031 0032 tests/sql/scheduled-slot-seed.sql >/dev/null 2>&1
if DATABASE_URL="postgresql:///$db" bash tests/sql/run-one.sh tests/sql/scheduled-slot-behaviour.sql >"$log" 2>&1; then
  echo "FAIL  the scheduled-slot suite passed WITHOUT 0036, so it does not pin the fix"; fails=$((fails+1))
elif grep -q 'FAIL  ready_by is the slot, not now + 20 min  (got false' "$log" && grep -q 'FAIL  Ready tonight is refused  (got ok' "$log"; then
  echo "PASS  without 0036, a tomorrow order promises now + 20 min and can be marked Ready tonight"
else
  grep -E 'FAIL  |ERROR' "$log" | head; echo "FAIL  the scheduled-slot suite failed without 0036, but not for the expected reason"; fails=$((fails+1))
fi
dropdb --if-exists "$db"

# CONFIG-1a pin: without 0051 the behaviour suite must fail because business_profile does not exist.
echo "===== pinning: without 0051 the business-profile suite must FAIL"
db=azal_suite_pin51
bash tests/sql/fresh-db.sh "$db" full-before-0051 >/dev/null 2>&1
if DATABASE_URL="postgresql:///$db" bash tests/sql/run-one.sh tests/sql/business-profile-behaviour.sql >"$log" 2>&1; then
  echo "FAIL  the business-profile suite passed WITHOUT 0051, so it does not pin the migration"; fails=$((fails+1))
elif grep -Fq 'relation "public.business_profile" does not exist' "$log"; then
  echo "PASS  without 0051, the business-profile suite fails on the expected missing table"
else
  grep -E 'FAIL  |ERROR|relation .* does not exist' "$log" | head
  echo "FAIL  the business-profile suite failed without 0051, but not for the expected reason"; fails=$((fails+1))
fi
dropdb --if-exists "$db"

if (( fails > 0 )); then echo "ERROR: $fails suite(s) failed" >&2; exit 1; fi
echo "PASS: every SQL behaviour suite"
