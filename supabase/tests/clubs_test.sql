\o /dev/null
-- 1 owner, 2 admin, 3-8 members, 9 outsider, 10 blocked by 3
select t.person(n, 'hiker' || n) from generate_series(1, 10) n;
create function t.id(n integer) returns uuid language sql immutable as $$ select ('00000000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid $$;
create function t.me(n integer) returns void language sql as $$ select t.as_user(t.id(n)) $$;
insert into public.trails (id, name, region, distance_km, elevation_gain_m, source, path, trailhead) values
  ('aaaaaaaa-0000-4000-8000-000000000001', 'Test Ridge', 'Somewhere, GA', 5, 300, 'catalog', 'SRID=4326;LINESTRING(-83.9 34.7, -83.9 34.745)', 'SRID=4326;POINT(-83.9 34.7)'),
  ('aaaaaaaa-0000-4000-8000-000000000002', 'Test Falls', 'Somewhere, GA', 5, 300, 'catalog', 'SRID=4326;LINESTRING(-84.9 34.7, -84.9 34.745)', 'SRID=4326;POINT(-84.9 34.7)');
-- A hike recorded in Apex, about 5 km and 200 m of climb.
create function t.record(who integer, ago interval, trail integer default 1, climb integer default 200) returns uuid language sql security definer as $$
  insert into public.hike_logs (user_id, trail_id, duration_seconds, recorded_path, elevation_gain_m, created_at)
  values (t.id(who), ('aaaaaaaa-0000-4000-8000-00000000000' || trail)::uuid, 4000, 'SRID=4326;LINESTRING(-83.9 34.7, -83.9 34.745)', climb, now() - ago) returning id $$;
create function t.import(who integer, n integer, ago interval, lon float8 default -83.5) returns text language plpgsql as $$
declare r text; begin
  select i.status into r from public.import_hikes(('bbbbbbbb-0000-4000-8000-' || lpad(who::text, 12, '0'))::uuid, 'garmin', jsonb_build_array(jsonb_build_object(
    'key', encode(sha256(n::text::bytea), 'hex'), 'name', 'Home Loop', 'started_at', now() - ago - interval '2 hours', 'ended_at', now() - ago, 'km', 5.1, 'gain_m', 150,
    'line', jsonb_build_array(jsonb_build_array(lon, 34.7), jsonb_build_array(lon, 34.745))))) i;
  return r; end $$;
\set all '{"hikes": true, "named": true, "trails": true, "imports": true, "since": "all", "delay_hours": 24}'

-- ---------------- making a club -----------------------------------------
select t.me(1);
select t.eq(public.create_club('test-club', 'The Test Club', 'North Georgia', 'America/New_York'), 'test-club', 'create');
select t.refused($$select public.create_club('test-club', 'Again')$$, 'taken');
select t.refused($$select public.create_club('manage', 'Reserved')$$, 'taken');
select t.refused($$select public.create_club('Bad Slug', 'Nope')$$, 'taken');
reset role;
create temp table club as select id from public.clubs;
grant select on club to public;
create function t.club() returns uuid language sql security definer as $$ select id from public.clubs where slug = 'test-club' $$;
select t.me(1);
select t.eq((select count(*)::int from public.club_shares where hikes), 0, 'nothing shared by making a club');
select t.eq(public.club_page('test-club') ->> 'role', 'owner', 'owner sees it');
select t.eq((public.club_page('test-club') #>> '{totals,hikes}')::int, 0, 'an empty club has zeros');
select t.eq(public.club_page('test-club') ->> 'started', 'false', 'and has not started');
select t.eq(jsonb_array_length(public.club_page('test-club') -> 'weeks'), 12, 'twelve weeks');

-- ---------------- a private club's door ---------------------------------
select t.me(9);
select t.eq(public.club_page('test-club') ->> 'locked', 'true', 'outsider locked out');
select t.ok(not (public.club_page('test-club') ? 'totals') and not (public.club_page('test-club') -> 'club' ?| array['members', 'id', 'logo_path', 'cover_path']), 'and told nothing more');
select t.eq((select count(*)::int from public.club_board(t.club())), 0, 'no board for outsiders');
select t.eq((select count(*)::int from public.club_people(t.club())), 0, 'no members for outsiders');
select t.refused('select * from public.clubs', 'permission denied');
select t.refused('select * from public.club_hikes', 'permission denied');
select t.refused('select * from public.club_members', 'permission denied');
select t.refused('select * from public.club_requests', 'permission denied');
select t.refused('select * from public.club_invites', 'permission denied');
select t.refused($$update public.club_shares set hikes = true$$, 'permission denied');
select t.refused('select apex_private.save_club_share(null, null, null)', 'permission denied');
select t.refused($$select public.update_club(t.club(), '{"name": "Mine now"}')$$, 'only the club');
select t.refused('select public.create_club_invite(t.club())', 'only the club');
select t.refused('select * from public.club_waiting(t.club())', 'only the club');
select t.refused('select public.delete_club(t.club())', 'only the club');
select t.refused($$select public.answer_club_request(t.club(), t.id(9), true)$$, 'only the club');
select t.refused($$select public.set_club_role(t.club(), t.id(9), 'owner')$$, 'only the club');

-- ---------------- joining ------------------------------------------------
select t.eq(public.join_club('test-club', null, :'all', 'Let me in'), 'requested', 'asks');
select t.eq(public.club_page('test-club') ->> 'asked', 'requested', 'says asked');
select t.me(1);
select t.eq((select w.note from public.club_waiting(t.club()) w), 'Let me in', 'admin sees the ask');
select public.answer_club_request(t.club(), t.id(9), false);
select t.me(9);
select t.eq(public.join_club('test-club', null, :'all'), 'requested', 'a no is not announced');
select t.me(1);
select t.eq((select count(*)::int from public.club_waiting(t.club())), 0, 'nor asked twice');
select set_config('t.code', public.create_club_invite(t.club(), 'Newsletter'), false);
select t.as_user(null);
select t.eq(public.club_invite(current_setting('t.code')) ->> 'name', 'The Test Club', 'visitor sees the invite');
select t.eq(public.club_invite('AAAAAAAAAA'), null, 'wrong code');
select t.refused($$select public.join_club('test-club')$$, 'permission denied');
select t.me(2);
select t.eq(public.join_club('test-club', 'WRONGCODE2', :'all'), 'bad_invite', 'bad code');
select t.eq(public.join_club('test-club', lower(current_setting('t.code')), :'all'), 'joined', 'invite skips approval');
select t.me(1);
select public.set_club_role(t.club(), t.id(2), 'admin');
select t.eq((select i.joined from public.club_invites_list(t.club()) i), 1, 'link counts who it brought');
-- Someone approved gets exactly what they agreed to share.
select t.me(3);
select public.join_club('test-club', null, '{"hikes": true, "trails": true, "since": "all", "delay_hours": 24}');
select t.me(2);
select public.answer_club_request(t.club(), t.id(3), true);
select t.me(3);
select t.ok((select s.hikes and not s.trails and not s.named and not s.imports and s.since is null and s.delay_hours = 24 from public.club_shares s), 'consent carried over');
select t.me(1);
select public.revoke_club_invite((select i.id from public.club_invites_list(t.club()) i));
select t.as_user(null);
select t.eq(public.club_invite(current_setting('t.code')), null, 'revoked');

-- ---------------- what counts -------------------------------------------
reset role;
create temp table h as select t.record(2, interval '2 days 1 minute') as recorded, t.record(3, interval '2 days 2 minutes', 2) as threes;
grant select on h to public;
select t.ok((select bool_and(shows_at > hiked_at and (shows_at at time zone 'America/New_York')::time = '00:00') from public.club_hikes), 'a hike shows at midnight, which says nothing about when it was');
insert into public.hike_logs (user_id, trail_id, duration_seconds, distance_km, elevation_gain_m) values (t.id(2), 'aaaaaaaa-0000-4000-8000-000000000001', 100, 400, 9000);
select t.me(2);
select t.eq((public.club_page('test-club', 'all') #>> '{totals,hikes}')::int, 1, 'recorded counts, typed in does not');
select t.eq((public.club_page('test-club', 'all') #>> '{totals,gain_m}')::int, 200, 'climb');
select t.eq(t.import(2, 1, interval '2 days 10 minutes', -83.5), 'overlap', 'same hike by watch is not counted twice');
select t.eq(t.import(2, 2, interval '2 days 4 hours'), 'added', 'watch hike');
select t.eq((public.club_page('test-club', 'all') #>> '{totals,hikes}')::int, 2, 'import counts when shared');
select t.eq((public.club_page('test-club', 'all') #>> '{totals,trails}')::int, 1, 'a private trail is not a trail here');
select t.eq(public.club_page('test-club') ->> 'started', 'true', 'started');
select t.ok(not exists (select 1 from jsonb_array_elements(public.club_page('test-club', 'all') -> 'recent') r where r ? 'hiked_at' or r ->> 'day' !~ '^\d{4}-\d\d-\d\d$'), 'a day, never an hour');
select t.ok(public.club_page('test-club', 'all')::text not like '%Home Loop%', 'a private trail is never named');
select t.ok(public.club_page('test-club', 'all')::text not like '%83.5%', 'nor placed');
select t.me(3);
select t.import(3, 3, interval '2 days 8 hours');
select t.eq((public.club_page('test-club', 'all') #>> '{mine,hikes}')::int, 1, 'imports stay out unless shared');
-- 3 is nameless everywhere, and one nameless hiker isn't even in the totals:
-- the total minus the board would be them.
select t.me(2);
select t.eq((public.club_page('test-club', 'all') #>> '{totals,hikes}')::int, 2, 'one nameless hiker is not counted yet');
select t.eq((select count(*)::int from jsonb_array_elements(public.club_page('test-club', 'all') -> 'recent')), 1, 'latest hikes');
update public.hike_logs set hidden = true where id = (select recorded from h);
select t.eq((select count(*)::int from jsonb_array_elements(public.club_page('test-club', 'all') -> 'recent')), 0, 'a hike kept off the feed is off this list');
select t.ok(jsonb_array_length(public.club_page('test-club', 'all') -> 'trails') = 0 and (public.club_page('test-club', 'all') #>> '{totals,hikes}')::int = 2, 'its trail is not told, but it counts');
update public.hike_logs set hidden = false where id = (select recorded from h);
select t.eq((select string_agg(b.username, ',') from public.club_board(t.club(), 'all') b), 'hiker2', 'nameless is off the board');
select t.ok(public.club_page('test-club', 'all')::text not like '%hiker3%', 'nameless is unnamed');
select t.me(3);
select t.eq((select count(*)::int from public.club_board(t.club(), 'all') b where b.is_me), 1, 'but sees their own place');
select t.eq((select count(*)::int from public.club_shares), 1, 'only your own choices');
select t.eq((select count(*)::int from public.hike_sources where user_id <> auth.uid()), 0, 'co-members read no tracks');

-- ---------------- changing your mind -------------------------------------
select public.keep_hike_from_clubs((select threes from h), true);
select t.eq((public.club_page('test-club', 'all') #>> '{mine,hikes}')::int, 0, 'one hike kept out');
select t.refused($$select public.keep_hike_from_clubs((select recorded from h), true)$$, 'one of your hikes');
select public.keep_hike_from_clubs((select threes from h), false);
select public.set_club_share(t.club(), '{"hikes": true, "delay_hours": 168, "since": "all"}');
select t.eq((public.club_page('test-club', 'all') #>> '{mine,hikes}')::int, 1, 'delayed');
select t.eq((public.club_page('test-club', 'all') #>> '{mine,waiting}')::int, 1, 'and says one is waiting');
select public.set_club_share(t.club(), '{"hikes": true, "delay_hours": 24, "since": "now"}');
select t.eq((public.club_page('test-club', 'all') #>> '{mine,hikes}')::int, 0, 'from now on leaves the past out');
select t.refused($$select public.set_club_share(t.club(), '{"hikes": true, "delay_hours": "soon"}')$$, 'invalid input');
select public.set_club_share(t.club(), '{"hikes": true, "since": "now"}');
select public.set_club_imports(t.club(), true);
select t.ok((select s.imports and s.hikes and not s.named and s.since is null from public.club_shares s), 'the import switch changes only imports');
select public.set_club_share(t.club(), '{}');
select t.refused('select public.set_club_imports(t.club(), true)', 'not sharing');
select t.eq((public.club_page('test-club', 'all') #>> '{mine,hikes}')::int, 0, 'sharing off');
select public.set_club_share(t.club(), :'all');
select t.eq((public.club_page('test-club', 'all') #>> '{mine,hikes}')::int, 2, 'all of it back');
-- Editing or deleting the hike follows through.
delete from public.hike_logs where id = (select threes from h);
select t.eq((public.club_page('test-club', 'all') #>> '{mine,hikes}')::int, 1, 'deleted hike goes');
-- Same week last period, and blocks.
select t.me(3);
select public.block_user(t.id(2));
select t.eq((select count(*)::int from public.club_board(t.club(), 'all') b where b.username = 'hiker2'), 0, 'blocked people vanish from the board');
select public.unblock_user(t.id(2));

-- ---------------- a public page keeps small numbers to itself -----------
select t.me(1);
select public.update_club(t.club(), '{"visibility": "public", "joining": "open", "description": "Hikes on Sundays"}');
select t.refused($$select public.update_club(t.club(), '{"website": "javascript:alert(1)"}')$$, 'check constraint');
select t.refused($$select public.update_club(t.club(), '{"logo_path": "../../other/x.png"}')$$, 'check constraint');
select t.as_user(null);
select t.eq(public.club_page('test-club', 'all') #>> '{club,description}', 'Hikes on Sundays', 'visitors can read about it');
select t.eq(public.club_page('test-club', 'all') -> 'totals', 'null'::jsonb, 'but two people are too few for totals');
select t.eq(jsonb_array_length(public.club_page('test-club', 'all') -> 'trails'), 0, 'or trails');
select t.ok(not (public.club_page('test-club', 'all') ?| array['recent', 'favorites', 'mine', 'share']), 'members'' parts are missing');
reset role;
select t.record(n, interval '2 days 3 minutes', 1) from generate_series(4, 8) n;
select t.me(4); select public.join_club('test-club', null, :'all');
select t.me(5); select public.join_club('test-club', null, :'all');
select t.me(6); select public.join_club('test-club', null, :'all');
select t.me(7); select public.join_club('test-club', null, :'all');
select t.me(8); select public.join_club('test-club', null, '{}');
select t.as_user(null);
select t.eq((public.club_page('test-club', 'all') #>> '{totals,people}')::int, 6, 'six people is enough');
select t.eq(public.club_page('test-club', 'all') #>> '{totals,gain_m}', '1300', 'rounded');
select t.ok(not (public.club_page('test-club', 'month') ? 'sharing') and public.club_page('test-club', 'month') -> 'pace' = 'null'::jsonb, 'nothing finer');
reset role;
create temp table old as select t.record(4, interval '400 days') as id;
select t.as_user(null);
select t.eq(public.club_page('test-club', 'all') -> 'totals', 'null'::jsonb, 'all time minus this year would be one person');
select t.me(5);
select t.eq((public.club_page('test-club', 'all') #>> '{totals,people}')::int, 6, 'members still get it');
reset role;
delete from public.hike_logs where id = (select id from old);
select t.as_user(null);
select t.eq(public.club_page('test-club', 'all') #>> '{trails,0,name}', 'Test Ridge', 'and a trail with three');
select t.ok(public.club_page('test-club', 'all')::text !~ 'hiker[0-9]', 'still no names');
select t.refused('select * from public.club_board(t.club())', 'permission denied');
select t.refused('select * from public.club_people(t.club())', 'permission denied');

-- Favorites come from rankings of people who share trails, 3 besides you.
reset role;
insert into public.trail_rankings (user_id, trail_id, hike_type, bucket, position, score) select t.id(n), 'aaaaaaaa-0000-4000-8000-000000000001', 'hike', 'loved', 'a0', 9 from generate_series(4, 8) n;
select t.me(4);
select t.eq((public.club_page('test-club') #>> '{favorites,0,rankers}')::int, 4, 'only sharers'' rankings count');

-- Nameless hikers count together, from three.
select t.me(5); select public.set_club_share(t.club(), '{"hikes": true, "since": "all"}');
select t.me(6); select public.set_club_share(t.club(), '{"hikes": true, "since": "all"}');
select t.eq((public.club_page('test-club', 'all') #>> '{totals,people}')::int, 4, 'two nameless are left out');
select t.me(7); select public.set_club_share(t.club(), '{"hikes": true, "since": "all"}');
select t.eq((public.club_page('test-club', 'all') #>> '{totals,people}')::int, 3, 'three, but one is you: two others is too few');
select t.me(2);
select t.eq((public.club_page('test-club', 'all') #>> '{totals,people}')::int, 6, 'three are counted');
select t.as_user(null);
select t.refused($$select public.club_page('test-club', 'decade')$$, 'no such period');
-- Named 4 and nameless 3, 5, 6 and 7 long ago, the nameless in months of their own: only 4 would show.
reset role;
create temp table ages as select t.record(4, interval '400 days') as id union all select t.record(n, make_interval(days => 400 + n * 40)) from generate_series(5, 7) n union all select t.record(3, interval '900 days');
select t.as_user(null);
select t.eq(public.club_page('test-club', 'all') -> 'totals', 'null'::jsonb, 'nameless people left out do not hide one who is not');
reset role;
delete from public.hike_logs where id in (select id from ages);

-- One nameless hiker alone in an older month: no total may differ by them.
reset role;
select t.eq((select count(distinct c.user_id)::int from apex_private.club_counted(t.club(), '-infinity', 'infinity', false) c), 3, 'but never in a week');
create temp table lone as select t.record(5, interval '70 days') as id;
select t.eq((select count(*)::int from apex_private.club_counted(t.club(), '-infinity', now() - interval '60 days', true)), 0, 'a month with one nameless hiker leaves them out');
select t.ok(exists (select 1 from public.club_hikes where log_id = (select id from lone)), 'though the hike is there');
delete from public.hike_logs where id = (select id from lone);

-- Blocking an admin is no way to stay.
select t.me(7); select public.block_user(t.id(2));
select t.me(2);
select t.ok(exists (select 1 from public.club_people(t.club()) p where p.username = 'hiker7'), 'admins see who blocked them');
select t.eq((select count(*)::int from public.club_people(t.club(), 6)), (select count(*)::int - 6 from public.club_people(t.club())), 'paging');
select t.ok(public.can_add_club_image(t.club() || '/00000000-0000-4000-8000-000000000001.jpg'), 'admins add pictures');
select t.ok(not public.can_add_club_image(t.club() || '/evil.html'), 'and only pictures');

-- ---------------- admins, removal, leaving --------------------------------
select t.me(2);
select t.refused($$select public.remove_from_club(t.club(), t.id(1))$$, 'can''t remove');
select public.remove_from_club(t.club(), t.id(7));
select t.me(7);
select t.eq(public.join_club('test-club'), 'removed', 'removed stays out');
select t.eq((select count(*)::int from public.club_shares), 0, 'and shares nothing');
select t.me(1);
select public.leave_club(t.club());
select t.me(2);
select t.eq(public.club_page('test-club') ->> 'role', 'owner', 'the admin takes over');
select t.eq((select count(*)::int from public.my_clubs()), 1, 'my clubs');
select public.delete_own_account();
reset role;
select t.eq((select count(*)::int from public.club_members where role = 'owner'), 1, 'an owner after the account is deleted');

-- ---------------- saving a hike never fails because of clubs -------------
create or replace function apex_private.sync_club_hikes(c uuid, person uuid, only_log uuid default null) returns void language plpgsql as $$ begin raise exception 'boom'; end $$;
set client_min_messages = error;
select t.me(4);
insert into public.hike_logs (user_id, trail_id, duration_seconds, recorded_path) values (auth.uid(), 'aaaaaaaa-0000-4000-8000-000000000001', 100, 'SRID=4326;LINESTRING(-83.9 34.7, -83.9 34.745)');
select t.eq((select count(*)::int from public.hike_logs), 2, 'hike saved anyway');
reset role;
select t.ok(exists (select 1 from public.club_hikes where user_id = t.id(4)), 'an old hike is in the club');
update public.hike_logs set hidden = true where user_id = t.id(4);
select t.eq((select count(*)::int from public.club_hikes where user_id = t.id(4)), 0, 'and out of it when its change cannot be followed');

-- ---------------- no total gives away another, on any date ----------------
-- Straight into the ledger, in a club of its own, so it doesn't matter what
-- day the tests run. Six people out now, one person a little earlier.
reset role;
insert into public.clubs (id, slug, name, visibility, time_zone) values ('dddddddd-0000-4000-8000-000000000001', 'sums-club', 'Sums', 'public', 'UTC');
insert into public.club_members (club_id, user_id) select 'dddddddd-0000-4000-8000-000000000001', t.id(n) from unnest(array[1, 3, 4, 5, 6, 8]) n;
insert into public.club_shares (club_id, user_id, hikes, named) select club_id, user_id, true, true from public.club_members where club_id = 'dddddddd-0000-4000-8000-000000000001';
create function t.sums(p text) returns jsonb language sql security definer as $$ select public.club_page('sums-club', p) -> 'totals' $$;
create function t.out(at timestamptz, who integer) returns void language sql security definer as $$
  insert into public.club_hikes (club_id, log_id, user_id, hiked_at, shows_at, km, gain_m) values ('dddddddd-0000-4000-8000-000000000001', gen_random_uuid(), t.id(who), at, now() - interval '1 minute', 5, 100) $$;
set session_replication_role = replica;
select t.out(now(), n) from unnest(array[1, 3, 4, 5, 6, 8]) n;
select t.as_user(null);
select t.ok((select bool_and(t.sums(p) <> 'null'::jsonb) from unnest(array['week', 'month', 'year', 'all']) p), 'six people, every total shows');
-- A moment before the later of two starts puts one person between them.
reset role;
select t.out(greatest(apex_private.club_since('UTC', 'week'), apex_private.club_since('UTC', 'month')) - interval '1 minute', 1);
select set_config('request.jwt.claim.sub', '', false);
select t.eq((select string_agg(p, ',' order by p) from unnest(array['week', 'month', 'year', 'all']) p
    where apex_private.club_since('UTC', p) < greatest(apex_private.club_since('UTC', 'week'), apex_private.club_since('UTC', 'month')) and t.sums(p) <> 'null'::jsonb), null,
  'every longer total stays empty, not only the next one');
-- The weekly chart: shown when no piece of time is about one to four people.
create function t.weeks() returns jsonb language sql security definer as $$ select public.club_page('sums-club', 'all') -> 'weeks' $$;
delete from public.club_hikes where club_id = 'dddddddd-0000-4000-8000-000000000001';
select t.out(now(), n) from unnest(array[1, 3, 4, 5, 6, 8]) n;
select t.eq(jsonb_array_length(t.weeks()), 12, 'six people out this week, the chart shows');
select t.eq(t.weeks() -> 0 -> 'gain_m', '0'::jsonb, 'a week with nobody out is a zero');
select t.out(now() - interval '200 weeks', 1);
select t.eq(t.weeks(), 'null'::jsonb, 'one person long ago could be worked out from it, so no chart');
delete from public.club_hikes where club_id = 'dddddddd-0000-4000-8000-000000000001' and hiked_at < now() - interval '1 week';
select t.out(date_trunc('week', now()) - interval '4 weeks' + interval '1 hour', 3);
select t.eq(t.weeks(), 'null'::jsonb, 'nor with one person in a week between');
-- Nameless people are never in a visitor's figures, however many there are.
delete from public.club_hikes where club_id = 'dddddddd-0000-4000-8000-000000000001' and hiked_at < now() - interval '1 week';
update public.club_shares set named = false where club_id = 'dddddddd-0000-4000-8000-000000000001' and user_id in (t.id(1), t.id(3), t.id(4));
select t.eq(t.sums('all'), 'null'::jsonb, 'three named and three nameless are too few for a visitor');
set session_replication_role = default;

-- Every club function, and who may call it.
reset role;
select t.eq((select string_agg(p.proname, ',' order by p.proname) from pg_proc p where p.pronamespace = 'public'::regnamespace
  and (p.proname like '%club%' or p.proname like '%import%' or p.proname like 'my_hik%' or p.proname = 'match_hikes')
  and has_function_privilege('anon', p.oid, 'execute')), 'club_invite,club_outing,club_page', 'open to visitors');
select t.eq((select count(*)::int from pg_proc p where p.pronamespace = 'apex_private'::regnamespace and p.proname like '%club%'
  and has_function_privilege('authenticated', p.oid, 'execute')), 0, 'private ones stay private');
