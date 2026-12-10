# Apply 0049: a staff identity is never a Majlis member

**Operator:** Muse, through `MUSE-REQUESTS.md`. **Staging:** applied 2026-12-07 (Staging migrations, apply). **Production:** the owner's word «انقل», 2026-12-08 13:07 Toronto, in the bookings thread.
**Needs:** 0003, 0015, 0018, 0025, 0032. Independent of 0048 and 0050. Run once, as a whole file.
**Why:** Request #44 item 1, root cause of #10087: `handle_new_user()` gives every new account an active membership and staff roles are assigned later, so the check must sit at use.

## What it changes

- `azal_is_staff_identity(uid)`: a role admin/staff/manager in `user_roles`, or a branch Orders account. Never inferred from the email.
- At use, at the database: a membership row is not created for a staff identity; a points award (`earn`) to one is skipped (hand-over never fails); `redeem` and `adjustment` are refused (`not_member`); offers consent cannot be switched on; `claim_guest_points` refuses (guard + `claim_guest_points__core`).
- Retire: assigning admin/staff/manager, or linking an Orders account, removes the membership row, sets `member_number_retired`, switches offers off and writes the CASL "off" rows, in the same transaction. The points ledger is kept.
- **One-time sweep:** every staff identity that holds a membership today is retired. On production that includes the owner's Management account (info@) and the kitchen account (order@) if they still have one.

## Checks after applying (SQL editor, read-only)

```sql
select u.email, (m.user_id is not null) as has_membership, p.member_number_retired, p.offers_email, p.offers_sms
  from auth.users u join public.profiles p on p.id = u.id left join public.memberships m on m.user_id = u.id
 where public.azal_is_staff_identity(u.id);   -- every row: has_membership false, retired true, offers false
select count(*) from public.memberships;      -- customers only; compare with the count before
```

## Proof (CI)

`tests/sql/staff-not-member-behaviour.sql` (18 checks), pinned in `run-suites.sh` (fails without 0049).

## Rollback

Drop the triggers `user_roles_retire_membership`, `orders_accounts_retire_membership`, `memberships_not_staff`, `points_ledger_not_staff`, `marketing_consent_not_staff`, `profiles_offers_not_staff`; `drop function public.claim_guest_points(); alter function public.claim_guest_points__core() rename to claim_guest_points;` and re-grant execute to authenticated. Retired memberships are not restored automatically (they belonged to staff identities).
