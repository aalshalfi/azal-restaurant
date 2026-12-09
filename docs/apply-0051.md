# Apply 0051 — business profile configuration

**Status: prepared for review.** This guide does not authorize a database change. Apply to **azal-staging only**, after the owner's separate approval and Claude's review. Do not apply to production as part of this request.

## Before applying

1. Confirm the Supabase project shown in the SQL Editor is the staging project for AZAL (project ref `msvmrwxiatxnldqtxspw`). If the ref differs, stop and verify with the owner.
2. Confirm the website being tested is `https://staging.azalrestaurant.com`.
3. Keep production closed. This migration inserts no profile rows; the separate fixture is explicitly labelled test data.

## Staging application order

1. In the staging SQL Editor, run the complete contents of `supabase/migrations/0051_business_profile.sql`.
2. Check the migration before adding any fixture:
   ```sql
   select to_regclass('public.business_profile') as business_profile_table,
          (select relrowsecurity from pg_class where oid = 'public.business_profile'::regclass) as rls_enabled;
   -- Expected: public.business_profile | true

   select count(*) as profile_rows from public.business_profile;
   -- Expected: 0 (the migration itself inserts no rows)
   ```
3. Only after the migration checks pass, run `supabase/seed/staging-business-profile-fixture.sql` in the staging SQL Editor. It writes one conspicuously labelled fixture for the `ottawa` branch and will not overwrite an existing real row.
4. Verify the fixture:
   ```sql
   select branch_slug, legal_name, street_address, postal_code, phone_e164,
          tax_label, tax_registration, is_fixture
   from public.business_profile
   where branch_slug = 'ottawa';
   -- Expected: one conspicuously labelled demo row, with a test-only phone,
   -- postal code and tax registration; the fixture marker is set.
   ```
5. Verify the guest-safe function (it must not reveal legal/tax registration fields):
   ```sql
   select public.guest_business_profile('ottawa');
   -- Expected: guest-facing display name, street address, postal code, city,
   -- phone, tax label/rate and hours. No legal_name, tax_registration or is_fixture.
   ```
6. In the staging site, inspect the guest-facing Visit/contact details and the Management Admin business-profile panel. Keep the fixture clearly identifiable as test data; do not substitute real business details without the owner's verified values.

## Security checks

Run as an authorized staging database administrator:

```sql
select relrowsecurity
from pg_class
where oid = 'public.business_profile'::regclass;
-- true

select grantee, privilege_type
from information_schema.role_table_grants
where table_schema = 'public' and table_name = 'business_profile'
order by grantee, privilege_type;
-- No grants to PUBLIC, anon or authenticated.

select has_function_privilege('anon', 'public.guest_business_profile(text)', 'EXECUTE') as anon_guest_read,
       has_function_privilege('anon', 'public.azal_admin_business_profile(text)', 'EXECUTE') as anon_admin_read,
       has_function_privilege('anon', 'public.azal_admin_business_profile_set(text,jsonb,text)', 'EXECUTE') as anon_admin_write;
-- Expected: true | false | false
```

The SQL behaviour suite `tests/sql/business-profile-behaviour.sql` covers closed table access, role boundaries, field validation, audit logging, guest field minimization, inactive branches, fixture protection and fixture-to-real transition. CI runs it on the full chain and with 0051 applied twice, and pins that it fails without 0051.

## Rollback (staging only)

If the migration must be rolled back, first stop testing the new profile functions. In the staging SQL Editor, run:

```sql
drop function if exists public.azal_admin_business_profile_set(text, jsonb, text);
drop function if exists public.azal_admin_business_profile(text);
drop function if exists public.guest_business_profile(text);
drop table if exists public.business_profile;
```

This removes the profile table and its profile data, including the staging fixture. It does not alter `branches`, `branch_hours` or the existing admin audit history. Do not run this rollback on production without the owner's explicit approval.

## Production

No production migration or seed is included or authorized here. Production requires a separate owner decision, verified business details, a reviewed deployment plan and a separate explicit approval.
