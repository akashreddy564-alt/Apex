-- LOCAL DATABASE ONLY (scripts/search/local_db.sql). The trail search checks
-- that have to write: made-up trails and places in the sea off Africa (state
-- 'ZZ'), removed scores, the anon role, rescoring. Everything is rolled back.
-- Every row should be true. Run it from the top of the repo: it reads a list in
-- scripts/search/fixtures. The read-only list is supabase/checks/search_checklist.sql.
\set ON_ERROR_STOP 1
\pset pager off
begin;
do $$
begin
  if exists (select 1 from pg_namespace where nspname in ('storage', 'vault')) then
    raise exception 'this looks like a Supabase project: run search_checklist.sql instead';
  end if;
end $$;

create temp table results (n serial, step text, ok boolean);
grant insert on results to anon;
grant usage on sequence results_n_seq to anon;
create temp table before_rebuild as select md5(string_agg(t::text, '' order by id)) as h from public.trails t;

-- 1. The rules, on a made-up map. 0.001 degrees of latitude is about 110.6 m.
insert into auth.users values ('00000000-0000-4000-8000-0000000000aa');
insert into apex_private.feature_points (id, name, kind, state, point) values
  ('gnis/z1', 'Testy Peak',  'summit',    'ZZ', st_point(-30, 0, 4326)),
  ('osm/z2',  'Testy Falls', 'waterfall', 'ZZ', st_point(-30, 0.1025, 4326)),
  ('osm/z3',  '',            'waterfall', 'ZZ', st_point(-30, 0.2020, 4326)),
  ('osm/z4',  '',            'waterfall', 'ZZ', st_point(-30, 0.3005, 4326)),
  ('gnis/z5', 'Testy Lake',  'lake',      'ZZ', st_point(-30, 0.4025, 4326));
