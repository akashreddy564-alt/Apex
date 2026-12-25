\o /dev/null
select t.person(1, 'importer'), t.person(2, 'friend'), t.person(3, 'stranger');
insert into public.friendships (requester_id, addressee_id, status, accepted_at)
values ('00000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000002', 'accepted', now());

-- A catalog trail, 5 km due north from (-83.9, 34.7), and a road beside it.
insert into public.trails (id, name, region, distance_km, elevation_gain_m, source, path, trailhead) values
  ('aaaaaaaa-0000-4000-8000-000000000001', 'Test Ridge', 'Somewhere, GA', 5, 300, 'catalog',
   'SRID=4326;LINESTRING(-83.9 34.7, -83.9 34.745)', 'SRID=4326;POINT(-83.9 34.7)'),
  ('aaaaaaaa-0000-4000-8000-000000000002', 'Test Road', 'Somewhere, GA', 5, 300, 'catalog',
   'SRID=4326;LINESTRING(-83.9 34.7, -83.9 34.745)', 'SRID=4326;POINT(-83.9 34.7)');
insert into apex_private.trail_audit values ('aaaaaaaa-0000-4000-8000-000000000002', 'road');

create function t.k(n integer) returns text language sql immutable as $$ select encode(sha256(n::text::bytea), 'hex') $$;
create function t.hike(n integer, at timestamptz, lon float8, trail uuid default null, nm text default 'Quiet Loop') returns jsonb language sql stable as $$
  select jsonb_build_object('key', t.k(n), 'name', nm, 'started_at', at, 'ended_at', at + interval '3 hours', 'km', 5.1, 'gain_m', 320,
    'moving_s', 9000, 'trail_id', trail, 'line', jsonb_build_array(jsonb_build_array(lon, 34.7), jsonb_build_array(lon, 34.745))) $$;

-- Boards before: a group with both, and a real recorded hike by the friend.
select t.as_user('00000000-0000-4000-8000-000000000001');
create temp table grp as select public.create_group('Crew') as id;
grant select on grp to public;
select set_config('t.code', (select code from public.groups limit 1), false);
select t.as_user('00000000-0000-4000-8000-000000000002');
select public.join_group(current_setting('t.code'));
insert into public.hike_logs (user_id, trail_id, duration_seconds, recorded_path, elevation_gain_m)
values (auth.uid(), 'aaaaaaaa-0000-4000-8000-000000000001', 4000, 'SRID=4326;LINESTRING(-83.9 34.7, -83.9 34.745)', 290);
reset role;
create function t.boards() returns jsonb language sql as $$
  select jsonb_build_object(
    'group', (select jsonb_agg(b order by b.user_id) from public.group_board((select id from grp), 'year') b),
    'friends', (select jsonb_agg(b order by b.user_id) from public.friend_board('year', 'UTC') b),
    'challenge', (select jsonb_agg(b) from public.challenge_board(to_char(now(), 'YYYY-MM'), 'UTC') b),
    'feed', (select count(*) from public.feed_posts()),
    'invites', to_jsonb(public.my_invite_progress()),
    'bell', (select count(*) from public.my_notifications())) $$;
select t.as_user('00000000-0000-4000-8000-000000000002');
create temp table before_friend as select t.boards() as j;
select t.as_user('00000000-0000-4000-8000-000000000001');
create temp table before_me as select t.boards() as j;

-- Matching finds the trail, not the road.
select t.eq((select string_agg(m.name, ',') from public.match_hikes(jsonb_build_array(t.hike(1, now(), -83.9))) m), 'Test Ridge', 'match');
select t.ok((select m.along > 0.95 and m.covered > 0.95 from public.match_hikes(jsonb_build_array(t.hike(1, now(), -83.9))) m), 'match is close');
select t.eq((select count(*)::int from public.match_hikes(jsonb_build_array(t.hike(1, now(), -80)))), 0, 'no match far away');

-- 529 hikes over seven years, the newest an hour ago, in lots of 50.
create temp table mine as
  select n, t.hike(n, now() - interval '4 hours' - (n - 1) * interval '4.8 days',
    case when n % 3 = 0 then -83.9 else -83.5 - (n % 40) * 0.02 end,
    case when n % 3 = 0 then 'aaaaaaaa-0000-4000-8000-000000000001'::uuid end,
    'Loop ' || (n % 40)) as h
  from generate_series(1, 529) n;
