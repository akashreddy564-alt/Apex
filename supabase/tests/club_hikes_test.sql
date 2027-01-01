-- Routes, club hikes, answers, and what members are told about each other.
\i club_kit.sql
select t.join(t.club(), 2, 'admin'), t.join(t.club(), 3, 'leader');
select t.join(t.club(), n) from generate_series(4, 16) n;
select t.join(t.other(), 22, 'leader');
insert into public.trails (id, name, region, distance_km, elevation_gain_m, source, path, trailhead, owner_id) values
  ('aaaaaaaa-0000-4000-8000-000000000001', 'Kettle Park Trail', 'Somewhere, GA', 5, 300, 'catalog', 'SRID=4326;LINESTRING(-83.9 34.7, -83.9 34.745)', 'SRID=4326;POINT(-83.9 34.7)', null),
  ('aaaaaaaa-0000-4000-8000-000000000002', 'Secret Spot', 'Somewhere, GA', 5, 300, 'user', 'SRID=4326;LINESTRING(-84.9 34.7, -84.9 34.745)', 'SRID=4326;POINT(-84.9 34.7)', t.id(3));
create temp table said (k text primary key, id uuid, v integer);
grant all on said to public;
create function t.route(name text, miles numeric, feet numeric, extra jsonb default '{}') returns uuid language sql as $$
  select public.save_club_route(t.club(), jsonb_build_object('name', name, 'area', 'Kettle Park', 'distance_m', round(miles * 1609.344, 2), 'gain_m', round(feet * 0.3048, 2), 'status', 'shared') || extra) $$;

