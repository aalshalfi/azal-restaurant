-- 0051 business profile as configuration (CONFIG-1a; owner directive 2026-12-09 "platform vs configuration").
-- Each branch gets one profile row for the business details a guest page, an email or a ticket shows: legal name,
-- street address, phone, tax label and tax registration. Every field may be null; null means "not configured".
-- Reused, not duplicated: the display name, city and tax rate stay on public.branches (name_en/name_fr, city,
-- tax_rate_bps) and the weekly hours stay on public.branch_hours.
--
-- Rules (spec: azal-ops DEVELOPMENT-DEBATE.md, "TASK SPEC — CONFIG-1"):
--   * This migration inserts NO rows. Production starts empty; empty fields show as "Not configured" in admin and are
--     left off guest pages (which keep their current text) — never filled with test values.
--   * Staging fixtures live only in supabase/seed/staging-business-profile-fixture.sql, marked is_fixture = true.
--   * The table is closed to anon and authenticated. Guests read through public.guest_business_profile, which returns
--     guest-facing fields only (never legal name, tax registration or the fixture flag). Management (Admin) reads and
--     writes through two security definer functions; every write is logged in admin_audit_log.
-- Idempotent: safe to run twice.

create table if not exists public.business_profile (
  branch_slug text primary key references public.branches(slug) on delete restrict,
  legal_name text check (legal_name is null or char_length(btrim(legal_name)) between 1 and 160),
  street_address text check (street_address is null or char_length(btrim(street_address)) between 1 and 200),
  postal_code text check (postal_code is null or char_length(btrim(postal_code)) between 1 and 20),
  phone_e164 text check (phone_e164 is null or phone_e164 ~ '^\+[1-9][0-9]{6,14}$'),
  tax_label text check (tax_label is null or char_length(btrim(tax_label)) between 1 and 20),
  tax_registration text check (tax_registration is null or char_length(btrim(tax_registration)) between 1 and 40),
  is_fixture boolean not null default false,
  updated_at timestamptz not null default now(),
  updated_by uuid references public.profiles(id) on delete restrict
);
alter table public.business_profile enable row level security;
revoke all on table public.business_profile from public, anon, authenticated;

-- Guest read: one active branch, guest-facing fields only. Returns null when the branch has no profile row, so the page
-- keeps its current text. Fixture rows are returned as stored: their values carry their own "TEST" label.
create or replace function public.guest_business_profile(p_branch text)
returns jsonb
language sql stable security definer
set search_path = ''
as $fn$
  select pg_catalog.jsonb_build_object(
    'display_name', b.name_en,
    'display_name_fr', b.name_fr,
    'street_address', p.street_address,
    'postal_code', p.postal_code,
    'city', b.city,
    'phone_e164', p.phone_e164,
    'tax_label', p.tax_label,
    'tax_rate', pg_catalog.round(b.tax_rate_bps::numeric / 10000, 4),
    'hours', coalesce((
      select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
               'dow', h.weekday,
               'opens', pg_catalog.to_char(h.opens_local, 'HH24:MI'),
               'closes', pg_catalog.to_char(h.closes_local, 'HH24:MI'),
               'closed', h.closed) order by h.weekday)
      from public.branch_hours h where h.branch_slug = b.slug), '[]'::jsonb))
  from public.branches b
  join public.business_profile p on p.branch_slug = b.slug
  where b.slug = p_branch and b.active
$fn$;
revoke all on function public.guest_business_profile(text) from public;
grant execute on function public.guest_business_profile(text) to anon, authenticated;

-- Management read: every field with its readiness state, for the admin readiness panel (CONFIG-1c, concept first).
create or replace function public.azal_admin_business_profile(p_branch text)
returns jsonb
language plpgsql stable security definer
set search_path = ''
as $fn$
declare
  b public.branches%rowtype;
  p public.business_profile%rowtype;
  v jsonb;
