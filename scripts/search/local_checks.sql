-- LOCAL DATABASE ONLY (scripts/search/local_db.sql). The trail search checks
-- that have to write: made-up trails and places in the sea off Africa (state
-- 'ZZ'), removed scores, the anon role, rescoring. Everything is rolled back.
-- Every row should be true. The read-only list is supabase/checks/search_checklist.sql.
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
    st_setsrid(st_makeline(st_point(-30, lat), st_point(-30.001, lat)), 4326)::geography,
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
select pg_temp.trail(6, 'Eee Path', 0.5, 2, 900) \g /dev/null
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
  ('place order: exact, prefix, then languages', (select array_agg(id) = '{z5,z6,z7,z8,z9}' from public.find_places('zzyzx', lim => 50))),
  ('place away_m', (select away_m between 110000 and 111000 from public.find_places('zzyzx', -30, -0.1, 1))),
  ('place wildcards are plain text', (select array_agg(id) = '{z9}' from public.find_places('0% zzyzx_odd\')) and not exists (select 1 from public.find_places('%%%')) and not exists (select 1 from public.find_places('zzyzx%'))),
  ('bad points give nothing', not exists (select 1 from public.trails_by_place('NaN', 'NaN')) and not exists (select 1 from public.trails_by_place(200, 95)) and not exists (select 1 from public.trails_by_place()) and not exists (select 1 from public.trails_by_place(-30, null)) and not exists (select 1 from public.trails_by_place('Infinity', 0))),
  ('search ignores a bad point', (select away_m is null from public.search_trails('testy peak trail', near_lon => 'NaN', near_lat => 0) limit 1)),
  ('null and odd limits', (select count(*) = 1 from public.trails_by_place(st => 'ZZ', lim => -5)) and (select count(*) > 1 from public.trails_by_place(st => 'ZZ', lim => null)) and (select count(*) >= 1 from public.trails_by_place(-30, 0, null))),
  ('null and short text', not exists (select 1 from public.search_trails(null)) and not exists (select 1 from public.search_trails('ab')) and not exists (select 1 from public.find_places(null)) and not exists (select 1 from public.find_places(''))),
  ('search narrows by state', (select count(*) >= 1 and bool_and(region like '%ZZ' or region = 'Seaville') from public.search_trails('path', st => 'ZZ', lim => 50)));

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
    'select 1 from apex_private.trail_search', 'select apex_private.rebuild_trail_search(''GA'')'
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
insert into results (step, ok) values ('row security is on; no rights on tables or rebuild',
  (select bool_and(relrowsecurity) and count(*) = 3 from pg_class where oid in ('apex_private.notable_places'::regclass, 'apex_private.feature_points'::regclass, 'apex_private.trail_search'::regclass))
  and not has_function_privilege('anon', 'apex_private.rebuild_trail_search(text)', 'execute')
  and not has_function_privilege('authenticated', 'apex_private.rebuild_trail_search(text)', 'execute')
  and not has_table_privilege('anon', 'apex_private.trail_search', 'select')
  and not has_table_privilege('authenticated', 'apex_private.trail_search', 'select'));

select step, ok from results order by n;
rollback;
