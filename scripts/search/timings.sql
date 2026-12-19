-- Read-only. How long the searches that cost most take on the live server, as the
-- signed-out role. Run it twice, with the owner's connection:
--   psql "$APEX_DB_URL" -q -f scripts/search/timings.sql
-- The first run, after a quiet spell, is the cold one; the second is warm. Each
-- search prints its name, how many rows it found and its time. Stop the release
-- if any time is above 500 ms, in either run. 3 seconds is the limit for
-- signed-out hikers, so a search that passes it fails here too.
\set ON_ERROR_STOP 1
\pset pager off
\pset tuples_only on
\pset format unaligned
begin read only;
set local role anon;
set local statement_timeout = '3s';
-- A new connection loads PostGIS and the functions. The app's are already open.
select count(*) from public.find_places('zzz') \g /dev/null
select count(*) from public.search_trails('zzz') \g /dev/null
select count(*) from public.trails_by_place(0, 0, 1) \g /dev/null
\timing on

\echo
\echo 'Denver, well known'
select count(*) from public.trails_by_place(-104.9903, 39.7392, 96561, known => true, lim => 50);
\echo
\echo 'Denver, all'
select count(*) from public.trails_by_place(-104.9903, 39.7392, 96561, lim => 50);
\echo
\echo 'New York, well known'
select count(*) from public.trails_by_place(-74.0060, 40.7128, 96561, known => true, lim => 50);
\echo
\echo 'New York, all'
select count(*) from public.trails_by_place(-74.0060, 40.7128, 96561, lim => 50);
\echo
\echo 'Denver, waterfall, well known'
select count(*) from public.trails_by_place(-104.9903, 39.7392, 96561, feature => 'waterfall', known => true, lim => 50);
\echo
\echo 'Denver, waterfall, all'
select count(*) from public.trails_by_place(-104.9903, 39.7392, 96561, feature => 'waterfall', lim => 50);
\echo
\echo 'Denver, easier, well known'
select count(*) from public.trails_by_place(-104.9903, 39.7392, 96561, effort => 'easier', known => true, lim => 50);
\echo
\echo 'Denver, easier, all'
select count(*) from public.trails_by_place(-104.9903, 39.7392, 96561, effort => 'easier', lim => 50);
\echo
\echo 'Los Angeles, waterfall, well known'
select count(*) from public.trails_by_place(-118.2437, 34.0522, 96561, feature => 'waterfall', known => true, lim => 50);
\echo
\echo 'Los Angeles, waterfall, all'
select count(*) from public.trails_by_place(-118.2437, 34.0522, 96561, feature => 'waterfall', lim => 50);
\echo
\echo 'Los Angeles, easier, well known'
select count(*) from public.trails_by_place(-118.2437, 34.0522, 96561, effort => 'easier', known => true, lim => 50);
\echo
\echo 'Los Angeles, easier, all'
select count(*) from public.trails_by_place(-118.2437, 34.0522, 96561, effort => 'easier', lim => 50);
\echo
\echo 'California, well known'
select count(*) from public.trails_by_place(st => 'CA', known => true, lim => 50);
\echo
\echo 'California, all'
select count(*) from public.trails_by_place(st => 'CA', lim => 50);
\echo
\echo 'California, waterfall, well known'
select count(*) from public.trails_by_place(st => 'CA', feature => 'waterfall', known => true, lim => 50);
\echo
\echo 'California, waterfall, all'
select count(*) from public.trails_by_place(st => 'CA', feature => 'waterfall', lim => 50);
\echo
\echo 'Kansas, waterfall, well known (finds little or nothing, so it reads the state twice)'
select count(*) from public.trails_by_place(st => 'KS', feature => 'waterfall', known => true, lim => 50);
\echo
\echo '"lake trail", trails'
select count(*) from public.search_trails('lake trail', lim => 30);
\echo
\echo '"lake trail", places'
select count(*) from public.find_places('lake trail', lim => 10);
\echo
\echo '"creek trail", trails'
select count(*) from public.search_trails('creek trail', lim => 30);
\echo
\echo '"creek trail", places'
select count(*) from public.find_places('creek trail', lim => 10);
\echo
\echo '"mountain trail", trails'
select count(*) from public.search_trails('mountain trail', lim => 30);
\echo
\echo '"mountain trail", places'
select count(*) from public.find_places('mountain trail', lim => 10);
\echo
\echo '"mount", trails'
select count(*) from public.search_trails('mount', lim => 30);
\echo
\echo '"mount", places'
select count(*) from public.find_places('mount', lim => 10);

\timing off
rollback;
