-- Finding a hike, shortlists, and the front page, at the size of a big club.
\i club_kit.sql
select t.person(n, 'walker' || n) from generate_series(31, 280) n;
select t.join(t.club(), 2, 'admin'), t.join(t.club(), 3, 'leader');
select t.join(t.club(), n) from generate_series(31, 278) n;
insert into public.trails (id, name, region, distance_km, elevation_gain_m, source, path, trailhead) values
  ('aaaaaaaa-0000-4000-8000-000000000001', 'Kettle Park Trail', 'Somewhere, GA', 5, 300, 'catalog', 'SRID=4326;LINESTRING(-83.9 34.7, -83.9 34.745)', 'SRID=4326;POINT(-83.9 34.7)');
insert into public.club_routes (club_id, status, name, area, shape, trail_id, distance_m, gain_m, pace, terrain, made_from)
select t.club(), 'shared', x.name, x.area, 'loop', x.trail::uuid, round(x.miles * 1609.344, 2), round(x.feet * 0.3048, 2), x.pace, x.terrain, 'typed' from (values
  ('Kettle Short Loop', 'Kettle Park', 'aaaaaaaa-0000-4000-8000-000000000001', 4.5, 500, 'social', '{smooth}'::text[]),
  ('Kettle Long Loop', 'Kettle Park', 'aaaaaaaa-0000-4000-8000-000000000001', 4.9, 1900, 'vigorous', '{steep}'),
  ('Pond Path', 'Old Mill', null, 4.2, 100, 'social', '{crossings}'),
  ('No Pace Given', 'Old Mill', null, 4.4, 300, null, '{}'),
  ('No Climb Given', 'Old Mill', null, 4.4, null, 'social', '{smooth}'),
  ('Just Too Long', 'Old Mill', null, 5.01, 300, 'social', '{smooth}')) x(name, area, trail, miles, feet, pace, terrain);
insert into public.club_routes (club_id, status, name, area, shape, distance_m, gain_m, pace, terrain, made_from)
select t.club(), 'shared', 'Far Ridge ' || n, 'Far Ridge', 'loop', 12000 + n * 100, 600, 'steady', '{rocky}', 'typed' from generate_series(1, 30) n;
insert into public.club_routes (club_id, status, name, area, shape, distance_m, gain_m, pace, terrain, made_from) values (t.club(), 'draft', 'Secret Draft', '', 'loop', 7000, 100, 'social', '{smooth}', 'typed');
create function t.r(x text) returns uuid language sql stable security definer as $$ select id from public.club_routes where name = x $$;
create function t.names(j jsonb) returns text language sql immutable as $$ select string_agg(x ->> 'name', ',' order by n) from jsonb_array_elements(j) with ordinality y(x, n) $$;
\set social '{"min_m": 6437.38, "max_m": 8046.72, "paces": ["social"]}'
grant usage on schema t to public;

