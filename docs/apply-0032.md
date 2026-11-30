# Apply 0032: offers consent (CASL) and "Order again"

**Operator:** Muse, through `MUSE-REQUESTS.md`. Staging needs no one's word (standing rule); production only on the owner's word.
**Order:** after 0031. Staging first (Staging migrations workflow, `plan` then `apply`); production by hand in the SQL Editor.
**Concept (owner-approved 2026-11-30 18:21 Toronto):** `docs/design-concepts/2026-11-30-member-v2-mobile.png`, `-desktop.png`, `-join.png`.

## Needs only what production already has

0032 needs profiles (0008), orders and order items (0004), and reads 0029's `removed_at` and 0023's option ids through `to_jsonb()`, so it runs on production's chain as it is. Before it is applied the site still works: the offers switches do not show, and "Order again" reads the order's plain lines (a dish with choices goes in as the menu lists it, and the tray names it so the guest checks it).

`tests/sql/run-suites.sh` runs the suite on production's own chain (`prod-offers-reorder`, 0032 applied twice) and on the full chain (`full-offers-reorder`), and a pin that requires the suite to FAIL without 0032.

## What it changes

- `profiles.offers_email`, `profiles.offers_sms`: the member's express consent to promotional email and texts. Both start **false** for everyone, existing members included. They cannot be updated directly.
- `marketing_consent_events`: one row for every change (who, which channel, on or off, where on the site, when, and the address it covered). This is the record Canada's anti-spam law (CASL) asks a sender to keep. Only management (admin) can read it; nobody writes it except the function below.
- `azal_set_offers(email, sms, source)`: the signed-in member changes their own consent. A text needs a mobile number on the profile.
- `azal_reorder_lines(order)`: the dishes of one of the caller's own orders, with each unit's options, for "Order again". No prices: the tray prices them from today's menu.

Nothing is sent to anyone. A sending service (email or SMS provider) is a separate later step and needs the owner's word, because it may cost money.

No row is deleted. Safe to re-run.

## Steps (production, SQL Editor)

1. Paste the whole of `supabase/migrations/0032_member_offers_reorder.sql` and click **Run**. Expected: Success. The last line reads `commit;`.
2. Check:

   ```sql
   select count(*) from information_schema.columns where table_name='profiles' and column_name in ('offers_email','offers_sms');    -- 2
   select count(*) from public.profiles where offers_email or offers_sms;                                                              -- 0
   select count(*) from public.marketing_consent_events;                                                                              -- 0
   select has_function_privilege('authenticated','public.azal_set_offers(boolean,boolean,text)','execute');                           -- true
   select has_function_privilege('anon','public.azal_set_offers(boolean,boolean,text)','execute');                                    -- false
   select has_function_privilege('authenticated','public.azal_reorder_lines(uuid)','execute');                                        -- true
   select has_column_privilege('authenticated','public.profiles','offers_email','update');                                            -- false
   ```

3. Write the result under the request in `MUSE-REQUESTS.md`. Claude then adds the file to `supabase/production-applied.txt`.