-- ---------------- routes ------------------------------------------------
select t.me(3);
insert into said values ('short', t.route('Lower Loop', 4.5, 500, '{"pace": "social", "shape": "loop", "terrain": ["smooth"], "trail_id": "aaaaaaaa-0000-4000-8000-000000000001"}'));
insert into said values ('long', t.route('Lower Loop with the Ridge', 7.2, 1600, '{"pace": "vigorous", "shape": "loop", "terrain": ["steep", "rocky"], "trail_id": "aaaaaaaa-0000-4000-8000-000000000001"}'));
insert into said values ('draft', t.route('Not ready', 3, 200, '{"status": "draft"}'));
insert into said values ('private', t.route('By the spot', 3, 200, '{"trail_id": "aaaaaaaa-0000-4000-8000-000000000002"}'));
reset role;
create function t.k(x text) returns uuid language sql stable as $$ select id from said where k = x $$;
select t.me(3);
select t.me(4);
select t.eq(public.club_route(t.k('short')) ->> 'level', '1', '4.5 miles and 500 feet is Moderate');
select t.eq(public.club_route(t.k('short')) #>> '{trail,id}', public.club_route(t.k('long')) #>> '{trail,id}', 'two loops, one park');
select t.ok(t.k('short') <> t.k('long') and public.club_route(t.k('long')) ->> 'level' = '3', 'kept apart');
select t.ok(public.club_route(t.k('private')) ->> 'trail' is null, 'a personal trail is never attached');
select t.ok(public.club_route(t.k('draft')) is null, 'members don''t see drafts');
select t.ok(not public.club_route(t.k('short'))::text ~* 'hiker|created_by', 'nobody''s name is on a route');
select t.me(22);
select t.ok(public.club_route(t.k('short')) is null and public.club_routes_list(t.club()) is null, 'another club''s leader sees nothing');
select t.refused($$select public.save_club_route(t.other(), '{"name": "Stolen", "distance_m": 5000}', t.k('short'), 1)$$, 'nothing here');
select t.refused($$select public.add_route_note(t.k('short'), 'Was here', current_date)$$, 'nothing here');
select t.refused($$select public.save_route_for_me(t.k('short'), true)$$, 'nothing here');
select t.refused($$select public.save_shortlist(t.other(), 'Mixed', '', array[t.k('short')], true)$$, 'from the club');
select t.refused($$select public.save_club_hike(t.other(), jsonb_build_object('route_id', t.k('short'), 'hike_on', current_date))$$, 'pick a route');
select t.me(3);
select t.refused($$select public.save_club_route(t.club(), '{"name": "Cliff", "distance_m": 1000, "gain_m": 900}')$$, 'check the climb');
select t.refused($$select public.save_club_route(t.club(), '{"name": "x", "distance_m": 1000}')$$, 'a name');
select t.refused($$select public.save_club_route(t.club(), '{"name": "Nowhere", "distance_m": "NaN"}')$$, '');
select t.refused($$select public.save_club_route(t.club(), '{"name": "Terrain", "distance_m": 5000, "terrain": ["lava"]}')$$, 'terrain');
select public.add_route_note(t.k('short'), E'Tree down\nnear the bridge', current_date);
select t.refused($$select public.add_route_note(t.k('short'), 'Soon', current_date + 5)$$, 'the day you saw it');
select t.me(4);
select t.eq(public.club_route(t.k('short')) #>> '{notes,0,body}', E'Tree down\nnear the bridge', 'a dated note');
select public.save_route_for_me(t.k('short'), true);
select t.eq((public.club_route(t.k('short')) ->> 'saved')::boolean, true, 'saved for me');

-- ---------------- a plan, its versions and a link ------------------------
select t.me(3);
insert into said select 'hike', (x ->> 'id')::uuid, (x ->> 'version')::int from public.save_club_hike(t.club(), jsonb_build_object('route_id', t.k('short'), 'hike_on', current_date - 1, 'title', 'Wednesday social', 'signup_url', 'HTTPS://Walkers.Example/signup?x=1', 'note', 'Bring water')) x;
select t.eq(public.club_hike(t.k('hike')) ->> 'signup_url', 'https://walkers.example/signup?x=1', 'a real link');
do $$ declare bad text; begin
  foreach bad in array array['http://walkers.example', 'javascript:alert(1)', 'https://walkers.example:8443/x', 'https://user@walkers.example', 'https://localhost/x', 'https://walkers.example/"><script>', '//walkers.example', 'https://walkers.example@evil.example', E'https://walkers.example/\nx'] loop
    perform t.refused(format('select public.save_club_hike(t.club(), jsonb_build_object(%L, t.k(%L), %L, current_date, %L, %L))', 'route_id', 'short', 'hike_on', 'signup_url', bad), 'signup link');
  end loop; end $$;
select t.me(4);
select t.ok(public.club_hike(t.k('hike')) is null, 'members don''t see a draft');
select t.refused($$select public.publish_club_hike(t.k('hike'), 1)$$, 'leaders can');
select t.refused($$select public.close_club_hike(t.k('hike'), 1, '{"as_planned": true}')$$, 'leaders can');
select t.me(22);
select t.refused($$select public.publish_club_hike(t.k('hike'), 1)$$, 'nothing here');
select t.me(3);
select t.eq(public.publish_club_hike(t.k('hike'), 1), 2, 'published');
select t.refused($$select public.publish_club_hike(t.k('hike'), 1)$$, 'changed since');
select t.refused($$select public.save_club_hike(t.club(), jsonb_build_object('route_id', t.k('short'), 'hike_on', current_date), t.k('hike'), 1)$$, 'changed since');
-- Changing the route later leaves the hike as it was.
select public.save_club_route(t.club(), jsonb_build_object('name', 'Lower Loop', 'area', 'Kettle Park', 'distance_m', 7242.05, 'gain_m', 160, 'status', 'shared', 'pace', 'social', 'terrain', '["smooth"]'::jsonb, 'trail_id', 'aaaaaaaa-0000-4000-8000-000000000001'), t.k('short'), 1);
select t.refused($$select public.save_club_route(t.club(), '{"name": "Lower Loop", "distance_m": 9000}', t.k('short'), 1)$$, 'another leader changed this');
select t.eq((public.club_hike(t.k('hike')) ->> 'gain_m')::numeric, 152.4, 'the hike keeps its own numbers');
select t.me(4);
select t.refused($$select public.answer_club_hike(t.k('hike'), null, '{"attended": "full"}')$$, 'once the leader has closed');

-- ---------------- 62 participant-miles -----------------------------------
select t.me(3);
select t.refused($$select public.close_club_hike(t.k('hike'), 2, '{"distance_m": 5}')$$, 'check the distance');
select t.eq(public.close_club_hike(t.k('hike'), 2, jsonb_build_object('distance_m', round(5 * 1609.344, 2), 'gain_m', 160, 'route_id', t.k('short'))), 3, 'closed at five miles');
reset role;
create function t.say(who integer, h text, what jsonb, v integer default null) returns integer language plpgsql as $$
begin perform t.me(who); return public.answer_club_hike(t.k(h), v, what); end $$;
select t.say(n, 'hike', '{"attended": "full", "again": "yes", "felt": "right"}') from generate_series(4, 15) n;
select t.say(16, 'hike', jsonb_build_object('attended', 'partial', 'partial_m', round(2 * 1609.344, 2), 'felt', 'harder'));
select t.say(2, 'hike', '{"attended": "skipped", "again": "no", "felt": "harder"}');
reset role;
select t.eq((select (s.full_people, s.partial_people, s.skipped, round(s.participant_m / 1609.344, 2))::text from apex_private.hike_sums(t.k('hike')) s), '(12,1,1,62.00)', 'twelve at five miles and one at two is 62');
select t.ok((select again is null and felt is null from public.club_answers where user_id = t.id(2)), 'someone who skipped has nothing to rate');
select t.refused($$select t.say(5, 'hike', '{"attended": "partial", "partial_m": 9000}', 1)$$, 'further than the outing');
select t.refused($$select t.say(5, 'hike', '{"attended": "partial", "partial_m": -1}', 1)$$, 'further than the outing');
select t.refused($$select t.say(5, 'hike', '{"attended": "full"}')$$, 'already answered');
select t.eq(t.say(5, 'hike', '{"attended": "full", "again": "yes", "felt": "right", "note": "Lovely"}', 1), 2, 'changed');
select t.refused($$select t.say(5, 'hike', '{"attended": "full"}', 1)$$, 'already answered');
reset role;
select t.eq((select count(*)::int from public.hike_logs), 0, 'no personal hike came of any of it');
select t.ok((select round(s.participant_m / 1609.344, 2) = 62 from apex_private.hike_sums(t.k('hike')) s), 'a changed answer doesn''t count twice');

-- ---------------- notes to the leader ------------------------------------
select t.me(3);
select t.eq(jsonb_array_length(public.club_hike(t.k('hike')) -> 'notes'), 1, 'the leader gets the note');
select t.me(1);
select t.ok(public.club_hike(t.k('hike')) ->> 'notes' is null, 'the owner doesn''t');
select t.ok(public.club_hike(t.k('hike'))::text !~ 'Lovely', 'anywhere');
select t.refused($$select public.remove_hike_note(t.k('hike'), t.id(5))$$, 'nothing here');
select t.me(6);
select t.ok(public.club_hike(t.k('hike'))::text !~ 'Lovely|Hiker5', 'nor do members');
reset role;
insert into public.blocks (blocker_id, blocked_id) values (t.id(3), t.id(5));
select t.me(3);
select t.eq(jsonb_array_length(public.club_hike(t.k('hike')) -> 'notes'), 0, 'not from someone blocked');
reset role;
delete from public.blocks;
select t.me(3);
select public.remove_hike_note(t.k('hike'), t.id(5), true);
reset role;
select t.eq((select count(*)::int from public.club_hike_notes), 0, 'deleted');
select t.eq((select count(*)::int from public.reports where reporter_id = t.id(3)), 1, 'and reported');

-- ---------------- figures come out on Mondays ------------------------------
select t.me(6);
select t.ok(public.club_hike(t.k('hike')) ->> 'took' is null and public.club_hike(t.k('hike')) ->> 'felt' is null and public.club_route(t.k('short')) ->> 'again' is null, 'nothing before the week is over');
reset role;
-- A week passes: everything that happened, happened eight days earlier.
create function t.week() returns void language plpgsql security definer as $$ begin
  update public.club_hikes set closed_at = closed_at - interval '8 days', corrected_at = corrected_at - interval '8 days', hike_on = hike_on - 8;
  update public.club_answers set answered_at = answered_at - interval '8 days';
  update public.club_figures set made_at = made_at - interval '8 days', looked_at = looked_at - interval '8 days'; end $$;
select t.week();
select t.me(6);
select t.eq(public.club_hike(t.k('hike')) -> 'took', jsonb_build_object('people', 13), 'one person part-way: only how many');
select t.eq(public.club_hike(t.k('hike')) -> 'felt', '{"n": 13, "most": "right"}', 'one odd answer out of 13 isn''t given away');
select t.eq(public.club_route(t.k('short')) -> 'again', '{"n": 12, "most": "yes"}', 'all twelve agree: said as most, or everyone''s answer would be known');
select t.eq((public.club_home(current_setting('t.slug')) #>> '{sums,all,hikes}')::int, 1, 'one club hike');
select t.eq(public.club_home(current_setting('t.slug')) #>> '{sums,all,told}', '0', 'and no participant-miles that would give someone away');
-- An answer changed: nothing moves until three have.
select t.say(6, 'hike', '{"attended": "full", "again": "no", "felt": "harder"}', 1);
select t.eq(public.club_route(t.k('short')) #>> '{again,most}', 'yes', 'not straight away');
reset role; select t.week(); select t.me(7);
select t.eq(public.club_route(t.k('short')) #>> '{again,most}', 'yes', 'nor next week, for one person');
select t.say(7, 'hike', '{"attended": "full", "again": "no", "felt": "harder"}', 1), t.say(8, 'hike', '{"attended": "full", "again": "no", "felt": "harder"}', 1);
reset role; select t.week(); select t.me(7);
select t.eq(public.club_route(t.k('short')) -> 'again', '{"n": 12, "counts": {"no": 3, "yes": 9}, "others": 0}', 'three changed together');
-- Taking an answer back hides what it was in.
select public.withdraw_answer(t.k('hike'));
select t.ok(public.club_route(t.k('short')) ->> 'again' is null and public.club_hike(t.k('hike')) ->> 'took' is null and public.club_hike(t.k('hike')) ->> 'felt' is null, 'hidden at once');
reset role; select t.week(); select t.me(6);
select t.ok(public.club_route(t.k('short')) ->> 'again' is null, 'and stays down when only one person is different');
select public.withdraw_answer(t.k('hike'));
select t.me(8); select public.withdraw_answer(t.k('hike'));
reset role; select t.week(); select t.me(9);
select t.eq(public.club_route(t.k('short')) -> 'again', '{"n": 9, "most": "yes"}', 'back once three are');
-- Leaving and being removed hide them too.
select public.leave_club(t.club());
select t.me(10);
select t.ok(public.club_route(t.k('short')) ->> 'again' is null, 'hidden when someone leaves');
select t.me(9);
select t.eq(public.my_answers() #>> '{0,attended}', 'full', 'who keeps their own answer');
select t.ok(public.my_answers() #>> '{0,title}' is null and public.my_answers() #>> '{0,club}' is null, 'without the club''s details');
select public.withdraw_answer(t.k('hike'));
select t.eq(public.my_answers(), '[]', 'and can delete it');
-- A correction after answers.
select t.me(3);
select t.refused($$select public.close_club_hike(t.k('hike'), 3, '{"distance_m": 6000, "gain_m": 160}')$$, 'say what you changed');
select public.close_club_hike(t.k('hike'), 3, jsonb_build_object('distance_m', 8100, 'gain_m', 170, 'route_id', t.k('short')));
select t.me(10);
select t.eq(public.club_hike(t.k('hike')) #>> '{answer,check}', 'false', 'a rounding change asks nothing of anyone');
select t.me(3);
select public.close_club_hike(t.k('hike'), 4, jsonb_build_object('distance_m', 11000, 'gain_m', 170, 'route_id', t.k('long'), 'correction', 'We took the ridge'));
select t.me(10);
select t.eq(public.club_hike(t.k('hike')) #>> '{answer,check}', 'true', 'a real one does');
select t.eq((public.club_home(current_setting('t.slug')) ->> 'to_answer')::int, 1, 'and shows on the front page');
select t.say(10, 'hike', '{"attended": "full", "again": "yes"}', 1);
select t.eq(public.club_hike(t.k('hike')) #>> '{answer,check}', 'false', 'until they look');

-- ---------------- days and weeks are the club's --------------------------
reset role;
-- Weeks turn at Monday midnight there, through both clock changes of 2026.
select t.eq((select string_agg(to_char(apex_private.last_release('America/New_York', x::timestamptz) at time zone 'UTC', 'MM-DD HH24:MI'), ',' order by n)
  from unnest(array['2026-03-09 03:59Z', '2026-03-09 04:00Z', '2026-11-02 04:59Z', '2026-11-02 05:00Z']) with ordinality y(x, n)),
  '03-02 05:00,03-09 04:00,10-26 04:00,11-02 05:00', 'daylight saving starting and ending');
-- It is always another day in one of these than in the other.
do $$
declare zone text; today date; x jsonb;
begin
  foreach zone in array array['Pacific/Kiritimati', 'Pacific/Pago_Pago'] loop
    update public.clubs set time_zone = zone where id = t.club();
    today := (now() at time zone zone)::date;
    perform t.me(3);
    perform t.eq(public.club_home(current_setting('t.slug')) #>> '{club,today}', today::text, 'today in ' || zone);
    x := public.save_club_hike(t.club(), jsonb_build_object('route_id', t.k('short'), 'hike_on', today + 1, 'title', zone));
    perform public.publish_club_hike((x ->> 'id')::uuid, 1);
    begin
      perform public.close_club_hike((x ->> 'id')::uuid, 2, '{"as_planned": true}');
      raise exception 'closed a hike that is tomorrow in %', zone using errcode = 'XX001';
    exception when raise_exception then null; end;
    x := public.save_club_hike(t.club(), jsonb_build_object('route_id', t.k('short'), 'hike_on', today, 'title', zone || ' today'));
    perform public.publish_club_hike((x ->> 'id')::uuid, 1);
    perform public.close_club_hike((x ->> 'id')::uuid, 2, '{"as_planned": true}');
    perform set_config('role', 'postgres', true);
    delete from public.club_hikes where club_id = t.club() and title like zone || '%';
  end loop;
  update public.clubs set time_zone = 'America/New_York' where id = t.club();
end $$;
-- ---------------- four, five, six ---------------------------------------
reset role;
create function t.ran(k text, title text, r text, people integer[], what jsonb) returns void language plpgsql as $$
declare x jsonb; begin
  perform t.me(3);
  x := public.save_club_hike(t.club(), jsonb_build_object('route_id', t.k(r), 'hike_on', current_date - 1, 'title', title));
  insert into said values (k, (x ->> 'id')::uuid);
  perform public.publish_club_hike(t.k(k), 1); perform public.close_club_hike(t.k(k), 2, '{"as_planned": true}');
  perform t.say(p, k, what) from unnest(people) p;
end $$;
select t.ran('h4', 'Four', 'private', array[1, 2, 3, 4], '{"attended": "full", "again": "yes", "felt": "right"}');
reset role; select t.week(); select t.me(4);
select t.ok(public.club_hike(t.k('h4')) ->> 'took' is null and public.club_hike(t.k('h4')) ->> 'felt' is null and public.club_route(t.k('private')) ->> 'again' is null, 'four people: nothing at all');
select t.say(11, 'h4', '{"attended": "full", "again": "yes", "felt": "right"}');
reset role; select t.week(); select t.me(4);
select t.eq((public.club_hike(t.k('h4')) #>> '{took,people}')::int, 5, 'five: shown');
select t.eq((public.club_hike(t.k('h4')) #>> '{took,participant_m}')::numeric, 5 * 4828.03, 'all the way, five times');
select t.say(12, 'h4', '{"attended": "full", "again": "no", "felt": "harder"}');
reset role; select t.week(); select t.me(4);
select t.eq((public.club_hike(t.k('h4')) #>> '{took,people}')::int, 5, 'the sixth isn''t given away by a change of one');
select public.leave_club(t.club());
select t.me(5);
select t.ok(public.club_hike(t.k('h4')) ->> 'took' is null, 'one goes: hidden');
reset role; select t.week(); select t.me(5);
select t.ok(public.club_hike(t.k('h4')) ->> 'took' is null, 'still hidden a week later');
-- Someone who didn't finish is never asked for a made-up distance.
select t.ran('h9', 'Part way', 'long', array[5, 10, 11], '{"attended": "partial"}');
reset role;
select t.eq((select s.participant_m from apex_private.hike_sums(t.k('h9')) s), 0::numeric, 'no distance, no miles');

-- ---------------- calling one off ------------------------------------------
select t.me(3);
select public.cancel_club_hike(t.k('h9'), 3);
select t.me(5);
select t.eq(public.club_hike(t.k('h9')) ->> 'status', 'cancelled', 'still there to read');
reset role;
select t.eq((select count(*)::int from apex_private.live_answers(t.club()) where hike_id = t.k('h9')), 0, 'but counts for nothing');
select t.me(5);
select t.eq(jsonb_array_length(public.club_hikes_list(t.club()) -> 'hikes'), 2, 'two done');

-- ---------------- a former member, and a deleted account ---------------------
select t.me(1);
select public.remove_from_club(t.club(), t.id(5));
select t.me(5);
select t.ok(public.club_hike(t.k('hike')) is null and public.club_route(t.k('short')) is null and public.club_hikes_list(t.club()) is null, 'removed: a saved link opens nothing');
select t.refused($$select public.find_club_routes(t.club())$$, 'nothing here');
select t.refused($$select public.answer_club_hike(t.k('hike'), 2, '{"attended": "full"}')$$, 'nothing here');
select t.me(10);
select public.delete_own_account();
reset role;
select t.eq((select count(*)::int from public.club_answers where user_id = t.id(10)), 0, 'their answers go');
select t.eq((select count(*)::int from public.club_figure_people where user_id = t.id(10)), 0, 'and their part in the figures');
select t.me(3);
select public.delete_own_account();
reset role;
select t.ok((select status = 'closed' and led_by is null from public.club_hikes where id = t.k('hike')), 'a leader''s hikes stay with the club, unsigned');