insert into apex_private.notable_places (qid, name, kind, state, point, languages) values
  ('z1', 'Testy Peak',         'peak', 'ZZ', st_point(-30, 0, 4326), 9),
  ('z2', 'Quokka',             'park', 'ZZ', st_point(-30, 0.5001, 4326), 19),
  ('z3', 'Wombat',             'park', 'ZZ', st_point(-30, 0.605, 4326), 19),
  ('z4', 'Numbat',             'park', 'ZZ', st_point(-30, 0.720, 4326), 19),
  ('z5', 'Zzyzx National Park', 'park', 'ZZ', st_point(-30, 0.9, 4326), 30),
  ('z6', 'Zzyzx',              'peak', 'ZZ', st_point(-30, 0.9, 4326), 3),
  ('z7', 'Zzyzx Ridge',        'peak', 'ZZ', st_point(-30, 0.9, 4326), 90),
  ('z8', 'Upper Zzyzx',        'peak', 'ZZ', st_point(-30, 0.9, 4326), 99),
  ('z9', '100% Zzyzx_Odd\',    'peak', 'ZZ', st_point(-30, 0.9, 4326), 1);

create function pg_temp.trail(n integer, name text, lat float8, km numeric, gain integer, st text default 'ZZ', region text default 'Seaville, ZZ')
returns void language sql as $$
  insert into public.trails (id, name, region, state, distance_km, elevation_gain_m, path, trailhead)
  values (('00000000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid, name, region, st, km, gain,
    st_setsrid(st_makeline(st_point(-30, lat), st_point(-30 - km::float8 / 111.32 / cos(radians(lat)), lat)), 4326)::geography,
    st_point(-30, lat, 4326)::geography);
$$;
select pg_temp.trail(1, 'Testy Peak Trail', 0, 2.2, 300) \g /dev/null
select pg_temp.trail(2, 'Aaa Path', 0.1, 2, 10) \g /dev/null
-- unnamed waterfall 221 m away
select pg_temp.trail(3, 'Bbb Path', 0.2, 2, 10) \g /dev/null
-- unnamed waterfall 55 m away
select pg_temp.trail(4, 'Ccc Path', 0.3, 2, 10) \g /dev/null
select pg_temp.trail(5, 'Ddd Path', 0.4, 2, 10) \g /dev/null
-- 11 m from Quokka
select pg_temp.trail(6, 'Eee Path', 0.5, 4, 700) \g /dev/null
-- 553 m from Wombat
select pg_temp.trail(7, 'Fff Path', 0.6, 2, 0) \g /dev/null
-- 2.2 km from Numbat
select pg_temp.trail(8, 'Ggg Path', 0.7, 2, 0) \g /dev/null
select pg_temp.trail(9, 'Quokka Bike Route', 0.5, 0.5, 0) \g /dev/null
select pg_temp.trail(10, 'Waterfalling Peaks Lakeside', 0.8, 10, 800) \g /dev/null
select pg_temp.trail(11, 'Hidden Falls Summit Lake', 0.81, 10, 800) \g /dev/null
select pg_temp.trail(12, 'Curated One', 0.82, 2, 0, null, 'Seaville, ZZ') \g /dev/null
select pg_temp.trail(13, 'Curated Two', 0.001, 2, 0, null, 'Seaville') \g /dev/null
insert into public.trails (id, name, region, source, owner_id, trailhead, distance_km)
values ('00000000-0000-4000-8000-000000000099', 'Testy Peak Secret', 'Seaville, ZZ', 'user',
  '00000000-0000-4000-8000-0000000000aa', st_point(-30, 0, 4326), 2);

-- Before any score exists.
insert into results (step, ok) values
  ('unscored: in search_trails, no tag, not well known', (select count(*) = 1 from public.search_trails('testy peak trail') where id = '00000000-0000-4000-8000-000000000001' and tag is null and not well_known)),
  ('unscored: in trails_by_place', (select count(*) = 1 from public.trails_by_place(-30, 0, 1000) where name = 'Testy Peak Trail' and tag is null and not well_known)),
  ('unscored: in trails_by_place by state', (select count(*) = 13 from public.trails_by_place(st => 'ZZ', lim => 50))),
  ('unscored: not in known', not exists (select 1 from public.trails_by_place(-30, 0, 96561, known => true)));

create temp table first_run as select apex_private.rebuild_trail_search('ZZ') as n;
create temp view s as select right(trail_id::text, 2)::integer as n, t.* from apex_private.trail_search t where state = 'ZZ';
insert into results (step, ok) values
  ('rebuild counts its state', (select n = 13 from first_run)),
  ('name match counts double', (select abs(base_score - (ln(10) * 2 + 0.75)) < 0.001 and well_known and is_summit from s where n = 1)),
  ('within 150 m counts 1.5, climb stops at 600 m', (select abs(base_score - (ln(20) * 1.5 + 1.5)) < 0.001 and well_known from s where n = 6)),
  ('within 800 m counts 0.7, never well known', (select abs(base_score - ln(20) * 0.7) < 0.001 and not well_known from s where n = 7)),
  ('within 3 km counts 0.25', (select abs(base_score - ln(20) * 0.25) < 0.001 from s where n = 8)),
  ('clutter and under 1 km each cost 1', (select abs(base_score - (ln(20) * case when similarity('quokka bike route', 'quokka') >= 0.5 then 2 else 1.5 end - 2)) < 0.001 and clutter and not well_known from s where n = 9)),
  ('named waterfall at 276 m tags', (select is_waterfall from s where n = 2)),
  ('unnamed waterfall tags at 55 m, not at 221 m', (select is_waterfall from s where n = 4) and (select not is_waterfall from s where n = 3)),
  ('lake at 276 m tags', (select is_lake from s where n = 5)),
  ('feature words must be whole', (select not is_waterfall and not is_summit and not is_lake from s where n = 10)),
  ('feature words in the name', (select is_waterfall and is_summit and is_lake from s where n = 11)),
  ('effort bands', (select effort = 'harder' from s where n = 11) and (select effort = 'easier' from s where n = 2) and (select effort is null from s where n = 1)),
  ('curated is well known; state from region', (select well_known from s where n = 12)),
  ('curated with no town: state from the nearest feature', (select well_known from s where n = 13)),
  ('a tag shows waterfall before summit before lake', (select tag = 'waterfall' from public.search_trails('hidden falls summit lake') limit 1)),
  ('a feature filter is the tag shown', (select bool_and(tag = 'summit') and count(*) = 3 from public.trails_by_place(st => 'ZZ', feature => 'summit'))
    and (select tag = 'lake' from public.search_trails('hidden falls summit lake', feature => 'lake') limit 1)),
  ('effort filter', (select array_agg(name) = '{Hidden Falls Summit Lake,Waterfalling Peaks Lakeside}' from (select name from public.trails_by_place(st => 'ZZ', effort => 'harder') order by 1) x)),
  ('known by state, best first, no distance', (select array_agg(name) = '{Eee Path,Testy Peak Trail,Curated Two,Curated One}' and bool_and(away_m is null) from public.trails_by_place(st => 'zz', known => true))),
  ('known => false leaves them out', (select bool_and(not well_known) and count(*) = 9 from public.trails_by_place(st => 'ZZ', known => false))),
  ('clutter sinks under farther trails', (select array_agg(name) = '{Eee Path,Quokka Bike Route}' from public.trails_by_place(-30, 0.5, 2000)) and (select (array_agg(name))[count(*)] = 'Quokka Bike Route' and count(*) = 6 from public.trails_by_place(-30, 0.5, 23000))),
  ('a hiker''s own trail never shows', not exists (select 1 from public.search_trails('testy peak secret') where name like '%Secret') and not exists (select 1 from public.trails_by_place(-30, 0, 1000) where name like '%Secret')),
  ('place order: exact, then languages', (select array_agg(id) = '{z5,z6,z8,z7,z9}' from public.find_places('zzyzx', lim => 50))),
  ('place away_m', (select away_m between 110000 and 111000 from public.find_places('zzyzx', -30, -0.1, 1))),
  ('place wildcards are plain text', (select array_agg(id) = '{z9}' from public.find_places('0% zzyzx_odd\')) and not exists (select 1 from public.find_places('%%%')) and not exists (select 1 from public.find_places('zzyzx%'))),
  ('bad points give nothing', not exists (select 1 from public.trails_by_place('NaN', 'NaN')) and not exists (select 1 from public.trails_by_place(200, 95)) and not exists (select 1 from public.trails_by_place()) and not exists (select 1 from public.trails_by_place(-30, null)) and not exists (select 1 from public.trails_by_place('Infinity', 0))),
  ('search ignores a bad point', (select away_m is null from public.search_trails('testy peak trail', near_lon => 'NaN', near_lat => 0) limit 1)),
  ('null and odd limits', (select count(*) = 1 from public.trails_by_place(st => 'ZZ', lim => -5)) and (select count(*) > 1 from public.trails_by_place(st => 'ZZ', lim => null)) and (select count(*) >= 1 from public.trails_by_place(-30, 0, null))),
  ('null and short text', not exists (select 1 from public.search_trails(null)) and not exists (select 1 from public.search_trails('ab')) and not exists (select 1 from public.find_places(null)) and not exists (select 1 from public.find_places(''))),
  ('search narrows by state', (select count(*) >= 1 and bool_and(region like '%ZZ' or region = 'Seaville') from public.search_trails('path', st => 'ZZ', lim => 50)));

-- What may be called well known. A place with 39 languages sits beside each trail,
-- so only the rule under test can keep one out.
insert into apex_private.notable_places (qid, name, kind, state, point, languages)
select 'w' || n, 'Bilby', 'park', 'VV', st_point(-30, 30 + n, 4326), 39 from generate_series(20, 49) n;
select pg_temp.trail(n, name, 30 + n, 5, gain, 'VV') from (values (20, 'North Climbing Trail', 400), (21, 'Bunyip climber''s trail', 400),
  (22, 'Bunyip Ridge Traverse', 400), (23, 'East Couloir', 400), (24, 'Bunyip Scramble', 400), (25, 'Bunyip Route #1', 400), (26, 'Bunyip Bootpath', 400),
  (27, 'Canyon Top-Down Approach', 400), (28, 'Bunyip Winter Route Trail', 400), (29, 'Bunyip Glacier Route', 400),
  (30, 'Appalachian Approach Trail', 400), (31, 'Glacier Gorge Trail', 400), (32, 'Traverse City Trail', 400), (33, 'Narrows Day-Hiking Route', 400),
  (34, 'Winter Park Trail', 400), (35, 'Steep All Over', 1600), (36, 'Steep In One Place', 700), (37, 'Steep Enough', 700),
  (38, 'Bunyip Boot Trail', 400), (39, 'Bunyip Boot Track', 400), (43, 'Steep With No Line', 1600)) v(n, name, gain) \g /dev/null
-- 450 m up in one kilometre, then 250 m over four; and 350 m up in the first.
update public.trails set elevation_profile = (select jsonb_agg(jsonb_build_object('distance_m', d, 'elevation_m', case when d <= 1000 then d * .45 else 450 + (d - 1000) * .0625 end)) from generate_series(0, 5000, 100) d) where name = 'Steep In One Place';
update public.trails set elevation_profile = (select jsonb_agg(jsonb_build_object('distance_m', d, 'elevation_m', case when d <= 1000 then d * .35 else 350 + (d - 1000) * .0875 end)) from generate_series(0, 5000, 100) d) where name = 'Steep Enough';
-- Long lines have points further apart. Points every 390 or 630 m, with the first
-- 1,170 or 1,260 m at 450 m up per km, or at 350; then level.
select pg_temp.trail(n, name, 30 + n, 30, 700, 'VV') from (values (40, 'Steep Between 390 m Points'), (41, 'Steep Between 630 m Points'), (42, 'Gentler Between 630 m Points')) v(n, name) \g /dev/null
update public.trails t set elevation_profile = (select jsonb_agg(jsonb_build_object('distance_m', d, 'elevation_m', least(d, top) * rate)) from generate_series(0, 30000, gap) d)
from (values ('Steep Between 390 m Points', 390, 1170, .45), ('Steep Between 630 m Points', 630, 1260, .45), ('Gentler Between 630 m Points', 630, 1260, .35)) v(name, gap, top, rate)
where t.name = v.name;
update public.trails set path = null where name = 'Steep With No Line';
-- Both have a famous peak 553 m off, too far to be a link; one also has a small park on its line.
insert into apex_private.notable_places (qid, name, kind, state, point, languages) values
  ('w50', 'Bilby Peak', 'peak', 'VV', st_point(-30, 80.005, 4326), 120),
  ('w54', 'Bilby Peak', 'peak', 'VV', st_point(-30, 83.005, 4326), 120),
  ('w51', 'Numbat Yard', 'park', 'VV', st_point(-30, 80, 4326), 1),
  ('w52', 'Potoroo Falls', 'waterfall', 'VV', st_point(-30, 81, 4326), 20),
  ('w53', 'Potoroo Peak', 'peak', 'VV', st_point(-30, 82, 4326), 20);
-- Beside a place with 2 languages: 2.65 with 400 m of climb, 2.4 with 300.
insert into apex_private.notable_places (qid, name, kind, state, point, languages) values
  ('w55', 'Numbat Yard', 'park', 'VV', st_point(-30, 10, 4326), 2);
select pg_temp.trail(55, 'Just Over The Line', 10, 5, 400, 'VV') \g /dev/null
select pg_temp.trail(56, 'Just Under The Line', 10, 5, 300, 'VV') \g /dev/null
select pg_temp.trail(50, 'Linked Elsewhere', 80, 5, 400, 'VV') \g /dev/null
select pg_temp.trail(51, 'Linked Nowhere', 83, 5, 400, 'VV') \g /dev/null
-- Each has all three flags by name; the place beside it decides the tag.
select pg_temp.trail(52, 'Aa Falls Peak Lake', 81, 5, 400, 'VV') \g /dev/null
select pg_temp.trail(53, 'Bb Falls Peak Lake', 82, 5, 400, 'VV') \g /dev/null
select pg_temp.trail(54, 'Cc Falls Path', 82, 5, 400, 'VV') \g /dev/null
-- Paths mappers have graded. Trails run west from longitude -30; each graded line
-- covers from_m to to_m of one, off_m north of it.
create function pg_temp.graded(id text, grade integer, lat float8, from_m float8, to_m float8, off_m float8 default 0)
returns void language sql as $$
  insert into apex_private.graded_lines (id, grade, line) values (id, grade, st_setsrid(st_makeline(
    st_point(-30 - from_m / 111320 / cos(radians(lat)), lat + off_m / 110574),
    st_point(-30 - to_m / 111320 / cos(radians(lat)), lat + off_m / 110574)), 4326)::geography);
$$;
insert into apex_private.notable_places (qid, name, kind, state, point, languages)
select 'g' || n, 'Bilby', 'park', 'VV', st_point(-30, n, 4326), 39 from generate_series(11, 20) n;
select pg_temp.trail(100 + n, name, n, 5, gain, 'VV') from (values (11, 'Graded 4 For 150 m', 400), (12, 'Graded 4 For 60 m', 400),
  (13, 'Graded 4 Crossed', 400), (14, 'Graded 4 In Two Ways', 400), (15, 'Graded 4 Next Door', 400),
  (17, 'Graded 4 Mapped Twice', 400), (16, 'Graded 4 For 60 m, Steep', 1600)) v(n, name, gain) \g /dev/null
select pg_temp.trail(120, 'Graded 4 Curated', 20, 5, 400, null, 'Seaville, VV') \g /dev/null
select pg_temp.graded('osm/t' || n, grade, lat, a, b, off) from (values (1, 4, 11, 1000, 1150, 0), (2, 5, 12, 1000, 1060, 0),
  (4, 4, 14, 1000, 1060, 0), (5, 6, 14, 3000, 3060, 0), (6, 4, 15, 1000, 2000, 20), (7, 4, 16, 1000, 1060, 0),
  (8, 4, 17, 1000, 1060, 0), (9, 5, 17, 1010, 1070, 0),
  (12, 4, 20, 0, 5000, 0)) v(n, grade, lat, a, b, off) \g /dev/null
-- One that meets its trail at a shallow angle, 1 in 3: 63 m of it is within 10 m.
insert into apex_private.graded_lines (id, grade, line) values ('osm/t3', 4, st_setsrid(st_makeline(
  st_point(-30 - 1000 / 111320.0 / cos(radians(13)), 13 + 200 / 110574.0), st_point(-30 - 2200 / 111320.0 / cos(radians(13)), 13 - 200 / 110574.0)), 4326)::geography);
select apex_private.rebuild_trail_search('VV') \g /dev/null
create temp view v as select t.name, s.well_known, s.base_score from public.trails t join apex_private.trail_search s on s.trail_id = t.id where s.state = 'VV';
insert into results (step, ok) select 'never well known: ' || name, not well_known and base_score > 3 from v
  where name ~ '(Climbing|climber|Ridge Traverse|Couloir|Scramble|Route #1|Bootpath|Top-Down|Winter Route|Glacier Route|Steep All|Steep In|Steep Between|Steep With)';
insert into results (step, ok) select 'still well known: ' || name, well_known from v
  where name ~ '(Appalachian|Gorge|Traverse City|Hiking Route|Winter Park|Steep Enough|Gentler|Boot Trail|Boot Track)';
insert into results (step, ok) values
  ('Linked Elsewhere: a famous place nearby is not enough, any linked place is', (select array_agg(well_known order by name) = '{t,f}' and min(base_score) > 4 from v where name like 'Linked %')),
  ('the cut-off is 2.5', (select array_agg(well_known order by name) = '{t,f}' from v where name like 'Just %'));
insert into results (step, ok) values
  ('grade 4 over 100 m: a climb', (select not well_known and base_score > 4 from v where name = 'Graded 4 For 150 m')),
  ('grade 4, 60 m from each of two ways: a climb', (select not well_known from v where name = 'Graded 4 In Two Ways')),
  ('grade 4 over 60 m: not a climb', (select well_known from v where name = 'Graded 4 For 60 m')),
  ('two graded ways over the same 70 m count once', (select well_known from v where name = 'Graded 4 Mapped Twice')),
  ('crossing a graded path: not a climb', (select well_known from v where name = 'Graded 4 Crossed')),
  ('a graded path 20 m to the side: not a climb', (select well_known from v where name = 'Graded 4 Next Door')),
  ('too little of a grade leaves the steepness rule', (select not well_known from v where name = 'Graded 4 For 60 m, Steep')),
  ('only grades 4 to 6 are kept', (select pg_get_constraintdef(oid) like '%grade >= 4%grade <= 6%' from pg_constraint
    where conrelid = 'apex_private.graded_lines'::regclass and conname = 'graded_lines_grade_check')),
  ('curated trails skip grades', (select well_known from v where name = 'Graded 4 Curated')),
  ('15 climbs and 12 hikes were judged', (select count(*) filter (where not well_known) = 15 and count(*) filter (where well_known) = 12 from v where name !~ '^(Just|Linked|Graded) ')),
  ('a whole state lists climbs after the well known', (select max(r) filter (where well_known) < min(r) filter (where not well_known)
    from public.trails_by_place(st => 'VV', lim => 50) with ordinality x (id, name, region, tag, well_known, lon, lat, away_m, r))),
  ('a climb is still found by name and nearby', exists (select 1 from public.search_trails('steep in one place') where name = 'Steep In One Place')
    and exists (select 1 from public.trails_by_place(-30, 66, 1000) where name = 'Steep In One Place')),
  ('the place behind the fame picks the tag', (select array_agg(tag order by name) = '{waterfall,summit,waterfall}' from public.trails_by_place(st => 'VV', lim => 50) where name ~ '^(Aa|Bb|Cc) ')),
  ('a feature filter still wins', (select bool_and(tag = 'lake') and count(*) = 2 from public.trails_by_place(st => 'VV', feature => 'lake')));

-- Trails on the list of those never called well known, picked by hand or not.
insert into apex_private.notable_places (qid, name, kind, state, point, languages)
select 'n' || n, 'Bilby', 'park', 'TT', st_point(-30, n, 4326), 39 from generate_series(-12, -10) n;
select pg_temp.trail(70, 'Listed Canyon', -10, 5, 400, 'TT') \g /dev/null
select pg_temp.trail(71, 'Listed By Hand', -11, 5, 400, null, 'Seaville, TT') \g /dev/null
select pg_temp.trail(72, 'Unlisted Canyon', -12, 5, 400, 'TT') \g /dev/null
insert into apex_private.not_well_known (trail_id, reason) values
  ('00000000-0000-4000-8000-000000000070', 'Test'), ('00000000-0000-4000-8000-000000000071', 'Test');
select apex_private.rebuild_trail_search('TT') \g /dev/null
insert into results (step, ok) values
  ('a listed trail is never well known, picked by hand or not', (select array_agg(t.name) = '{Unlisted Canyon}' from apex_private.trail_search s join public.trails t on t.id = s.trail_id where s.state = 'TT' and s.well_known)),
  ('its score stays', (select min(base_score) > 4 from apex_private.trail_search where state = 'TT')),
  ('a listed trail is still found by name', exists (select 1 from public.search_trails('listed canyon') where name = 'Listed Canyon' and not well_known)),
  ('a listed trail is still in nearby and state lists', exists (select 1 from public.trails_by_place(-30, -10, 1000) where name = 'Listed Canyon')
    and (select count(*) = 3 from public.trails_by_place(st => 'TT')));

-- Trails not built or not open stay out of nearby and state lists. Innocent names stay in.
select pg_temp.trail(200 + n::integer, name, -50, 5, 10, 'SS') from unnest(array[
  'Numbat Link (planned)', 'Numbat Path (Proposed Segment)', 'Numbat Way [under construction]', 'Numbat Road 9 (Closed)', 'Numbat Walk (temporarily closed) North',
  'Numbat Cut (abandoned)', 'Numbat Run - Closed', 'Numbat Rise – under construction', 'Numbat Spur — not yet open',
  'Closed Canyon', 'Planned Parenthood Path', 'Numbat Loop (Closed Canyon)', 'Enclosed (disclosed)', 'Numbat - Closed Gate Trail', 'Abandoned Railroad',
  'Proposed Rock', 'Numbat Future Trail', 'Numbat (unmaintained)', 'Numbat-closed', 'Numbat (closed to bikes)']) with ordinality v(name, n) \g /dev/null
select apex_private.rebuild_trail_search('SS') \g /dev/null
insert into results (step, ok) values
  ('nearby: not built or not open is left out', (select array_agg(name order by name collate "C") from public.trails_by_place(-30, -50, 1000, lim => 50))
    = '{Abandoned Railroad,Closed Canyon,Enclosed (disclosed),Numbat (closed to bikes),Numbat (unmaintained),Numbat - Closed Gate Trail,Numbat Future Trail,Numbat Loop (Closed Canyon),Numbat-closed,Planned Parenthood Path,Proposed Rock}'),
  ('a state list leaves them out too', (select count(*) = 11 from public.trails_by_place(st => 'SS', lim => 50))),
  ('each is still found by name', (select count(*) = 9 from unnest(array['numbat link', 'numbat path', 'numbat way', 'numbat road 9', 'numbat walk', 'numbat cut', 'numbat run', 'numbat rise', 'numbat spur']) q
    where exists (select 1 from public.search_trails(q) t where lower(t.name) like q || '%')));

-- City streets are clutter, and clutter comes after everything else nearby, short trails too.
select pg_temp.trail(230 + n::integer, name, -55, 5, 10, 'RR') from unnest(array[
  '16th Bilby Mall', 'Bilby 36 Bikeway', 'Bilby Cycleway', 'Bilby Cycletrack', 'Bilby cycle track', 'Bilby Cycle Path', '28th Street Path',
  'Mallard Loop', 'Small Falls', 'Motorcycle Maintenance', 'Rinse Cycle Trail', '21st Street Pond Trail', 'Street Trail']) with ordinality v(name, n) \g /dev/null
select pg_temp.trail(250, 'Short Numbat Walk', -55.01, 0.5, 10, 'RR') \g /dev/null
select apex_private.rebuild_trail_search('RR') \g /dev/null
insert into results (step, ok) values
  ('street words are clutter, whole words only', (select array_agg(t.name order by t.name collate "C") = '{16th Bilby Mall,28th Street Path,Bilby 36 Bikeway,Bilby Cycle Path,Bilby Cycletrack,Bilby Cycleway,Bilby cycle track}'
    from apex_private.trail_search s join public.trails t on t.id = s.trail_id where s.state = 'RR' and s.clutter)),
  ('nearby: the short trail, then the clutter', (select array_agg(r) filter (where name = 'Short Numbat Walk') = '{7}' and count(*) = 14
    from public.trails_by_place(-30, -55, 5000) with ordinality x (id, name, region, tag, well_known, lon, lat, away_m, r)));

-- Known trails: 1 point per 10 miles. Quoll Far scores 1 more and is 22 km further.
insert into apex_private.notable_places (qid, name, kind, state, point, languages) values
  ('q1', 'Quoll', 'park', 'UU', st_point(-30, -40, 4326), 30), ('q2', 'Quoll', 'park', 'UU', st_point(-30, -40.2, 4326), 30);
select pg_temp.trail(60, 'Aaa Quoll Near', -40, 10, 0, 'UU') \g /dev/null
select pg_temp.trail(61, 'Bbb Quoll Far', -40.2, 10, 400, 'UU') \g /dev/null
select apex_private.rebuild_trail_search('UU') \g /dev/null
insert into results (step, ok) values
  ('a point of score is worth 10 miles', (select array_agg(name) = '{Aaa Quoll Near,Bbb Quoll Far}' from public.trails_by_place(-30, -40, 96561, known => true))),
  ('by state the score alone counts', (select array_agg(name) = '{Bbb Quoll Far,Aaa Quoll Near}' from public.trails_by_place(st => 'UU', known => true)));

insert into apex_private.notable_places (qid, name, kind, state, point, languages) values
  ('y1', 'Yabbie', 'peak', 'ZZ', st_point(-30, 0.9, 4326), 50), ('y2', 'Yabbie National Park and Preserve', 'park', 'ZZ', st_point(-30, 0.9, 4326), 40),
  ('y3', 'Great Yabbie Hills', 'park', 'ZZ', st_point(-30, 0.9, 4326), 30), ('y4', 'Yabbie Coaster', 'park', 'ZZ', st_point(-30, 0.9, 4326), 5),
  ('y5', 'Microyabbie', 'park', 'ZZ', st_point(-30, 0.9, 4326), 99);
insert into results (step, ok) values
  ('places: exact, whole words by languages, then the rest', (select array_agg(id) = '{y1,y2,y3,y4,y5}' from public.find_places('yabbie'))),
  ('places: a half-typed word', (select (array_agg(id))[3] = 'y3' from public.find_places('yabb')));

-- "mt" is Mount and "mtn" is Mountain, both ways; a last "mt" is Montana.
insert into apex_private.notable_places (qid, name, kind, state, point, languages) values
  ('m1', 'Mount Yibbo', 'peak', 'QQ', st_point(-30, -60, 4326), 9), ('m2', 'Mt. Yabbo', 'peak', 'QQ', st_point(-30, -60, 4326), 9),
  ('m3', 'Yobbo Mountain', 'peak', 'QQ', st_point(-30, -60, 4326), 9), ('m4', 'Yubbo Mtn', 'peak', 'QQ', st_point(-30, -60, 4326), 9);
select pg_temp.trail(260 + n::integer, name, -60, 5, 10, 'QQ', region) from (values (1, 'Mount Yibbo', 'Yibboville, QQ'), (2, 'Mt. Yabbo', 'Seaville, QQ'),
  (3, 'Yobbo Mountain Trail', 'Seaville, QQ'), (4, 'Yubbo Mtn. Trail', 'Seaville, QQ'), (5, 'Mt. Yibbolong Trail', 'Seaville, QQ'), (6, 'Quoll Walk', 'Yibbo, MT'),
  (7, 'Yibbo Mount', 'Seaville, QQ')) v(n, name, region) \g /dev/null
insert into results (step, ok) select 'place: ' || q, coalesce((select p.name = want from public.find_places(q) p limit 1), false)
  from (values ('mt yibbo', 'Mount Yibbo'), ('mt. yibbo', 'Mount Yibbo'), ('mt.yibbo', 'Mount Yibbo'), ('mount yabbo', 'Mt. Yabbo'), ('MT YABB', 'Mt. Yabbo'), ('mt. yabbo', 'Mt. Yabbo'),
    ('yobbo mtn', 'Yobbo Mountain'), ('yobbo mtn.', 'Yobbo Mountain'), ('yubbo mountain', 'Yubbo Mtn')) v(q, want);
insert into results (step, ok) select 'trail: ' || q, coalesce((select t.name = want from public.search_trails(q) t limit 1), false)
  from (values ('mt yibbo', 'Mount Yibbo'), ('mt. yibbo', 'Mount Yibbo'), ('mount yabbo', 'Mt. Yabbo'), ('mt yabbo', 'Mt. Yabbo'), ('mount yabb', 'Mt. Yabbo'), ('yobbo mtn', 'Yobbo Mountain Trail'),
    ('yubbo mountain trail', 'Yubbo Mtn. Trail'), ('seaville mt yabbo', 'Mt. Yabbo'), ('trail yubbo mountain', 'Yubbo Mtn. Trail')) v(q, want);
insert into results (step, ok) values
  ('a last mt is Montana', (select min(r) filter (where name = 'Quoll Walk') < coalesce(min(r) filter (where name = 'Mount Yibbo'), 99) from public.search_trails('yibbo, mt') with ordinality x (id, name, region, tag, well_known, lon, lat, away_m, r)) and not exists (select 1 from public.find_places('yibbo mt'))),
  ('wildcards stay plain text beside mt', not exists (select 1 from public.find_places('mt %')) and not exists (select 1 from public.find_places('mt _ibbo')));

-- Nothing under 3 letters or digits is looked up; trails say the same in search_trails.
insert into apex_private.notable_places (qid, name, kind, state, point, languages) values ('o1', 'Ox', 'peak', 'QQ', st_point(-30, -60, 4326), 9), ('o2', 'K29', 'peak', 'QQ', st_point(-30, -60, 4326), 9);
insert into results (step, ok) select 'too short for a place: ' || q, not exists (select 1 from public.find_places(q)) from unnest(array['o', 'ox', ' ox ', 'o''x', 'o. x', 'k2', '...']) q;
insert into results (step, ok) values ('three letters or digits are enough', (select count(*) = 1 from public.find_places('k29')) and (select count(*) >= 1 from public.find_places('mt y')));

-- The app spells mt and mtn the same way: lib/mountWords.test.ts reads this list too.
\set mount_words `cat scripts/search/fixtures/mountWords.json`
insert into results (step, ok) values ('the list of mt and mtn examples was read', coalesce(jsonb_array_length(nullif(:'mount_words', '')::jsonb), 0) > 30);
insert into results (step, ok) select 'mt and mtn: "' || (e ->> 0) || '"', apex_private.spell_mount(e ->> 0) is not distinct from e ->> 1 from jsonb_array_elements(:'mount_words'::jsonb) e;

-- An area with no score yet can't say it has no waterfalls or no easy trails.
create function pg_temp.trouble(stmt text) returns text language plpgsql as $$
begin
  execute stmt;
  return null;
exception when others then
  return sqlerrm;
end $$;
select pg_temp.trail(280, 'Unscored Trail', -65, 5, 10, 'PP') \g /dev/null
insert into results (step, ok) select 'not scored yet: ' || stmt, pg_temp.trouble(stmt) is not distinct from want from (values
  ('select * from public.trails_by_place(-30, -65, 1000, feature => ''waterfall'')', 'trails here are not scored yet'),
  ('select * from public.trails_by_place(-30, -65, 1000, effort => ''easier'')', 'trails here are not scored yet'),
  ('select * from public.trails_by_place(st => ''PP'', feature => ''lake'', known => true)', 'trails here are not scored yet'),
  ('select * from public.trails_by_place(-30, -65, 1000)', null), ('select * from public.trails_by_place(-30, -65, 1000, known => true)', null),
  ('select * from public.trails_by_place(-30, -65, 1000, shape => ''loop'')', null),
  ('select * from public.trails_by_place(-30, -70, 1000, feature => ''waterfall'')', null)) v(stmt, want);
insert into results (step, ok) values ('not scored yet: still listed nearby', (select count(*) = 1 from public.trails_by_place(-30, -65, 1000)));
select apex_private.rebuild_trail_search('PP') \g /dev/null
insert into results (step, ok) values ('scored: no waterfalls is an answer', pg_temp.trouble('select * from public.trails_by_place(-30, -65, 1000, feature => ''waterfall'')') is null);

-- Compiling a plan costs more than any of these calls, so it is off for them.
insert into results (step, ok) select 'no jit: ' || p.proname, 'jit=off' = any (p.proconfig) from pg_proc p
  where p.oid in ('public.find_places'::regproc, 'public.search_trails'::regproc, 'public.trails_by_place'::regproc, 'apex_private.trails_around'::regproc);

-- The radius stops at 60 miles, whatever is asked for. A lonely spot, with one
-- trail 11 km away and one about 100 m past the limit.
select pg_temp.trail(16, 'Lonely Near', -20.1, 2, 0, 'WW') \g /dev/null
select pg_temp.trail(17, 'Lonely Far', -20.8731, 2, 0, 'WW') \g /dev/null
insert into results (step, ok) values
  ('the far trail is just past 60 miles', (select st_distance(trailhead, st_point(-30, -20, 4326)::geography) between 96562 and 96800 from public.trails where name = 'Lonely Far')),
  ('a huge radius stops at 60 miles', (select array_agg(name) = '{Lonely Near}' from public.trails_by_place(-30, -20, 9999999, lim => 50)));

-- 2. Rescoring: the same twice, drops what no longer qualifies, edits no trail.
create temp table once as select * from apex_private.trail_search;
select apex_private.rebuild_trail_search('ZZ') \g /dev/null
insert into results (step, ok) values ('rebuild of one state twice gives the same',
  not exists (select * from once except select * from apex_private.trail_search) and (select count(*) from once) = (select count(*) from apex_private.trail_search));
update public.trails set source = 'user', owner_id = '00000000-0000-4000-8000-0000000000aa' where id = '00000000-0000-4000-8000-000000000002';
update public.trails set state = 'YY' where id = '00000000-0000-4000-8000-000000000003';
select apex_private.rebuild_trail_search('ZZ') \g /dev/null
insert into results (step, ok) values ('rebuild drops trails that left', not exists (select 1 from s where n in (2, 3)) and (select count(*) = 11 from s));
select apex_private.rebuild_trail_search('YY') \g /dev/null
insert into results (step, ok) values ('a moved trail scores in its new state', exists (select 1 from apex_private.trail_search where state = 'YY'));
-- A curated trail with no town and no trailhead takes its state from its line;
-- with neither there is nothing to go by.
insert into public.trails (id, name, region, path) values ('00000000-0000-4000-8000-000000000014', 'Curated Line', 'Seaville',
  st_setsrid(st_makeline(st_point(-30, 0.002), st_point(-30.001, 0.002)), 4326)::geography);
insert into public.trails (id, name, region) values ('00000000-0000-4000-8000-000000000015', 'Curated Nowhere', 'Seaville');
insert into results (step, ok) values
  ('no trailhead: found in the state of its line', exists (select 1 from public.trails_by_place(st => 'ZZ', lim => 50) where name = 'Curated Line')),
  ('no point at all: no state', apex_private.state_from_region('Seaville', null) is null);
create temp table all_rows as select apex_private.rebuild_trail_search() as n;
insert into results (step, ok) values ('rebuild: state from the line, or none',
  (select state = 'ZZ' from apex_private.trail_search where trail_id = '00000000-0000-4000-8000-000000000014')
  and (select state is null from apex_private.trail_search where trail_id = '00000000-0000-4000-8000-000000000015'));
insert into results (step, ok) values ('rebuild of everything covers every catalog trail',
  (select n from all_rows) = (select count(*) from public.trails where source = 'catalog') and (select n from all_rows) = (select count(*) from apex_private.trail_search));
delete from public.trails where id::text like '00000000-0000-4000-8000-%';
insert into results (step, ok) values ('deleting a trail deletes its score', not exists (select 1 from apex_private.trail_search where state = 'ZZ'));
insert into results (step, ok) select 'rebuild never edits trails', h = (select md5(string_agg(t::text, '' order by id)) from public.trails t) from before_rebuild;

-- 3. As the app's signed-out role.
set local role anon;
insert into results (step, ok) values
  ('anon runs all three', (select count(*) >= 1 from public.find_places('mount')) and (select count(*) >= 1 from public.trails_by_place(-104.99, 39.74)) and (select count(*) >= 1 from public.search_trails('stone mountain')));
do $$
declare
  stmt text;
begin
  foreach stmt in array array[
    'select 1 from apex_private.notable_places', 'select 1 from apex_private.feature_points',
    'select 1 from apex_private.trail_search', 'select 1 from apex_private.graded_lines', 'select 1 from apex_private.not_well_known', 'select apex_private.rebuild_trail_search(''GA'')',
    'select apex_private.looks_like_climb(null, null, null, null, null)', 'select apex_private.state_from_region(null, null)', 'select apex_private.not_open(null)', 'select apex_private.spell_mount(null)', 'select apex_private.spellings(null)',
    'select apex_private.trails_around(null, null, null, null, null, null, null, null)'
  ] loop
    begin
      execute stmt;
      insert into results (step, ok) values ('anon is refused: ' || stmt, false);
    exception when insufficient_privilege then
      insert into results (step, ok) values ('anon is refused: ' || stmt, true);
    end;
  end loop;
end $$;
reset role;
insert into results (step, ok) values ('row security is on; no rights on tables or private functions',
  (select bool_and(relrowsecurity) and count(*) = 5 from pg_class where oid in ('apex_private.not_well_known'::regclass, 'apex_private.graded_lines'::regclass, 'apex_private.notable_places'::regclass, 'apex_private.feature_points'::regclass, 'apex_private.trail_search'::regclass))
  and (select not bool_or(has_function_privilege(r, f.oid, 'execute')) and count(distinct f.proname) = 7
    from pg_proc f, unnest(array['anon', 'authenticated']) r where f.pronamespace = 'apex_private'::regnamespace
      and f.proname in ('rebuild_trail_search', 'looks_like_climb', 'state_from_region', 'trails_around', 'not_open', 'spell_mount', 'spellings'))
  and not exists (select 1 from unnest(array['anon', 'authenticated']) r, unnest(array['notable_places', 'feature_points', 'graded_lines', 'not_well_known', 'trail_search']) t
    where has_table_privilege(r, 'apex_private.' || t, 'select, insert, update, delete')));

select step, ok from results order by n;
rollback;
