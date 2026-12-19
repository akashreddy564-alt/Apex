-- A past hike logged without a day keeps saying so after it syncs.
-- Before this the flag lived only on the phone, so every pull reset it and
-- the hike showed its stand-in date (Jan 1) everywhere.
alter table public.hike_logs
  add column if not exists date_unknown boolean not null default false;

-- New columns go at the end so `create or replace view` keeps the old ones.
create or replace view public.hike_logs_api
with (security_invoker = true) as
select
  id,
  user_id,
  trail_id,
  duration_seconds,
  photos,
  notes,
  case
    when recorded_path is null then null
    else st_asgeojson(recorded_path)::jsonb
  end as recorded_path,
  created_at,
  distance_km,
  terrain,
  conditions,
  difficulty,
  hike_type,
  elevation_gain_m,
  companions,
  gear,
  hidden,
  date_unknown
from public.hike_logs;

grant select on public.hike_logs_api to authenticated;

-- Hikes already posted with no date were logged without one.
update public.hike_logs l
set date_unknown = true
from public.posts p
where p.id = l.id and p.hiked_at is null and not l.date_unknown;