create temp table answers as
  select r.* from (select (n - 1) / 50 as lot, jsonb_agg(h order by n) as hikes from mine group by 1) x,
    public.import_hikes('bbbbbbbb-0000-4000-8000-000000000001', 'alltrails', x.hikes) r;
select t.eq((select count(*)::int from answers where status = 'added'), 529, 'all added');
select t.eq((select (public.my_hiking_summary() ->> 'hikes')::int), 529, 'summary counts them');
select t.eq((select (public.my_hiking_summary() ->> 'km')::numeric), 529 * 5.1, 'summary distance');
select t.eq((select count(*)::int from public.my_hikes(200, 400)), 129, 'paging');

-- Nothing anyone else sees moved, and neither did their own boards.
select t.eq((select t.boards()), (select j from before_me), 'my boards');
select t.as_user('00000000-0000-4000-8000-000000000002');
select t.eq((select t.boards()), (select j from before_friend), 'friend boards');

-- Friends, strangers and visitors can't read any of it.
select t.eq((select count(*)::int from public.hike_sources), 0, 'friend reads no sources');
select t.eq((select count(*)::int from public.trails_api where name like 'Loop %'), 0, 'friend reads no imported trail names');
select t.eq((select count(*)::int from public.trails where name like 'Loop %'), 0, 'friend reads no imported trails');
select t.eq(public.undo_import('bbbbbbbb-0000-4000-8000-000000000001'), 0, 'friend cannot undo');
select t.refused($$select * from public.import_hikes('bbbbbbbb-0000-4000-8000-000000000001', 'garmin', '[]')$$, 'start the import again');
select t.refused($$insert into public.hike_sources (log_id, user_id, platform, activity_key, km, track) values (gen_random_uuid(), auth.uid(), 'x', repeat('a', 64), 1, null)$$, 'permission denied');
select t.as_user(null);
select t.refused('select * from public.hike_sources', 'permission denied');
select t.refused('select * from public.my_hiking_summary()', 'permission denied');
select t.refused($$select * from public.import_hikes(gen_random_uuid(), 'other', '[]')$$, 'permission denied');
select t.refused('select apex_private.hikes_of(null)', 'permission denied');

-- Sending it all again adds nothing.
select t.as_user('00000000-0000-4000-8000-000000000001');
select t.eq((select count(*)::int from (select (n - 1) / 50 as lot, jsonb_agg(h) as hikes from mine group by 1) x,
  public.import_hikes('bbbbbbbb-0000-4000-8000-000000000002', 'alltrails', x.hikes) r where r.status = 'duplicate'), 529, 'all duplicates');
-- The same outing from another app: a different file, much the same hours.
select t.eq((select r.status from public.import_hikes('bbbbbbbb-0000-4000-8000-000000000002', 'garmin',
  jsonb_build_array(t.hike(9001, now() - interval '3 hours 50 minutes', -83.5, null, 'Morning Hike'))) r), 'overlap', 'second app');
-- Two hikes on one day that don't overlap are both kept.
select t.eq((select r.status from public.import_hikes('bbbbbbbb-0000-4000-8000-000000000002', 'garmin',
  jsonb_build_array(t.hike(9002, now() - interval '9 hours', -83.5))) r), 'added', 'same day, another hike');
-- Recorded in Apex and also in another app.
insert into public.hike_logs (user_id, trail_id, duration_seconds, recorded_path, elevation_gain_m, created_at)
values (auth.uid(), 'aaaaaaaa-0000-4000-8000-000000000001', 9000, 'SRID=4326;LINESTRING(-83.9 34.7, -83.9 34.745)', 290, now() - interval '60 days');
select t.eq((select r.status from public.import_hikes('bbbbbbbb-0000-4000-8000-000000000002', 'garmin',
  jsonb_build_array(t.hike(9003, now() - interval '60 days 3 hours', -83.9))) r), 'overlap', 'recorded in Apex too');