select t.me(40);
-- "Wednesday social": four to five miles at a social pace.
select t.eq(t.names(public.find_club_routes(t.club(), :'social') -> 'routes'), 'Kettle Short Loop,No Climb Given,Pond Path', 'the short loop, never the long one in the same park');
select t.eq(t.names(public.find_club_routes(t.club(), :'social') -> 'unsure'), 'No Pace Given', 'the one with no pace is set apart');
select t.eq(public.find_club_routes(t.club(), :'social') #> '{unsure,0,missing}', '["pace"]', 'and says why');
select t.eq(t.names(public.find_club_routes(t.club(), :'social'::jsonb || '{"levels": [1]}') -> 'routes'), 'Kettle Short Loop', 'and moderate') ;
select t.ok((public.find_club_routes(t.club(), :'social'::jsonb || '{"levels": [1]}') -> 'unsure')::text like '%No Climb Given%', 'no climb, no difficulty: to be confirmed');
select t.ok(public.find_club_routes(t.club(), '{"avoid": ["crossings"]}')::text !~ 'Pond Path', 'crossings avoided');
select t.ok((public.find_club_routes(t.club(), '{"avoid": ["crossings"]}') -> 'unsure')::text ~ 'No Pace Given', 'unknown footing isn''t promised');
select t.ok(public.find_club_routes(t.club(), '{"max_gain_m": 100}') ->> 'total' = '3', 'climb');
select t.eq(t.names(public.find_club_routes(t.club(), '{"near": {"lon": -83.9, "lat": 34.71, "km": 10}}') -> 'routes'), 'Kettle Long Loop,Kettle Short Loop', 'near somewhere');
select t.ok(public.find_club_routes(t.club(), '{}')::text !~ 'Secret Draft', 'never a draft');
select t.eq(public.find_club_routes(t.club(), '{"min_m": 90000}'), '{"routes": [], "total": 0, "unsure": [], "unsure_total": 0}', 'nothing fits: nothing invented');
select t.refused($$select public.find_club_routes(t.club(), '{"levels": ["9"]}')$$, 'check the search');
select t.refused($$select public.find_club_routes(t.club(), '{"min_m": 9000, "max_m": 10}')$$, 'check the distance');
select t.refused($$select public.find_club_routes(t.club(), '{}', 'magic')$$, 'no such order');
-- Pages don't overlap or skip.
select t.eq((select count(distinct x ->> 'id')::int from generate_series(0, 40, 20) o, jsonb_array_elements(public.find_club_routes(t.club(), '{}', 'best', '', o) -> 'routes') x), 36, 'every route once across pages');
select t.eq(t.names(public.find_club_routes(t.club(), '{}', 'name', 'kettle') -> 'routes'), 'Kettle Long Loop,Kettle Short Loop', 'by word, in order');
-- Saving one puts it first, and says why.
select public.save_route_for_me(t.r('Pond Path'), true);
select t.eq(public.my_saved_routes() #>> '{0,name}', 'Pond Path', 'saved routes');
select t.eq(public.my_saved_routes() #>> '{0,club,id}', t.club()::text, 'and whose they are');
select t.me(280);
select t.eq(public.my_saved_routes(), '[]', 'nobody else''s, and nothing for a stranger');
select t.me(40);
select t.eq(public.find_club_routes(t.club(), :'social') #>> '{routes,0,name}', 'Pond Path', 'saved comes first');
select t.ok(public.find_club_routes(t.club(), :'social') #> '{routes,0,why}' @> '["saved", "distance", "pace", "new"]', 'for reasons you can check');

-- ---------------- already been, worth repeating, longest since ------------------
reset role;
insert into public.club_hikes (id, club_id, status, title, hike_on, route_id, route_revision, route_name, area, shape, distance_m, gain_m, terrain, warnings, done_distance_m, done_route_id, closed_at, led_by)
select gen_random_uuid(), t.club(), 'closed', 'Past ' || r.name, current_date - 40, r.id, 1, r.name, r.area, r.shape, r.distance_m, r.gain_m, r.terrain, '', r.distance_m, r.id, now() - interval '40 days', t.id(3) from public.club_routes r where r.name in ('Kettle Short Loop', 'Kettle Long Loop');
insert into public.club_answers (hike_id, club_id, user_id, attended, again, felt, answered_at)
select h.id, h.club_id, t.id(n), 'full', case when h.title = 'Past Kettle Long Loop' and n > 45 then 'no' else 'yes' end, 'right', now() - interval '30 days' from public.club_hikes h, generate_series(41, 60) n;
select t.me(41);
select t.eq(t.names(public.find_club_routes(t.club(), '{"max_m": 8046.72}', 'new') -> 'routes'), 'No Climb Given,No Pace Given,Pond Path', 'not in my log leaves out what they did');
select t.ok(t.names(public.find_club_routes(t.club(), '{}', 'again') -> 'routes') like 'Kettle Short Loop%', 'most would repeat it');
select t.me(50);
select t.eq(t.names(public.find_club_routes(t.club(), '{}', 'again') -> 'routes'), 'Kettle Short Loop', 'and not one most wouldn''t');
select t.eq(right(t.names(public.find_club_routes(t.club(), '{"max_m": 8046.72}', 'rested') -> 'routes'), 34), 'Kettle Long Loop,Kettle Short Loop', 'led most recently comes last');

-- ---------------- searches, preferences, shortlists ------------------------------
select public.save_hike_preferences('{"levels": ["1"], "near": {"lon": -83.9, "lat": 34.7, "km": 10}}');
select t.eq(public.my_hike_setup(t.club()) -> 'wants', '{"levels": ["1"]}', 'where someone is never gets saved');
select public.save_hike_search('After work', :'social');
select t.refused($$select public.save_hike_search('Club one', '{}', t.club())$$, 'leaders can');
select t.me(3);
select public.save_hike_search('Wednesday social', :'social', t.club());
select t.eq(public.my_hike_setup(t.club()) #>> '{mine}', '[]', 'nobody sees another''s searches');
select set_config('t.list', public.save_shortlist(t.club(), 'For next week', 'Which one?', array[t.r('Pond Path'), t.r('Kettle Short Loop'), t.r('Pond Path')], false)::text, false);
select t.refused($$select public.save_shortlist(t.club(), 'Draft in it', '', array[t.r('Secret Draft')], true)$$, 'from the club');
select t.refused($$select public.save_shortlist(t.club(), 'Empty', '', '{}', true)$$, 'one to five');
select t.me(50);
select t.eq(public.my_hike_setup(t.club()) #>> '{club,0,name}', 'Wednesday social', 'the club''s preset is there for everyone');
select t.ok(public.club_shortlist(current_setting('t.list')::uuid) is null, 'not shared yet');
select t.refused($$select public.delete_hike_search((public.my_hike_setup(t.club()) #>> '{club,0,id}')::uuid)$$, 'leaders can');
select t.me(3);
select public.save_shortlist(t.club(), 'For next week', 'Which one?', array[t.r('Pond Path'), t.r('Kettle Short Loop')], true, current_setting('t.list')::uuid);
select t.me(50);
select t.eq(t.names(public.club_shortlist(current_setting('t.list')::uuid) -> 'routes'), 'Pond Path,Kettle Short Loop', 'shared, in the leader''s order');
select t.me(22);
select t.ok(public.club_shortlist(current_setting('t.list')::uuid) is null, 'a link opens nothing outside the club');
select t.ok(public.club_home(current_setting('t.slug')) is null and public.my_hike_setup(t.club()) ->> 'club' = '[]', 'nor anything else');
select t.refused($$select public.find_club_routes(t.club())$$, 'nothing here');
select t.refused($$select public.delete_shortlist(current_setting('t.list')::uuid)$$, 'nothing here');

-- ---------------- 250 people -------------------------------------------------------
select t.me(1);
select t.eq((public.club_people_list(t.club()) ->> 'total')::int, 251, 'everyone');
select t.eq(jsonb_array_length(public.club_people_list(t.club()) -> 'people'), 50, 'fifty at a time');
select t.eq((select count(distinct x ->> 'user_id')::int from generate_series(0, 250, 50) o, jsonb_array_elements(public.club_people_list(t.club(), 'approved', '', o) -> 'people') x), 251, 'each once across pages');
select t.eq((public.club_people_list(t.club(), 'approved', 'walker27') ->> 'total')::int, 9, 'found by name');
