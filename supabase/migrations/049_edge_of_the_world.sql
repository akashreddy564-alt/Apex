-- Edge of the World (the Amicalola River Trail) in Dawson Forest WMA,
-- Dawsonville, GA. OpenStreetMap has no line by either name, so the bulk
-- catalog never picked it up. Added by hand: about 2.4 mi out and back to the
-- rapids, trailhead in the Dawson Forest Amicalola tract off GA-53. No route
-- line until one is recorded. Safe to run again.
insert into public.trails (id, name, region, state, distance_km, elevation_profile, source, trailhead)
values (
  'c7e1d4a2-3b5f-4e8a-9d61-2f0b7a4c8e15',
  'Edge of the World Trail (Amicalola River Trail)',
  'Dawsonville, GA',
  'GA',
  3.9,
  '[]'::jsonb,
  'catalog',
  st_setsrid(st_makepoint(-84.216267, 34.422972), 4326)
)
on conflict (id) do nothing;
