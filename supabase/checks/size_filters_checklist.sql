-- Read-only. Run after migration 055; every row should be true.
-- Length, climb, time, moderate and sort in find_trails, near Denver.
with denver as (select -104.9903 as lon, 39.7392 as lat),
under5 as materialized (
  select f.* from denver d, public.find_trails(d.lon, d.lat, 96561, max_km => 8.05, lim => 50) f
),
over2000 as materialized (
  select f.* from denver d, public.find_trails(d.lon, d.lat, 96561, min_gain_m => 610, lim => 50) f
),
twohours as materialized (
  select f.* from denver d, public.find_trails(d.lon, d.lat, 96561, min_minutes => 90, max_minutes => 150, lim => 50) f
),
longest as materialized (
  select f.*, row_number() over () as n from denver d, public.find_trails(d.lon, d.lat, 96561, known => true, sort => 'longest', lim => 20) f
),
moderate as materialized (
  select f.id from denver d, public.find_trails(d.lon, d.lat, 96561, effort => 'moderate', lim => 50) f
),
plain as materialized (
  select f.id from denver d, public.find_trails(d.lon, d.lat, 96561, lim => 30) f
),
old as materialized (
  select t.id from denver d, public.trails_by_place(d.lon, d.lat, 96561, lim => 30) t
)
select step, ok
from (values
  (1, 'under 5 mi: some trails, none longer',        (select count(*) > 0 and bool_and(hike_km <= 8.05) from under5)),
  (2, 'over 2,000 ft: some trails, none less',       (select count(*) > 0 and bool_and(gain_m >= 610) from over2000)),
  (3, '1.5 to 2.5 hours: all inside the estimate',   (select count(*) > 0 and bool_and(minutes between 90 and 150) from twohours)),
  (4, 'longest first, among well-known',             (select count(*) > 1 and bool_and(well_known) from longest)
                                                       and not exists (select 1 from longest a join longest b on b.n = a.n + 1 where b.hike_km > a.hike_km)),
  (5, 'moderate is neither easier nor harder',       (select count(*) > 0 from moderate)
                                                       and not exists (select 1 from moderate m join apex_private.trail_search s on s.trail_id = m.id where s.effort is not null)),
  (6, 'no filters: same trails as trails_by_place',  (select array_agg(id order by id) from plain) = (select array_agg(id order by id) from old)),
  (7, 'old trails_by_place still answers',           (select count(*) > 0 from old)),
  (8, 'signed-out phones may call it',               has_function_privilege('anon', 'public.find_trails(double precision, double precision, integer, text, boolean, text, text, text, real, real, integer, integer, integer, integer, text, integer)', 'execute'))
) v(n, step, ok)
order by n;
