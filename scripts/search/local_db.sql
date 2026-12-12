-- A throwaway local database for testing trail search (migration 050) away from
-- the live project. It copies what search touches on live: the two API roles,
-- the schemas, the extensions and where they sit, the trails table with its
-- indexes, and the functions from 023 and 047. Never run it on Supabase.
--
--   initdb -D <dir> -U postgres -A trust -E UTF8 --locale=en_US.UTF-8 \
--     --locale-provider=icu --icu-locale=en-US
--   pg_ctl -D <dir> -o "-c listen_addresses='' -k <socket dir> -p 54329" start
--   createdb -h <socket dir> -p 54329 -U postgres apex
--   psql -h <socket dir> -p 54329 -U postgres -d apex -v ON_ERROR_STOP=1 -f scripts/search/local_db.sql
--
-- Then load trails with scripts/catalog/load_catalog.py, run migration 050 the
-- same way as this file, and load places with scripts/catalog/load_places.py.
-- Safe to run more than once. It is one transaction that stops at the first
-- error, so on the wrong database the check below leaves everything as it was.
\set ON_ERROR_STOP 1
begin;

do $$
begin
  if exists (select 1 from pg_namespace where nspname in ('storage', 'vault')) then
    raise exception 'this looks like a Supabase project, not a local database';
  end if;
  if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon nologin; end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated nologin; end if;
end $$;

create schema if not exists extensions;
grant usage on schema extensions to anon, authenticated;
create schema if not exists apex_private;
revoke all on schema apex_private from public, anon, authenticated;
grant usage on schema public to anon, authenticated;

-- Supabase opens everything new in public to the API roles; a migration has to
-- take rights away itself, so the copy does the same.
alter default privileges in schema public grant all on tables to anon, authenticated;
alter default privileges in schema public grant execute on functions to anon, authenticated;

-- On live these two sit in public, not in extensions.
create extension if not exists postgis schema public;
create extension if not exists pg_trgm schema public;

create schema if not exists auth;
create table if not exists auth.users (id uuid primary key);

-- public.trails as it stands on live after 049.
create table if not exists public.trails (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  region text not null,
  distance_km numeric check (distance_km > 0),
  elevation_gain_m integer check (elevation_gain_m >= 0),
  peak_elevation_m integer check (peak_elevation_m >= 0),
  path geography(LineString, 4326),
  elevation_profile jsonb not null default '[]'::jsonb check (jsonb_typeof(elevation_profile) = 'array'),
  avg_moving_time_seconds integer,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  source text not null default 'catalog' check (source in ('catalog', 'user')),
  owner_id uuid references auth.users (id) on delete cascade,
  osm_ref text,
  shape text check (shape is null or shape in ('loop', 'out-and-back', 'point-to-point')),
  trailhead geography(Point, 4326),
  state text,
  constraint trails_owner_matches_source check ((source = 'user') = (owner_id is not null))
);
alter table public.trails enable row level security;
create index if not exists trails_region_idx on public.trails (region);
create index if not exists trails_name_trgm_idx on public.trails using gin (name gin_trgm_ops);
create index if not exists trails_owner_idx on public.trails (owner_id);
create index if not exists trails_trailhead_gix on public.trails using gist (trailhead);
create index if not exists trails_user_source_idx on public.trails (owner_id) where source = 'user';

-- load_catalog.py looks at these before it removes a repeat.
create table if not exists public.hike_logs (trail_id uuid);
create table if not exists public.trail_rankings (trail_id uuid);

\ir ../../supabase/migrations/023_catalog_search.sql
\ir ../../supabase/migrations/047_search_words.sql

commit;
