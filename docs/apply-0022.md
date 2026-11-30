# Apply 0022 — the test-payment stub can never pay a real order

**Operator:** the owner / authorized project operator only, on staging first. Not applied by this branch: nothing here touches any hosted database. Requires 0004 + 0006.

**Order (owner, 2026-11-29):** PR #127 merges first and keeps the number 0022; PR #128's migration becomes 0023 and is applied after this one. Each apply goes to staging first; production only on the owner's explicit word, as a separate step.

**Do not set `payments_mode = 'stripe_test'` (or let a `stripe_test` provider write a payment event) between 0022 and 0023.** 0022 treats any mode other than `off`/`test`, and any provider other than `azal-test`, as production and latches for good, and the latch cannot be cleared. 0023 teaches the guard that `stripe_test` is a test mode. Apply 0022 and 0023 back to back on staging, before switching staging to Stripe test mode.

**The hole it closes:** before 0022, one row decided whether `pay_order_test()` could mark an order paid with the fake token `tok_test_ok`: `app_settings.payments_mode = 'test'`. If that row were ever left at `'test'` on the live database (a forgotten go-live step, a restored backup, a copied project), any guest could "pay" a real order for free and the kitchen would see it as paid. CI reproduces this on the chain without 0022: after a real provider has written a payment event, `tok_test_ok` still pays (`tests/sql/run-suites.sh`, "pinning" step).

**What it does:** a test payment now needs four things at once, three of them independent of that row:

1. `payments_mode = 'test'` (as before);
2. the one-way production latch `public.azal_payments_lock` is not set;
3. the database is not tagged `azal.environment = 'production'`;
4. no real provider (`payment_events.provider <> 'azal-test'`) has ever written a payment event.

The latch sets **itself** (nobody has to remember) when a real provider writes its first payment event, when `payments_mode` is set to anything other than `off`/`test` (e.g. `live`), or when 0022 is applied to a database that already shows either. Once set it cannot be cleared, rewritten, deleted or truncated, even by the table owner; only a deliberate `DROP TRIGGER` (DDL) could undo it. A second trigger on `payment_events` refuses every `azal-test` row while test payments are not allowed, so the guard also covers the test refund inside `staff_update_order()`. Clients (`anon`, `authenticated`) can neither read the latch nor call the check.

**Staging is unchanged:** with `payments_mode='test'`, no real provider and no tag, test payments work exactly as before (the full-chain run of `tip-receipt-behaviour.sql`, 77 checks, and the points race both pass with 0022 applied). The guest sees the existing "Payments are off right now. Nothing was charged." message when refused; no site change is needed.

**At go-live (recommended, one statement, reversible only by the owner):**

```sql
alter database postgres set azal.environment = 'production';
```

New connections pick it up (PostgREST reconnects on its own within minutes; a project restart makes it immediate). Even without this step, the first real payment event latches the database.

**Check after apply:** `select locked, reason from public.azal_payments_lock;` returns `false` on staging. On a database that already took a real payment it returns `true | real_provider_event:at_0022`.

**Tests:** `tests/sql/test-payments-guard-behaviour.sql` (37 checks, full chain, 0022 applied twice), `test-payments-guard-live-mode.sql`, `test-payments-guard-apply.sql` (0022 on a database that already took a real payment). All run in CI job `sql-suites`.

**Rollback:** re-apply `pay_order_test()` from 0006 and drop the two `payment_events` triggers. Do not do this on a live database.
