-- Every trail's numbers as a whole hike, and ranked lists by difficulty.
\o /dev/null
select t.person(n, 'hiker' || n) from generate_series(1, 12) n;
create function t.id(n integer) returns uuid language sql immutable as $$ select ('00000000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid $$;
create function t.me(n integer) returns void language sql as $$ select t.as_user(t.id(n)) $$;

-- ---------------- the same answers as the app -------------------------------
\set cases `cat ../../lib/fixtures/whole-hikes.json`
create temp table cases as select n, c from jsonb_array_elements(:'cases'::jsonb -> 'trails') with ordinality x(c, n);
insert into public.trails (id, name, region, source, osm_ref, shape, distance_km, elevation_gain_m, elevation_profile, path, trailhead, owner_id)
select ('cccccccc-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid, c ->> 'name', '', (c ->> 'source'), c ->> 'osm_ref', c ->> 'shape', (c ->> 'km')::numeric, (c ->> 'gain')::numeric,
  case when jsonb_typeof(c -> 'ends') = 'array' then jsonb_build_array(jsonb_build_object('distance_m', 0, 'elevation_m', c #> '{ends,0}'), jsonb_build_object('distance_m', coalesce((c ->> 'km')::numeric, 0) * 1000, 'elevation_m', c #> '{ends,1}')) else '[]' end,
  format('SRID=4326;LINESTRING(-83.9 34.7, -83.9 %s)', 34.7 + (c ->> 'gap')::numeric)::geography, 'SRID=4326;POINT(-83.9 34.7)', case when c ->> 'source' = 'user' then t.id(1) end from cases;
-- The catalog keeps two decimals of a kilometre, so lengths agree to a few metres.
do $$ declare r record; w record; begin
  for r in select c, ('cccccccc-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid as id from cases loop
    w := null;
    select * into w from apex_private.whole_hike(r.id);
    if jsonb_typeof(r.c -> 'want') = 'null' then perform t.ok(w.distance_m is null, r.c ->> 'case'); continue; end if;
    perform t.ok(abs(w.distance_m - (r.c #>> '{want,0}')::float8 * 1000) < 6, (r.c ->> 'case') || ': distance ' || w.distance_m);
    perform t.ok((w.gain_m is null and r.c #>> '{want,1}' is null) or abs(w.gain_m - (r.c #>> '{want,1}')::float8) < 1, (r.c ->> 'case') || ': climb ' || coalesce(w.gain_m::text, 'none'));
    perform t.eq(w.shape, r.c #>> '{want,3}', (r.c ->> 'case') || ': shape');
    perform t.eq(apex_private.effort_level((r.c #>> '{want,0}')::float8 * 1000, (r.c #>> '{want,1}')::float8), (r.c #>> '{want,2}')::integer, (r.c ->> 'case') || ': level');
  end loop; end $$;
select t.ok(apex_private.effort_level(null, 5) is null and apex_private.effort_level(0, 5) is null and apex_private.effort_level(5000, -1) is null, 'nothing made up');
\set cuts `cat ../../lib/fixtures/effort-cuts.json`
select t.eq(apex_private.effort_level((c ->> 'm')::float8, (c ->> 'gain_m')::float8), (c ->> 'level')::integer, (c ->> 'miles') || ' miles and ' || (c ->> 'feet') || ' feet') from jsonb_array_elements(:'cuts'::jsonb -> 'cuts') c;

-- ---------------- 24 trails: 20 easy, then four moderate -----------------------
insert into public.trails (id, name, region, source, shape, distance_km, elevation_gain_m, path, trailhead)
select ('dddddddd-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid, 'Trail ' || lpad(n::text, 2, '0'), 'GA', 'catalog', 'loop', case when n <= 20 then 2 else 7.242 end, case when n <= 20 then 10 else 152.4 end,
  'SRID=4326;LINESTRING(-83.9 34.7, -83.9 34.71)', 'SRID=4326;POINT(-83.9 34.7)' from generate_series(1, 24) n;
insert into public.trail_rankings (user_id, trail_id, hike_type, bucket, score, position)
select t.id(u), ('dddddddd-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid, 'hike', 'loved', 10 - n * 0.1, 'a' || lpad(n::text, 4, '0') from generate_series(1, 24) n, generate_series(1, 5) u;
-- Ranked by two only, and one nobody may open.
insert into public.trails (id, name, region, source, shape, distance_km, elevation_gain_m, owner_id, path, trailhead) values
  ('dddddddd-0000-4000-8000-000000000031', 'Two Say So', 'GA', 'catalog', 'loop', 7, 150, null, 'SRID=4326;LINESTRING(-83.9 34.7, -83.9 34.71)', 'SRID=4326;POINT(-83.9 34.7)'),
  ('dddddddd-0000-4000-8000-000000000032', 'Private', 'GA', 'user', 'loop', 7, 150, t.id(12), 'SRID=4326;LINESTRING(-83.9 34.7, -83.9 34.71)', 'SRID=4326;POINT(-83.9 34.7)');
insert into public.trail_rankings (user_id, trail_id, hike_type, bucket, score, position)
select t.id(u), 'dddddddd-0000-4000-8000-000000000031'::uuid, 'hike', 'loved', 10, 'zz' from generate_series(2, 3) u union all
select t.id(u), 'dddddddd-0000-4000-8000-000000000032'::uuid, 'hike', 'loved', 10, 'zy' from generate_series(2, 5) u;
insert into public.groups (id, name, owner_id, code, time_zone) values ('eeeeeeee-0000-4000-8000-000000000001', 'Casual', t.id(1), 'CASUAL', 'UTC');
insert into public.group_members (group_id, user_id) select 'eeeeeeee-0000-4000-8000-000000000001', t.id(u) from generate_series(1, 5) u on conflict do nothing;
insert into public.follows (follower_id, followee_id) select t.id(1), t.id(u) from generate_series(2, 5) u;
\set g '''eeeeeeee-0000-4000-8000-000000000001'''
select t.me(1);
select t.eq((select count(*)::int from public.group_trail_board(:g)), 20, 'the old board stops at 20');
select t.eq((select count(*)::int from public.group_trail_board(:g) where trail_name = 'Trail 21'), 0, 'so the best moderate one isn''t on it');
select t.eq((select trail_name || ' ' || place || '/' || total from public.group_trail_board_by(:g, '{"levels": ["1"]}') limit 1), 'Trail 21 1/4', 'filtered: 21st of all is 1st of 4 moderate');
select t.ok((select bool_and(level = 1) from public.friends_trail_board_by('{"levels": ["1"]}')), 'only moderate');
select t.eq((select string_agg(trail_name, ',' order by place) from public.group_trail_board_by(:g, '{"limit": 2, "offset": 20}')), 'Trail 21,Trail 22', 'pages run on past 20');
select t.eq((select min(place) || '-' || max(place) from public.group_trail_board_by(:g, '{"limit": 50}')), '1-24', 'places run on');
select t.eq((select count(*)::int from public.group_trail_board_by(:g, '{"limit": 5000}')), 24, 'and a page has a limit');
select t.eq((select count(*)::int from public.group_trail_board_by(:g, '{"levels": ["none"]}')), 0, 'none unrated here');
select t.eq((select count(*)::int from public.group_trail_board_by(:g, '{"min_m": 7000, "max_m": 8000}')), 4, 'by length');
select t.eq((select count(*)::int from public.group_trail_board_by(:g, '{"levels": ["4"]}')), 0, 'an empty answer is empty');
select t.ok(not exists (select 1 from public.group_trail_board_by(:g, '{"limit": 50}') where trail_name in ('Two Say So', 'Private')), 'too few people, or not yours to open: left out');
select t.eq((select string_agg(trail_id::text, ',' order by place) from public.group_trail_board(:g)), (select string_agg(trail_id::text, ',' order by place) from public.group_trail_board_by(:g, '{}')), 'unfiltered, the same as the old board');
select t.eq((select favorite_trail_name || favorite_rankers from public.group_summary(:g)), 'Trail 015', 'the favorite is the board''s first');
select t.eq((select string_agg(trail_name || ' ' || place || ' of ' || total || ', ' || overall || ' overall', '; ' order by place) from public.my_trail_board_by('{"levels": ["1"], "limit": 2}')), 'Trail 21 1 of 4, 21 overall; Trail 22 2 of 4, 22 overall', 'my own, placed among the moderate ones');
-- The phone filters its own list itself: lib/boardFilter.test.ts runs these same cases.
\set filters `cat ../../lib/fixtures/board-filters.json`
select t.eq(coalesce((select jsonb_build_array(b.trail_name, b.place, b.total, b.overall) from public.my_trail_board_by(c -> 'args') b order by b.place limit 1), 'null'), c -> 'first', 'filter ' || (c ->> 'wants')) from jsonb_array_elements(:'filters'::jsonb -> 'cases') c;
-- A park has no numbers of its own, so my hike there stands in.
reset role;
insert into public.trail_rankings (user_id, trail_id, hike_type, bucket, score, position) values (t.id(1), 'cccccccc-0000-4000-8000-000000000010', 'hike', 'disliked', 1, 'zzz');
select t.me(1);
select t.ok((select level is null and distance_m is null from public.my_trail_board_by('{"levels": ["none"]}')), 'not hiked with numbers: not rated');
reset role;
insert into public.hike_logs (user_id, trail_id, duration_seconds, distance_km, elevation_gain_m, created_at) values (t.id(1), 'cccccccc-0000-4000-8000-000000000010', 100, 20, 900, now() - interval '9 days'), (t.id(1), 'cccccccc-0000-4000-8000-000000000010', 100, 7, 150, now() - interval '1 day');
select t.me(1);
select t.eq((select own::text || level || ' ' || place || '/' || total from public.my_trail_board_by('{"levels": ["1"]}') where trail_name = 'Kettle State Park'), 'true1 5/5', 'my latest hike there decides');
select t.ok((public.trail_as_hike('dddddddd-0000-4000-8000-000000000021') ->> 'level') = '1' and public.trail_as_hike('dddddddd-0000-4000-8000-000000000032') is null, 'a catalog trail, never someone''s own');
select t.me(6);
select t.eq((select count(*)::int from public.group_trail_board_by(:g, '{}')), 0, 'not in the group: nothing');
select t.as_user(null);
select t.refused($$select * from public.friends_trail_board_by('{}')$$, 'permission denied');
-- Three besides you: a block drops someone, so trails fall off.
reset role;
insert into public.blocks (blocker_id, blocked_id) values (t.id(4), t.id(1)), (t.id(1), t.id(5));
select t.me(1);
select t.eq((select count(*)::int from public.group_trail_board_by(:g, '{"limit": 50}')), 0, 'two besides you isn''t enough');
select t.ok((select favorite_trail_name is null from public.group_summary(:g)), 'nor for a favorite');
reset role;
delete from public.blocks;
delete from public.group_members where user_id = t.id(5);
select t.me(1);
select t.eq((select rankers from public.group_trail_board_by(:g, '{}') where place = 1), 4, 'you and three others is enough');
reset role;
delete from public.group_members where user_id = t.id(4);
select t.me(1);
select t.ok((select favorite_trail_name is null from public.group_summary(:g)), 'three in all is not');
