-- 0041 — menu photo failures, observable for the owner (#48 / Owner Decision 30, 2026-12-02).
--
-- When a dish photo fails to load in a guest's browser (after one retry), the menu shows the designed no-photo
-- card and calls log_menu_photo_failure(dish, cause). This file gives that call a safe place to land:
--   * one row per dish: when it last failed, why (a fixed class), and how many failures were counted;
--   * no personal data at all: no IP, no user, no user agent, no URL;
--   * throttled on the server: a dish is counted at most once per hour, so a busy page (or a script calling the
--     function in a loop) cannot grow the table or the counter quickly;
--   * the catalogue is never touched: the dish still HAS its photo; this only records that it failed to load.
-- Read access: admins only (azal_is_admin, 0015). Guests can call the function and nothing else.
-- Idempotent: safe to run twice.

create table if not exists public.menu_photo_failures (
  menu_item_id uuid primary key references public.menu_items(id) on delete cascade,
  cause text not null check (cause in ('load_error', 'offline')),
  first_failed_at timestamptz not null default now(),
  last_failed_at timestamptz not null default now(),
  failures integer not null default 1 check (failures >= 1)
);

alter table public.menu_photo_failures enable row level security;
revoke all on table public.menu_photo_failures from public, anon, authenticated;
grant select on table public.menu_photo_failures to authenticated;

drop policy if exists menu_photo_failures_admin_read on public.menu_photo_failures;
create policy menu_photo_failures_admin_read on public.menu_photo_failures
  for select to authenticated using (public.azal_is_admin());

create or replace function public.log_menu_photo_failure(p_item uuid, p_cause text)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  -- Unknown dish or unknown cause: say nothing, change nothing (no oracle for which ids exist).
  if p_item is null or p_cause is null or p_cause not in ('load_error', 'offline') then return; end if;
  if not exists (select 1 from public.menu_items where id = p_item) then return; end if;
  insert into public.menu_photo_failures as f (menu_item_id, cause)
  values (p_item, p_cause)
  on conflict (menu_item_id) do update
    set cause = excluded.cause,
        last_failed_at = now(),
        failures = f.failures + 1
    where f.last_failed_at < now() - interval '1 hour';
end;
$$;

revoke all on function public.log_menu_photo_failure(uuid, text) from public;
grant execute on function public.log_menu_photo_failure(uuid, text) to anon, authenticated;
