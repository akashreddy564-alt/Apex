-- Read-only. The trail search check list from
-- docs/superpowers/specs/2026-12-11-smart-trail-search-design.md, as pass/fail
-- rows. Run it after migration 050 and scripts/catalog/load_places.py; every
-- row should be true. Changes nothing, so it is safe on the live project.
--
-- What can't be tested without writing (a trail with no score yet, switching to
-- the anon role, rescoring) is in scripts/search/local_checks.sql, which is for
-- a local database only.
with places (place, lon, lat) as (values
  ('Denver',    -104.9903, 39.7392),
  ('Atlanta',    -84.3880, 33.7490),
  ('Seattle',   -122.3321, 47.6062),
  ('Dahlonega',  -83.9849, 34.5326),
  ('Boulder',   -105.2705, 40.0150),
  ('Anchorage', -149.9003, 61.2181),
  ('Ames',       -93.6199, 42.0308),
  ('Zion',      -112.9800, 37.2500)
),
known as materialized (
  select p.place, t.name, t.region, t.rank
  from places p
  cross join lateral public.trails_by_place(p.lon, p.lat, 96561, known => true, lim => 50)
    with ordinality t (id, name, region, tag, well_known, lon, lat, away_m, rank)
),
falls as materialized (
  select t.tag from public.trails_by_place(-83.9849, 34.5326, 96561, feature => 'waterfall', lim => 50) t
),
wide as materialized (
  select t.away_m from public.trails_by_place(-104.9903, 39.7392, 9999999, lim => 9999) t
),
-- Last Chance, CO: 16 trails within 60 miles on 2026-12-12 and hundreds just
-- beyond, so a limit that didn't work would fill all 50 rows.
lonely as materialized (
  select t.away_m from public.trails_by_place(-103.59, 39.74, 9999999, lim => 50) t
)
select step, ok
from (values
  (1,  'Denver: Mount Morrison is well known',      exists (select 1 from known where place = 'Denver' and name = 'Mount Morrison Trail')),
  (2,  'Denver: Bear Peak is well known',           exists (select 1 from known where place = 'Denver' and name like 'Bear Peak%')),
  (3,  'Atlanta: Stone Mountain Trail follows a road (064): found, not well known', not exists (select 1 from known where place = 'Atlanta' and name = 'Stone Mountain Trail')
                                                      and exists (select 1 from public.search_trails('stone mountain trail', st => 'GA') t where t.name = 'Stone Mountain Trail')),
  (4,  'Atlanta: Kennesaw Mountain is well known',  exists (select 1 from known where place = 'Atlanta' and name = 'Kennesaw Mountain Trail')),
  (5,  'Seattle: Mount Si is well known',           exists (select 1 from known where place = 'Seattle' and name = 'Mount Si')),
  (6,  'Seattle: Twin Falls is well known',         exists (select 1 from known where place = 'Seattle' and name = 'Twin Falls Trail')),
  (7,  'Dahlonega: Blood Mountain is well known',   exists (select 1 from known where place = 'Dahlonega' and name = 'Blood Mountain')),
  (8,  'Dahlonega: Yonah Mountain is well known',   exists (select 1 from known where place = 'Dahlonega' and name = 'Yonah Mountain Trail')),
  (9,  'Anchorage: at least 3 well known',          (select count(*) >= 3 from known where place = 'Anchorage')),
  (10, 'Ames: campus paths are not well known',     not exists (select 1 from known where place = 'Ames'
                                                      and name in ('Vet Med Trail', 'University Boulevard Trail'))
                                                      and exists (select 1 from public.trails where source = 'catalog' and name = 'Vet Med Trail')),
  (11, 'zion finds the national park first',        coalesce((select p.name = 'Zion National Park' from public.find_places('zion', lim => 1) p), false)),
  (12, 'Zion: Angels Landing is well known',        exists (select 1 from known where place = 'Zion' and name = 'Angels Landing')),
  (13, 'denver zoo finds no zoo',                   not exists (select 1 from public.find_places('denver zoo', lim => 50) p where p.name ilike '%zoo%')
                                                      and exists (select 1 from public.find_places('mount morrison'))),
  (14, 'stone mountain finds one first',            coalesce((select t.name like 'Stone Mountain%' from public.search_trails('stone mountain', lim => 1) t), false)),
  (15, 'twin falls finds one first',                coalesce((select t.name like 'Twin Falls%' from public.search_trails('twin falls', lim => 1) t), false)),
  (16, 'crystal lake juneau finds it',              exists (select 1 from public.search_trails('crystal lake juneau') t
                                                      where t.name = 'Crystal Lake Trail' and t.region = 'Juneau, AK')),
  (17, '%%% and ___ find nothing',                  not exists (select 1 from public.search_trails('%%%'))
                                                      and not exists (select 1 from public.search_trails('___'))),
  (18, 'a quote and an emoji do no harm',           (select count(*) >= 0 from public.search_trails(''''))
                                                      and (select count(*) >= 0 from public.search_trails('café 🏔'))),
  (19, 'Dahlonega: waterfall filter',               (select count(*) >= 1 and bool_and(coalesce(tag = 'waterfall', false)) from falls)),
  (20, 'at most 50 rows',                           (select count(*) between 1 and 50 from wide)
                                                      and (select count(*) <= 50 from public.search_trails('trail', lim => 9999))),
  (21, 'nothing over 60 miles away',                (select count(*) between 1 and 49 and bool_and(away_m <= 96561) from lonely)),
  (22, 'anon can run the three functions',          has_function_privilege('anon', 'public.find_places(text, double precision, double precision, integer)', 'execute')
                                                      and has_function_privilege('anon', 'public.trails_by_place(double precision, double precision, integer, text, boolean, text, text, text, integer)', 'execute')
                                                      and has_function_privilege('anon', 'public.search_trails(text, text, double precision, double precision, text, text, text, integer)', 'execute')),
  (23, 'anon and signed-in hikers cannot read the tables', not exists (
                                                      select 1
                                                      from unnest(array['anon', 'authenticated']) r,
                                                        unnest(array['apex_private.notable_places', 'apex_private.feature_points', 'apex_private.graded_lines', 'apex_private.not_well_known', 'apex_private.trail_search']) t
                                                      where has_schema_privilege(r, 'apex_private', 'usage')
                                                        or has_table_privilege(r, t, 'select, insert, update, delete'))),
  (24, 'a misspelled name still finds it first',    coalesce((select t.name = 'Bierstadt Lake Trail' from public.search_trails('biestadt lake trail', lim => 1) t), false)),
  (25, 'Seattle: a climbing route is not well known', (select count(*) > 0 and not bool_or(well_known)
                                                      from public.search_trails('mount constance route', near_lon => -122.3321, near_lat => 47.6062)
                                                      where name like 'Mount Constance Route%')),
  (26, 'Boulder: its own trails come early',        exists (select 1 from known where place = 'Boulder' and region = 'Boulder, CO' and rank <= 3)),
  (27, 'Longs Peak is graded a climb: not well known', coalesce((select bool_and(not t.well_known)
                                                      from public.search_trails('longs peak trail', st => 'CO') t where t.name = 'Longs Peak Trail'), false)),
  (28, 'The Subway: all three found, none well known', (select count(*) = 3 and not bool_or(well_known)
                                                      from public.search_trails('the subway', st => 'UT') where name like 'The Subway%')),
  (29, 'Zion: the Narrows from the top is not well known, from the bottom it is', not exists (select 1 from known where name like 'Zion Narrows Top-Down%' or name like 'The Subway%')
                                                      and exists (select 1 from known where place = 'Zion' and name like 'Zion Narrows Bottom-Up%')),
  (30, 'The Brothers, Sloan Peak and Mt. Daniel: found, not well known', (select count(*) = 3 and not bool_or(well_known) from (values
                                                      ('The Brothers Trail #821'), ('Sloan Peak Trail'), ('Mt. Daniel')) w (name)
                                                      cross join lateral (select t.well_known from public.search_trails(w.name, st => 'WA') t where t.name = w.name) x)),
  (31, 'every trail on that list is in the catalog', (select count(*) >= 10 and bool_and(t.id is not null)
                                                      from apex_private.not_well_known n left join public.trails t on t.id = n.trail_id and t.source = 'catalog')),
  (32, 'Anchorage: a planned trail is not nearby, only found by name', not exists (select 1 from public.trails_by_place(-149.9003, 61.2181, 96561, lim => 50) t where t.name ilike '%(planned)')
                                                      and exists (select 1 from public.search_trails('coastal to ship') t where t.name ilike '%(planned)')),
  (33, 'Denver and Boulder: no city street leads the nearest', not exists (select 1 from places p cross join lateral public.trails_by_place(p.lon, p.lat, 96561, lim => 20) t
                                                      where p.place in ('Denver', 'Boulder') and t.name in ('16th Street Mall', '28th Street Path', 'US 36 Bikeway'))),
  (34, 'mt si finds Mount Si first, the peak and the trail', coalesce((select p.name = 'Mount Si' from public.find_places('mt si', lim => 1) p), false)
                                                      and coalesce((select t.name = 'Mount Si' from public.search_trails('mt si', lim => 1) t), false)),
  (35, 'mt daniel and mount daniel find Mt. Daniel first', (select count(*) = 3 and bool_and(t.name = 'Mt. Daniel') from unnest(array['mt daniel', 'mount daniel', 'mt. daniel']) q
                                                      cross join lateral public.search_trails(q, lim => 1) t)),
  (36, 'Three Fingers, White Chuck Mountain and Mount Pugh: found, not well known', (select count(*) = 3 and not bool_or(well_known) from (values
                                                      ('Three Fingers-Goat Flats-Saddle Lake Trail'), ('White Chuck Mountain Trail'), ('Mount Pugh Trail')) w (name)
                                                      cross join lateral (select t.well_known from public.search_trails(w.name, st => 'WA') t where t.name = w.name) x))
) as checks (n, step, ok)
order by n;
