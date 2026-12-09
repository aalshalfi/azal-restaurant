-- STAGING ONLY. Never run on production. (CONFIG-1a, migration 0051; owner directive 2026-12-09.)
-- Labelled test values so the guest pages, emails and tickets can be exercised on azal-staging before the real business
-- details exist. Every value says it is a test; is_fixture = true marks the row. A Management write through
-- azal_admin_business_profile_set replaces the values and clears the flag.
-- The tests/business-profile.test.mjs check fails if these strings appear anywhere outside supabase/seed/staging-* and tests/.
insert into public.business_profile (branch_slug, legal_name, street_address, postal_code, phone_e164, tax_label, tax_registration, is_fixture)
values ('ottawa', 'DEMO RESTAURANT', 'TEST ADDRESS — NOT FOR CUSTOMER USE', 'TEST', '+10000000000', 'HST', 'TEST-ONLY-000000000', true)
on conflict (branch_slug) do update
  set legal_name = excluded.legal_name, street_address = excluded.street_address, postal_code = excluded.postal_code,
      phone_e164 = excluded.phone_e164, tax_label = excluded.tax_label, tax_registration = excluded.tax_registration,
      is_fixture = true, updated_at = now()
  where public.business_profile.is_fixture;   -- never overwrite a real row