-- Bad hikes are refused one at a time.
select t.eq((select string_agg(r.status, ',') from public.import_hikes('bbbbbbbb-0000-4000-8000-000000000002', 'other', jsonb_build_array(
  t.hike(9101, now() + interval '3 days', -83.5),                                      -- in the future
  t.hike(9102, now() - interval '100.5 days', -83.5) || '{"line": [[0, 0]]}',          -- no line
  t.hike(9103, now() - interval '100.5 days', -83.5) || '{"line": [[0, 95], [1, 2]]}', -- off the globe
  t.hike(9104, now() - interval '100.5 days', -83.5) || '{"started_at": "soon"}',
  t.hike(9105, now() - interval '100.5 days', -83.5) || '{"ended_at": null}',
  '{"key": "short"}'::jsonb, '7'::jsonb,
  t.hike(9106, now() - interval '100.5 days', -83.5) || '{"km": 900, "gain_m": 90000}'  -- silly numbers are measured again
)) r), 'invalid,invalid,invalid,invalid,invalid,invalid,invalid,added', 'bad hikes');
select t.ok((select s.km between 4.9 and 5.1 and s.gain_m <= 2300 from public.hike_sources s where s.activity_key = t.k(9106)), 'silly numbers cut down');

-- No times: kept, undated, never this week.
select t.eq((select r.status from public.import_hikes('bbbbbbbb-0000-4000-8000-000000000002', 'other', jsonb_build_array(
  t.hike(9201, now(), -82, null, 'Old Paper Map') || '{"started_at": null, "ended_at": null}')) r), 'added', 'undated');
select t.ok((select l.date_unknown and l.created_at < date_trunc('year', now()) from public.hike_logs l join public.hike_sources s on s.log_id = l.id where s.activity_key = t.k(9201)), 'undated is marked');

-- Undoing the first import leaves every other hike, and no private trails behind it.
select t.eq(public.undo_import('bbbbbbbb-0000-4000-8000-000000000001'), 529, 'undo');
reset role;
select t.eq((select count(*)::int from public.hike_logs where user_id = '00000000-0000-4000-8000-000000000001'), 4, 'others stay');
select t.eq((select count(*)::int from public.trails x where x.private and not exists (select 1 from public.hike_logs l where l.trail_id = x.id)), 0, 'no orphan trails');

-- The account can still be deleted, and takes all of it along.
select t.as_user('00000000-0000-4000-8000-000000000001');
select public.delete_own_account();
reset role;
select t.eq((select count(*)::int from public.hike_sources) + (select count(*)::int from public.trails where private) + (select count(*)::int from public.import_batches), 0, 'nothing left');

-- ---------------- phones, lost answers, missing heights -------------------
select t.as_user('00000000-0000-4000-8000-000000000003');
insert into public.hike_logs (user_id, trail_id, duration_seconds, recorded_path) values (auth.uid(), 'aaaaaaaa-0000-4000-8000-000000000001', 4000, 'SRID=4326;LINESTRING(-83.9 34.7, -83.9 34.745)');
create temp table flat as select t.hike(9900, now() - interval '30 days', -82.1) - 'gain_m' as h;
select t.eq((select r.status from flat, public.import_hikes('bbbbbbbb-0000-4000-8000-000000000099', 'garmin', jsonb_build_array(h)) r), 'added', 'no heights');
select t.eq((select r.status from flat, public.import_hikes('bbbbbbbb-0000-4000-8000-000000000099', 'garmin', jsonb_build_array(h)) r), 'added', 'the same import asking again hears the same answer');
select t.eq((select r.status from flat, public.import_hikes('bbbbbbbb-0000-4000-8000-000000000098', 'garmin', jsonb_build_array(h)) r), 'duplicate', 'another import does not');
select t.ok((select s.gain_m is null from public.hike_sources s), 'unknown climb stays unknown');
select t.eq((select count(*)::int from public.hike_logs), 2, 'both hikes are there');
select t.eq((select count(*)::int from public.hike_logs_api where user_id = auth.uid()), 1, 'phones get only the recorded one');
select t.eq((select count(*)::int from public.trails_api where owner_id = auth.uid()), 0, 'and no imported trails');
select t.as_user(null);
select t.eq((select count(*)::int from public.hike_logs_api), 0, 'signed out reads nothing, without an error');
select t.refused('select track from public.hike_sources', 'permission denied');
reset role;
