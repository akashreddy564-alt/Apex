-- 042: The oldest app build allowed in. Builds below it see a "please update"
-- screen with an App Store button and can't use the app until they update.
--
-- Raise min_build only once that build is live on the App Store, or people
-- are locked out with nothing to update to:
--   update public.app_min_build set min_build = 15 where platform = 'ios';
-- 0 means nobody is blocked.

create table if not exists public.app_min_build (
  platform text primary key check (platform in ('ios', 'android')),
  min_build integer not null default 0 check (min_build >= 0),
  updated_at timestamptz not null default now()
);

insert into public.app_min_build (platform, min_build) values ('ios', 0), ('android', 0)
on conflict (platform) do nothing;

alter table public.app_min_build enable row level security;

-- Read before sign-in too, so a signed-out old build is caught; nobody writes from the app.
drop policy if exists "app_min_build readable" on public.app_min_build;
create policy "app_min_build readable" on public.app_min_build for select to anon, authenticated using (true);

grant select on public.app_min_build to anon, authenticated;