begin
  if auth.uid() is null or not public.azal_is_admin() then raise exception 'not_admin' using errcode = '42501'; end if;
  select * into b from public.branches where slug = p_branch;
  if not found then raise exception 'unknown_branch' using errcode = '22023'; end if;
  select * into p from public.business_profile where branch_slug = p_branch;
  v := pg_catalog.jsonb_build_object(
    'legal_name', p.legal_name, 'street_address', p.street_address, 'postal_code', p.postal_code,
    'phone_e164', p.phone_e164, 'tax_label', p.tax_label, 'tax_registration', p.tax_registration);
  return pg_catalog.jsonb_build_object(
    'branch', b.slug,
    'display_name', b.name_en,
    'city', b.city,
    'tax_rate', pg_catalog.round(b.tax_rate_bps::numeric / 10000, 4),
    'is_fixture', coalesce(p.is_fixture, false),
    'updated_at', p.updated_at,
    'fields', v,
    'hours_configured', exists (select 1 from public.branch_hours h where h.branch_slug = b.slug and not h.closed),
    'not_configured', coalesce((select pg_catalog.jsonb_agg(e.key order by e.key)
                                from pg_catalog.jsonb_each(v) e where e.value = 'null'::jsonb), '[]'::jsonb));
end;
$fn$;
revoke all on function public.azal_admin_business_profile(text) from public, anon, authenticated;
grant execute on function public.azal_admin_business_profile(text) to authenticated;

-- Management write. p_changes holds only the fields to change; a key with JSON null clears that field (back to
-- "Not configured"). Unknown keys are refused. is_fixture can never be set here: a row written by Management is real.
create or replace function public.azal_admin_business_profile_set(p_branch text, p_changes jsonb, p_reason text)
returns jsonb
language plpgsql security definer
set search_path = ''
as $fn$
declare
  k text;
  allowed constant text[] := array['legal_name','street_address','postal_code','phone_e164','tax_label','tax_registration'];
  cur public.business_profile%rowtype;
  val text;
begin
  if auth.uid() is null or not public.azal_is_admin() then raise exception 'not_admin' using errcode = '42501'; end if;
  if not exists (select 1 from public.branches where slug = p_branch) then raise exception 'unknown_branch' using errcode = '22023'; end if;
  if p_changes is null or pg_catalog.jsonb_typeof(p_changes) <> 'object' or p_changes = '{}'::jsonb then
    raise exception 'no_changes' using errcode = '22023';
  end if;
  if pg_catalog.btrim(coalesce(p_reason, '')) = '' or pg_catalog.length(p_reason) > 500 then
    raise exception 'invalid_reason' using errcode = '22023';
  end if;
  for k in select pg_catalog.jsonb_object_keys(p_changes) loop
    if not (k = any (allowed)) then raise exception 'unknown_field: %', k using errcode = '22023'; end if;
    if pg_catalog.jsonb_typeof(p_changes -> k) not in ('string', 'null') then
      raise exception 'invalid_value: %', k using errcode = '22023';
    end if;
  end loop;

  insert into public.business_profile (branch_slug) values (p_branch) on conflict (branch_slug) do nothing;
  select * into cur from public.business_profile where branch_slug = p_branch for update;

  for k in select pg_catalog.jsonb_object_keys(p_changes) loop
    val := nullif(pg_catalog.btrim(p_changes ->> k), '');
    execute pg_catalog.format('update public.business_profile set %I = $1 where branch_slug = $2', k) using val, p_branch;
  end loop;
  -- A Management write makes the row real: any staging fixture flag is dropped with it.
  update public.business_profile set is_fixture = false, updated_at = pg_catalog.now(), updated_by = auth.uid()
   where branch_slug = p_branch;

  -- Business details, not personal data: the audit keeps the changed field names, not the values.
  insert into public.admin_audit_log (actor_user_id, action, target_type, target_id, branch_slug, reason, metadata)
  values (auth.uid(), 'business_profile_set', 'branch', p_branch, p_branch, pg_catalog.btrim(p_reason),
          pg_catalog.jsonb_build_object('fields', (select pg_catalog.jsonb_agg(x order by x) from pg_catalog.jsonb_object_keys(p_changes) x)));

  return public.azal_admin_business_profile(p_branch);
end;
$fn$;
revoke all on function public.azal_admin_business_profile_set(text, jsonb, text) from public, anon, authenticated;
grant execute on function public.azal_admin_business_profile_set(text, jsonb, text) to authenticated;
