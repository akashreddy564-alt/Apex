-- Something to look at while working on the website and the app. Every person,
-- club, place and hike here is invented. Never run on a real database.
--
--   KEEP=1 supabase/tests/run.sh dev_seed.sql && node supabase/tests/dev-server.mjs
--
-- Sign in with any of these; the code is printed by the stand-in server.
--   owner@demo.test    owns Lantern Hill Walkers (250 people), and ranks trails
--   admin@demo.test    admin there; the owner has offered them the club
--   leader@demo.test   leader there
--   member@demo.test   member there, in two clubs
--   asked@demo.test    waiting for an answer      removed@demo.test   was removed
--   fresh@demo.test    in no club                 other@demo.test     owns Otter Creek, a new club
\o /dev/null
select setseed(0.42);
update apex_private.features set enabled = true where name = 'clubs';
update apex_private.rate_limits set max_count = 100000;
create function t.add(n integer, mail text, called text) returns void language sql security definer as $$
  insert into auth.users (id, email, email_confirmed_at) values (('00000000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid, mail || '@demo.test', now());
  insert into public.profiles (id, username, display_name, terms_accepted_at, terms_version) values (('00000000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid, mail, called, now(), 'demo') $$;
create function t.id(n integer) returns uuid language sql immutable as $$ select ('00000000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid $$;
create function t.me(n integer) returns void language sql as $$ select t.as_user(t.id(n)) $$;
select t.add(1, 'owner', 'Maren Oakes'), t.add(2, 'admin', 'Theo Larkspur'), t.add(3, 'leader', 'Inez Fallow'), t.add(4, 'member', 'Ravi Thornbury'),
  t.add(5, 'asked', 'Juno Pell'), t.add(6, 'removed', 'Casper Dunmore'), t.add(7, 'fresh', 'Wren Abbot'), t.add(8, 'other', 'Odette Marsh');
select t.add(n, 'walker' || n, (array['Ada', 'Bram', 'Cleo', 'Dov', 'Esme', 'Finn', 'Greta', 'Hale', 'Iris', 'Jonah', 'Kit', 'Lena', 'Milo', 'Nell', 'Otis', 'Pia', 'Quill', 'Rosa', 'Soren', 'Tess'])[1 + n % 20] || ' ' ||
  (array['Alder', 'Birch', 'Cairn', 'Dale', 'Elm', 'Fenn', 'Gorse', 'Heath', 'Ivey', 'Juniper', 'Knoll', 'Ledge', 'Moss'])[1 + n % 13]) from generate_series(11, 258) n;
insert into public.follows (follower_id, followee_id) select t.id(1), t.id(n) from generate_series(11, 20) n union all select t.id(4), t.id(n) from generate_series(11, 20) n on conflict do nothing;
insert into public.blocks (blocker_id, blocked_id) values (t.id(11), t.id(3));

-- ---------------- trails -------------------------------------------------
insert into public.trails (id, name, region, distance_km, elevation_gain_m, source, shape, path, trailhead)
select ('dddddddd-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid, x.name, x.region, round(x.miles * 1.609344, 2), round(x.feet * 0.3048), 'catalog', 'loop',
  format('SRID=4326;LINESTRING(%s %s, %s %s, %s %s, %s %s)', lon, lat, lon + .01, lat + .012, lon - .008, lat + .016, lon, lat)::geography, format('SRID=4326;POINT(%s %s)', lon, lat)::geography
from (select row_number() over () as n, v.*, -84 + (row_number() over ()) * 0.03 as lon, 34.5 + (row_number() over ()) * 0.02 as lat from (values
  ('Kettle Park Trail', 'Kettle Park', 4.5, 500), ('Lantern Ridge', 'Lantern Hill', 6.2, 1400), ('Mill Pond Loop', 'Old Mill', 2.1, 90), ('Fern Hollow', 'Fern Hollow', 3.4, 420),
  ('Three Bridges', 'Old Mill', 5.1, 380), ('Quarry Overlook', 'Stonecut', 3.9, 760), ('Heron Marsh Walk', 'Heron Marsh', 1.8, 30), ('Tin Roof Knob', 'Stonecut', 7.8, 2100),
  ('Cold Spring', 'Fern Hollow', 4.8, 640), ('Widow''s Ladder', 'Stonecut', 9.4, 3300), ('Sawmill Run', 'Old Mill', 4.2, 210), ('Bluebell Bottoms', 'Kettle Park', 2.9, 140),
  ('Long Meadow', 'Lantern Hill', 5.6, 300), ('Hollow Log Gap', 'Fern Hollow', 8.1, 1800), ('Beacon Hill', 'Lantern Hill', 3.1, 690), ('Otter Creek Path', 'Otter Creek', 4.0, 260),
  ('Slate Steps', 'Stonecut', 2.4, 560), ('Juniper Flats', 'Kettle Park', 6.6, 340), ('North Rim', 'Stonecut', 11.2, 2900), ('Pilot Rock', 'Lantern Hill', 5.3, 1150),
  ('Dogwood Bend', 'Otter Creek', 3.3, 180), ('Chapel Woods', 'Old Mill', 2.7, 220), ('Turkey Wire', 'Fern Hollow', 4.9, 870), ('Far Fields', 'Heron Marsh', 7.1, 250)) v(name, region, miles, feet)) x;

-- ---------------- the big club ---------------------------------------------
select t.me(1); select set_config('t.slug', public.create_club('Lantern Hill Walkers', 'Somewhere, GA', 'America/New_York'), false);
select t.me(8); select set_config('t.other', public.create_club('Otter Creek Ramblers', 'Elsewhere', 'America/Denver'), false);
reset role;
update public.clubs set slug = 'lantern-hill-walkers', about = 'A made-up club for trying Apex Clubs. Weekday socials, a longer walk on Saturdays.' where slug = current_setting('t.slug');
update public.clubs set slug = 'otter-creek-ramblers' where slug = current_setting('t.other');
create function t.club() returns uuid language sql stable security definer as $$ select id from public.clubs where slug = 'lantern-hill-walkers' $$;
insert into public.club_people (club_id, user_id, state, role, asked_at, decided_at)
select t.club(), t.id(n), 'approved', case n when 2 then 'admin' when 3 then 'leader' when 11 then 'leader' else 'member' end, now() - interval '300 days', now() - interval '299 days' from generate_series(2, 258) n where n not between 5 and 10;
insert into public.club_people (club_id, user_id, state, asked_at, decided_at) values (t.club(), t.id(5), 'pending', now() - interval '2 days', null), (t.club(), t.id(6), 'removed', now() - interval '90 days', now() - interval '20 days');
insert into public.club_people (club_id, user_id, state, role) select id, t.id(4), 'approved', 'member' from public.clubs where slug = 'otter-creek-ramblers';
insert into public.club_offers (club_id, to_user) values (t.club(), t.id(2));
-- A link that works, so joining can be tried: /clubs/join#demodemodemodemodemodemodemodemo
insert into public.club_invites (club_id, digest, label, expires_at) values (t.club(), extensions.digest(repeat('demo', 8), 'sha256'), 'Newsletter', now() + interval '30 days');

insert into public.club_routes (club_id, status, name, area, shape, trail_id, distance_m, gain_m, pace, terrain, warnings, made_from, created_by)
select t.club(), x.status, x.name, x.area, x.shape, (select id from public.trails r where r.name = x.trail), round(x.miles * 1609.344, 2), round(x.feet * 0.3048, 2), x.pace, x.terrain::text[], x.warn, 'typed', t.id(3) from (values
  ('shared', 'Kettle Short Loop', 'Kettle Park', 'loop', 'Kettle Park Trail', 4.5, 500, 'social', '{smooth,roots}', ''),
  ('shared', 'Kettle Long Loop with the Ridge', 'Kettle Park', 'loop', 'Kettle Park Trail', 8.6, 1900, 'vigorous', '{steep,rocky}', 'No water after the ridge'),
  ('shared', 'Kettle Creek Extension', 'Kettle Park', 'loop', 'Kettle Park Trail', 5.8, 720, 'steady', '{crossings,roots}', 'Two creek crossings, high after rain'),
  ('shared', 'Mill Pond and back', 'Old Mill', 'out-and-back', 'Mill Pond Loop', 4.1, 120, 'social', '{paved,smooth}', ''),
  ('shared', 'Three Bridges', 'Old Mill', 'loop', 'Three Bridges', 5.1, 380, 'social', '{smooth}', ''),
  ('shared', 'Sawmill Run', 'Old Mill', 'out-and-back', 'Sawmill Run', 4.2, 210, 'social', '{roots}', ''),
  ('shared', 'Chapel Woods', 'Old Mill', 'loop', 'Chapel Woods', 2.7, 220, 'social', '{smooth}', ''),
  ('shared', 'Fern Hollow Loop', 'Fern Hollow', 'loop', 'Fern Hollow', 3.4, 420, 'steady', '{roots}', ''),
  ('shared', 'Cold Spring', 'Fern Hollow', 'loop', 'Cold Spring', 4.8, 640, 'steady', '{rocky,roots}', ''),
  ('shared', 'Turkey Wire', 'Fern Hollow', 'loop', 'Turkey Wire', 4.9, 870, 'vigorous', '{steep}', ''),
  ('shared', 'Hollow Log Gap', 'Fern Hollow', 'point-to-point', 'Hollow Log Gap', 8.1, 1800, 'vigorous', '{steep,rocky}', 'Needs cars at both ends'),
  ('shared', 'Lantern Ridge', 'Lantern Hill', 'loop', 'Lantern Ridge', 6.2, 1400, 'steady', '{rocky}', ''),
  ('shared', 'Long Meadow', 'Lantern Hill', 'loop', 'Long Meadow', 5.6, 300, 'social', '{smooth}', 'No shade'),
  ('shared', 'Beacon Hill', 'Lantern Hill', 'out-and-back', 'Beacon Hill', 3.1, 690, 'vigorous', '{steep}', ''),
  ('shared', 'Pilot Rock', 'Lantern Hill', 'out-and-back', 'Pilot Rock', 5.3, 1150, 'steady', '{rocky,exposed}', 'Exposed near the top'),
  ('shared', 'Quarry Overlook', 'Stonecut', 'loop', 'Quarry Overlook', 3.9, 760, 'steady', '{rocky}', ''),
  ('shared', 'Tin Roof Knob', 'Stonecut', 'out-and-back', 'Tin Roof Knob', 7.8, 2100, 'vigorous', '{steep,rocky}', ''),
  ('shared', 'Slate Steps', 'Stonecut', 'loop', 'Slate Steps', 2.4, 560, 'vigorous', '{steep,scramble}', ''),
  ('shared', 'Widow''s Ladder', 'Stonecut', 'loop', 'Widow''s Ladder', 9.4, 3300, 'vigorous', '{steep,scramble,exposed}', 'Turn back if it''s wet'),
  ('shared', 'Heron Marsh Boardwalk', 'Heron Marsh', 'out-and-back', 'Heron Marsh Walk', 3.6, 40, 'social', '{paved}', ''),
  ('shared', 'Far Fields', 'Heron Marsh', 'loop', 'Far Fields', 7.1, 250, 'steady', '{smooth}', ''),
  ('shared', 'Juniper Flats', 'Kettle Park', 'loop', 'Juniper Flats', 6.6, 340, 'steady', '{smooth}', ''),
  ('shared', 'Bluebell Bottoms', 'Kettle Park', 'loop', 'Bluebell Bottoms', 2.9, 140, 'social', '{roots,crossings}', ''),
  ('shared', 'Dogwood Bend', 'Otter Creek', 'out-and-back', 'Dogwood Bend', 4.4, null, 'social', '{}', ''),
  ('shared', 'Otter Creek Path', 'Otter Creek', 'out-and-back', 'Otter Creek Path', 4.0, 260, null, '{}', ''),
  ('shared', 'The Old Railway Line, from the Visitor Centre to the Far Viaduct', 'Heron Marsh', 'out-and-back', null, 4.7, 90, 'social', '{smooth}', ''),
  ('draft', 'North Rim, maybe', 'Stonecut', 'unknown', 'North Rim', 11.2, 2900, null, '{}', ''),
  ('retired', 'Washed-out Gully', 'Stonecut', 'loop', null, 4.3, 600, 'steady', '{crossings}', 'Bridge gone')) x(status, name, area, shape, trail, miles, feet, pace, terrain, warn);
insert into public.club_route_notes (club_id, route_id, body, seen_on, created_by) select club_id, id, x.body, current_date - x.ago, t.id(3) from public.club_routes r
  join (values ('Kettle Short Loop', 'Tree down by the second bridge, easy to step over.', 12), ('Kettle Creek Extension', 'Creek was knee high.', 30), ('Pilot Rock', 'Fresh blazes up to the saddle.', 51)) x(name, body, ago) on x.name = r.name;
insert into public.hike_searches (club_id, name, wants) values
  (t.club(), 'Wednesday social', '{"min_m": 6437.38, "max_m": 8046.72, "paces": ["social"]}'), (t.club(), 'Saturday, longer', '{"min_m": 9656.06, "max_m": 16093.44}');

-- A year of club hikes, one or two a week.
insert into public.club_hikes (club_id, status, version, title, hike_on, pace, route_id, route_revision, route_name, area, shape, distance_m, gain_m, terrain, warnings, note, noted_on, done_distance_m, done_gain_m, done_route_id, closed_at, led_by)
select r.club_id, 'closed', 3, x.title, x.d, r.pace, r.id, 1, r.name, r.area, r.shape, r.distance_m, r.gain_m, r.terrain, r.warnings, '', null, r.distance_m, r.gain_m, r.id, x.d + interval '20 hours', case when random() < 0.7 then t.id(3) else t.id(11) end
from (select d::date, case extract(dow from d) when 3 then 'Wednesday social' else 'Saturday walk' end as title, row_number() over (order by d) as n from generate_series(current_date - 360, current_date - 3, interval '1 day') d where extract(dow from d) = 3 or (extract(dow from d) = 6 and extract(week from d)::int % 2 = 0)) x
join lateral (select * from public.club_routes r where r.club_id = t.club() and r.status = 'shared' and r.pace is not null and (x.title = 'Saturday walk') = (r.pace <> 'social') order by md5(r.id::text || x.n) limit 1) r on true;
insert into public.club_answers (hike_id, club_id, user_id, attended, partial_m, again, felt, answered_at)
select h.id, h.club_id, p.user_id, a.how, case when a.how = 'partial' then round(h.done_distance_m * 0.6, 2) end, case when a.how = 'full' then (array['yes', 'yes', 'yes', 'maybe', 'no'])[1 + floor(random() * (case when h.pace = 'vigorous' then 5 else 4 end))::int] end,
  (array['right', 'right', 'right', 'easier', 'harder'])[1 + floor(random() * 5)::int], h.closed_at + interval '1 day'
from public.club_hikes h join public.club_people p on p.club_id = h.club_id and p.state = 'approved' cross join lateral (select case when random() < 0.9 then 'full' else 'partial' end as how) a
where h.status = 'closed' and h.hike_on < current_date - 12 and (p.user_id > t.id(11) or p.user_id = t.id(4)) and random() < 0.09;
select apex_private.publish_figures(t.club());

-- Coming up, waiting to be closed, drafted, called off.
select t.me(3);
select public.publish_club_hike((x ->> 'id')::uuid, 1) from (select public.save_club_hike(t.club(), jsonb_build_object('route_id', r.id, 'hike_on', current_date + 6, 'title', 'Wednesday social', 'note', 'Meet at the lower lot. We stop for a snack halfway.', 'signup_url', 'https://walks.example/lantern/wednesday')) as x from public.club_routes_list(t.club()) l, jsonb_to_recordset(l) r(id uuid, name text) where r.name = 'Kettle Short Loop') y;
select public.publish_club_hike((x ->> 'id')::uuid, 1) from (select public.save_club_hike(t.club(), jsonb_build_object('route_id', r.id, 'hike_on', current_date - 1, 'title', 'New Year warm-up')) as x from public.club_routes_list(t.club()) l, jsonb_to_recordset(l) r(id uuid, name text) where r.name = 'Three Bridges') y;
select public.save_club_hike(t.club(), jsonb_build_object('route_id', r.id, 'hike_on', current_date + 20, 'title', 'Ridge day')) from public.club_routes_list(t.club()) l, jsonb_to_recordset(l) r(id uuid, name text) where r.name = 'Lantern Ridge';
select public.save_shortlist(t.club(), 'Next Wednesday: which one?', 'All close to four and a half miles.', (select array_agg(r.id) from jsonb_to_recordset(public.club_routes_list(t.club())) r(id uuid, name text) where r.name in ('Kettle Short Loop', 'Sawmill Run', 'Mill Pond and back')), true);

-- ---------------- personal: the owner's and the member's rankings, a casual group ----
reset role;
insert into public.hike_logs (id, user_id, trail_id, duration_seconds, distance_km, elevation_gain_m, created_at)
select gen_random_uuid(), t.id(u), r.id, 5400, r.distance_km, r.elevation_gain_m, now() - (row_number() over ()) * interval '5 days' from public.trails r, (values (1), (4)) w(u) where r.name <> 'Far Fields';
insert into public.trail_rankings (user_id, trail_id, hike_type, bucket, score, position)
select u, r.id, 'hike', case when n <= 12 then 'loved' when n <= 20 then 'fine' else 'disliked' end, 5, 'a' || lpad(n::text, 4, '0')
from (select u, r.*, row_number() over (partition by u order by md5(r.name || u::text)) as n from public.trails r, (select t.id(1) as u union select t.id(4) union select t.id(x) from generate_series(11, 20) x) w) r where r.name <> 'Far Fields';
insert into public.groups (id, name, owner_id, code, time_zone) values ('eeeeeeee-0000-4000-8000-000000000001', 'Sunday Crew', t.id(1), 'SUNDAY', 'America/New_York') on conflict do nothing;
insert into public.group_members (group_id, user_id) select 'eeeeeeee-0000-4000-8000-000000000001', t.id(n) from (values (1), (4), (11), (12), (13), (14)) v(n) on conflict do nothing;
