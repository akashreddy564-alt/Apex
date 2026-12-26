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

-- ^ the same people and trails as clubs_test.sql
create function t.club() returns uuid language sql security definer as $$ select id from public.clubs where slug = 'walks' $$;
create function t.outing(what text) returns uuid language sql security definer as $$ select id from public.club_outings where title = what $$;
create function t.code(what text) returns text language sql security definer as $$ select i.code from public.club_outings o join public.club_invites i on i.id = o.invite_id where o.title = what $$;
create function t.rows(who integer) returns text language sql security definer as $$
  select coalesce(string_agg(case when log_id is null then 'confirmed' else 'measured' end || ':' || (km > 0)::text, ',' order by log_id is null), 'none') from public.club_hikes where user_id = t.id(who) $$;
create function t.today() returns date language sql as $$ select (now() at time zone 'America/New_York')::date $$;
create function t.close(what text, ago integer, extra jsonb default '{}') returns text language sql as $$
  select public.create_club_outing(t.club(), jsonb_build_object('title', what, 'hiked_on', t.today() - ago, 'trail_id', 'aaaaaaaa-0000-4000-8000-000000000001', 'km', 12.94, 'gain_m', 500) || extra) $$;
-- Someone's own hike at 3 in the afternoon, so the day is never in doubt.
create function t.hike_on(who integer, ago integer) returns uuid language sql security definer as $$
  insert into public.hike_logs (user_id, trail_id, duration_seconds, recorded_path, elevation_gain_m, created_at)
  values (t.id(who), 'aaaaaaaa-0000-4000-8000-000000000001', 4000, 'SRID=4326;LINESTRING(-83.9 34.7, -83.9 34.745)', 200, ((t.today() - ago) + time '15:00') at time zone 'America/New_York') returning id $$;
create function t.names() returns text language sql as $$ select string_agg(n ->> 'username', ',' order by n ->> 'username') from jsonb_array_elements(public.club_outing(t.code('Ridge Day')) -> 'names') n $$;
\set quiet '{"hikes": true, "named": false, "since": "now"}'

select t.me(1);
select public.create_club('walks', 'The Walks', 'Somewhere', 'America/New_York');
reset role;
update public.clubs set joining = 'invite';
insert into public.club_members (club_id, user_id, role) select t.club(), t.id(n), case n when 2 then 'admin' else 'member' end from generate_series(2, 5) n;
select t.me(1); select public.set_club_share(t.club(), :'all');
select t.me(2); select public.set_club_share(t.club(), :'all');
select t.me(3); select public.set_club_share(t.club(), '{"hikes": true, "named": true, "trails": true, "since": "now"}');
select t.me(4); select public.set_club_share(t.club(), :'quiet');
select t.me(5); select public.set_club_share(t.club(), '{}');

-- ---------------- only leaders close a hike -----------------------------
select t.me(3);
select t.refused($$select t.close('Mine', 3)$$, 'only the club');
select t.me(9);
select t.refused($$select t.close('Mine', 3)$$, 'only the club');
select t.refused($$select public.club_outings_list(t.club())$$, 'only the club');
select t.refused('select * from public.club_outings', 'permission denied');
select t.refused('select * from public.club_outing_people', 'permission denied');
select t.refused('select apex_private.sync_club_confirmed(null, null)', 'permission denied');
select t.as_user(null);
select t.refused($$select t.close('Mine', 3)$$, 'permission denied');
select t.refused($$select public.confirm_outing(null, true)$$, 'permission denied');

select t.me(2);
select t.refused($$select t.close('Tomorrow', -1)$$, 'once it');
select t.refused($$select t.close('x', 3)$$, 'name');
select t.refused($$select t.close('Too far', 3, '{"km": 5000}')$$, 'distance');
select t.refused($$select t.close('Too high', 3, '{"gain_m": 9000}')$$, 'climb');
select t.refused($$select t.close('No day', 3, '{"hiked_on": null}')$$, 'day');
select t.ok(t.close('Ridge Day', 3, '{"went": true}') ~ '^[A-HJ-NP-Z2-9]{10}$', 'closed, with a code');
select t.eq((select count(*)::int from public.club_invites_list(t.club())), 0, 'its link is not among the invite links');
select t.eq(t.rows(2), 'confirmed:false', 'the leader who went counts once, without a distance');

-- ---------------- from a leader's own hike -------------------------------
reset role;
insert into public.trails (id, name, region, distance_km, source, owner_id) values ('aaaaaaaa-0000-4000-8000-00000000000a', 'My secret spot', '', 5, 'user', t.id(1));
create temp table own as select t.hike_on(1, 40) as id;
update public.hike_logs set trail_id = 'aaaaaaaa-0000-4000-8000-00000000000a' where id = (select id from own);
create temp table typed as with x as (insert into public.hike_logs (user_id, trail_id, duration_seconds, distance_km, created_at) values (t.id(1), 'aaaaaaaa-0000-4000-8000-000000000001', 1, 900, now() - interval '9 days') returning id) select id from x;
grant select on own, typed to public;
select t.me(2);
select t.refused($$select t.close('Not mine', 3, jsonb_build_object('log_id', (select id from own)))$$, 'measured');
select t.me(1);
select t.refused($$select t.close('Typed', 3, jsonb_build_object('log_id', (select id from typed)))$$, 'measured');
select t.close('Old Loop', 0, jsonb_build_object('log_id', (select id from own), 'km', 77));
select t.ok((public.club_outings_list(t.club()) -> 'list') @> jsonb_build_array(jsonb_build_object('title', 'Old Loop', 'measured', true, 'km', 5.0, 'hiked_on', t.today() - 40, 'trail', null)), 'day and distance come from the hike, not the page');
select t.ok(public.club_outings_list(t.club())::text not like '%secret%', 'and a private trail stays private');
select t.eq(t.rows(1), 'measured:true', 'the leader''s own hike is what counts');

-- ---------------- the link, signed out and in ---------------------------
select t.as_user(null);
select t.eq(public.club_outing(t.code('Ridge Day')) ->> 'title', 'Ridge Day', 'opens without an account');
select t.ok(not (public.club_outing(t.code('Ridge Day')) ?| array['came', 'names', 'there']), 'and says nothing about people');
select t.ok(public.club_outing('AAAAAAAAAA') is null, 'a made-up code opens nothing');
select t.me(6);
select t.refused($$select public.confirm_outing(t.outing('Ridge Day'), true)$$, 'join the club');
select t.eq(public.join_club('walks', t.code('Ridge Day'), :'all'), 'joined', 'the link lets a newcomer in');
select public.confirm_outing(t.outing('Ridge Day'), true);
select public.confirm_outing(t.outing('Ridge Day'), true);
select t.eq(t.rows(6), 'confirmed:false', 'twice is once');
select t.eq((public.club_page('walks', 'all') #>> '{mine,hikes}')::int, 1, 'and it counts, though they joined after it');
select t.eq((select count(*)::int from public.my_hikes() where source = 'confirmed' and km is null and platform = 'The Walks' and name = 'Ridge Day'), 1, 'it is in their own history');
select t.eq(public.my_hiking_summary() ->> 'hikes', '1', 'once');
select t.eq((public.my_hiking_summary() ->> 'km')::numeric, 0::numeric, 'with no made-up distance');
select t.eq((select count(*)::int from public.hike_logs_api), 0, 'and phones see nothing new');
select t.ok(not exists (select 1 from public.club_board(t.club(), 'all', 'gain_m') where is_me) and not exists (select 1 from public.club_board(t.club(), 'all', 'km') where is_me), 'no place on climb or distance');
select t.eq((select hikes from public.club_board(t.club(), 'all', 'hikes') where is_me), 1, 'one on hikes');
select t.eq((select trails from public.club_board(t.club(), 'all', 'trails') where is_me), 1, 'one on trails');

-- ---------------- measured beats confirmed, in every order ----------------
select t.me(3); select public.confirm_outing(t.outing('Ridge Day'), true);
select t.eq(t.rows(3), 'confirmed:false', 'an older hike they confirm still counts');
select public.set_club_share(t.club(), :'all');
reset role; create temp table mine3 as select t.hike_on(3, 3) as id;
select t.eq(t.rows(3), 'measured:true', 'their own recording takes its place');
select t.me(3);
select t.eq((select string_agg(source, ',') from public.my_hikes()), 'recorded', 'in their history too');
select t.ok((public.club_outing(t.code('Ridge Day')) ->> 'own_hike')::boolean, 'and the page says so');
select t.eq((select hikes from public.club_board(t.club(), 'all', 'hikes') where is_me), 1, 'one hike, not two');
reset role; delete from public.hike_logs where id = (select id from mine3);
select t.eq(t.rows(3), 'confirmed:false', 'deleted: the confirmation counts again');
create temp table mine3b as select t.hike_on(3, 3) as id; grant select on mine3b to public;
select t.me(3);
select public.keep_hike_from_clubs((select id from mine3b), true);
select t.eq(t.rows(3), 'confirmed:false', 'kept out of clubs: same');
select public.keep_hike_from_clubs((select id from mine3b), false);
select t.eq(t.rows(3), 'measured:true', 'and back');
-- Recorded first, confirmed after; and a hike on another day changes nothing.
reset role; select t.hike_on(6, 5);
select t.eq(t.rows(6), 'measured:true,confirmed:false', 'another day is another hike');
-- An import counts as measured only where imports are shared.
select t.me(4); select public.confirm_outing(t.outing('Ridge Day'), true);
select t.eq(t.import(4, 9, now() - ((t.today() - 3) + time '15:00') at time zone 'America/New_York'), 'added', 'import');
select t.eq(t.rows(4), 'confirmed:false', 'imports not shared: the confirmation counts');
select public.set_club_imports(t.club(), true);
select t.eq(t.rows(4), 'measured:true', 'shared: the import does');
select public.undo_import('bbbbbbbb-0000-4000-8000-000000000004');
select t.eq(t.rows(4), 'confirmed:false', 'undone: back to the confirmation');

-- ---------------- names --------------------------------------------------
select t.me(5); select public.confirm_outing(t.outing('Ridge Day'), true);
select t.eq(t.rows(5), 'none', 'sharing nothing: not in the totals');
select t.eq((public.club_outing(t.code('Ridge Day')) ->> 'came')::int, 5, 'five came');
select t.eq(t.names(), 'hiker2,hiker3,hiker6', 'only people who share their name are named');
reset role; insert into public.blocks (blocker_id, blocked_id) values (t.id(3), t.id(6));
select t.me(6); select t.eq(t.names(), 'hiker2,hiker6', 'not someone who blocked you');
select t.eq((public.club_outings_list(t.club()) #>> '{list,0,came}')::int, 5, 'the number stays');
reset role; update public.club_shares set trails = false where user_id = t.id(2);
select t.me(6); select t.eq(t.names(), 'hiker6', 'nor someone who doesn''t share trails');
reset role; update public.club_shares set trails = true where user_id = t.id(2); select t.me(6);
select t.ok(not ((public.club_outings_list(t.club()) #> '{list,0}') ? 'code'), 'members get no codes');
select t.me(2);
select t.ok((public.club_outings_list(t.club()) #> '{list,0}') ? 'code', 'admins do');
select t.eq(public.club_outings_list(t.club()) - 'list', '{"outings": 2, "times": 6, "km": 17.9}'::jsonb, 'two hikes, six times, each route once');
select t.eq((public.club_outings_list(t.club(), 'week') ->> 'outings')::int <= 1, true, 'by period');
select t.refused($$select public.club_outings_list(t.club(), 'x')$$, 'no such period');
-- Visitors to a public club hear nothing of single hikes.
select public.update_club(t.club(), '{"visibility": "public"}');
select t.as_user(null);
select t.ok(public.club_page('walks', 'all')::text not like '%Ridge Day%', 'nothing on the public page');

-- ---------------- confirmations don't hide one person's distance ----------
-- A club of its own. Everyone out on one day, one of them with a recording.
reset role;
insert into public.clubs (id, slug, name, visibility, time_zone) values ('dddddddd-0000-4000-8000-000000000002', 'sums', 'Sums', 'public', 'UTC');
insert into public.club_members (club_id, user_id) select 'dddddddd-0000-4000-8000-000000000002', t.id(n) from generate_series(1, 7) n;
insert into public.club_shares (club_id, user_id, hikes, named) select club_id, user_id, true, true from public.club_members where club_id = 'dddddddd-0000-4000-8000-000000000002';
insert into public.club_invites (id, club_id, code, outing) values ('dddddddd-0000-4000-8000-000000000003', 'dddddddd-0000-4000-8000-000000000002', 'SUMSSUMS22', true);
insert into public.club_outings (id, club_id, invite_id, title, hiked_on) values ('dddddddd-0000-4000-8000-000000000004', 'dddddddd-0000-4000-8000-000000000002', 'dddddddd-0000-4000-8000-000000000003', 'Sums', current_date);
create function t.ledger(who integer, measured boolean) returns void language sql security definer set session_replication_role = replica as $$
  insert into public.club_hikes (club_id, log_id, outing_id, user_id, hiked_at, shows_at, km, gain_m)
  values ('dddddddd-0000-4000-8000-000000000002', case when measured then gen_random_uuid() end, case when not measured then 'dddddddd-0000-4000-8000-000000000004'::uuid end,
    t.id(who), now(), now() - interval '1 minute', case when measured then 7.77 else 0 end, case when measured then 321 else 0 end) $$;
select t.ledger(1, true); select t.ledger(n, false) from generate_series(2, 5) n;
select t.as_user(null);
select t.eq(public.club_page('sums', 'month') -> 'totals', 'null'::jsonb, 'four confirmed and one measured: a visitor would read one person''s distance');
select t.eq(public.club_page('sums', 'month') -> 'weeks', 'null'::jsonb, 'and in the weekly chart');
reset role; delete from public.club_hikes where club_id = 'dddddddd-0000-4000-8000-000000000002';
select t.ledger(n, true) from generate_series(1, 5) n; select t.ledger(6, false);
select t.as_user(null);
select t.eq((public.club_page('sums', 'month') #>> '{totals,people}')::int, 5, 'five measured show, and only they count');
reset role; delete from public.club_hikes where club_id = 'dddddddd-0000-4000-8000-000000000002';
update public.club_shares set named = false where club_id = 'dddddddd-0000-4000-8000-000000000002' and user_id <> t.id(7);
select t.ledger(1, true); select t.ledger(n, false) from generate_series(2, 3) n;
select t.me(7);
select t.eq((public.club_page('sums', 'month') #>> '{totals,km}')::numeric, 0::numeric, 'two nameless confirmed and one measured: a member would read that one''s');
reset role; select t.ledger(n, true) from generate_series(4, 5) n;
select t.me(7);
select t.eq((public.club_page('sums', 'month') #>> '{totals,km}')::numeric, 23.31, 'three nameless measured count');
reset role; delete from public.clubs where slug = 'sums';

-- ---------------- closing, taking back, leaving ---------------------------
select t.me(3);
select t.refused($$select public.set_outing_open(t.outing('Ridge Day'), false)$$, 'only the club');
select t.refused($$select public.delete_club_outing(t.outing('Ridge Day'))$$, 'only the club');
select t.me(2); select public.set_outing_open(t.outing('Ridge Day'), false);
select t.as_user(null); select t.ok(public.club_outing(t.code('Ridge Day')) is null, 'closed: the link opens nothing');
select t.me(7); select t.eq(public.join_club('walks', t.code('Ridge Day'), :'all'), 'bad_invite', 'and lets nobody in');
select t.me(1); select t.refused($$select public.confirm_outing(t.outing('Ridge Day'), true)$$, 'closed');
select t.eq(public.club_outing(t.code('Ridge Day')) ->> 'open', 'false', 'members still see it');
select t.me(6); select public.confirm_outing(t.outing('Ridge Day'), false);
select t.eq(t.rows(6), 'measured:true', 'taken back, also when closed');
select t.refused($$select public.confirm_outing(t.outing('Ridge Day'), true)$$, 'closed');
select t.me(2); select public.set_outing_open(t.outing('Ridge Day'), true);
select t.me(6); select public.confirm_outing(t.outing('Ridge Day'), true);
select public.leave_club(t.club());
select t.eq(t.rows(6), 'none', 'left: out of the club');
select t.eq((select count(*)::int from public.my_hikes() where source = 'confirmed'), 1, 'still in their own history');
select t.me(2); select t.eq((public.club_outing(t.code('Ridge Day')) ->> 'came')::int, 4, 'and the club no longer counts them');
-- A removed person can't come back through a hike's link.
select public.remove_from_club(t.club(), t.id(5));
select t.me(5); select t.eq(public.join_club('walks', t.code('Ridge Day'), :'all'), 'removed', 'removed stays removed');
reset role;
select t.eq(t.rows(3), 'measured:true', 'hiker 3 has both a recording and a confirmation');
delete from auth.users where id = t.id(3);
select t.eq(t.rows(3), 'none', 'their account goes, with both');
delete from auth.users where id = t.id(4);
select t.eq((select count(*)::int from public.club_outing_people where user_id = t.id(4)), 0, 'an account takes its confirmations with it');
select t.me(2); select public.delete_club_outing(t.outing('Ridge Day'));
reset role;
select t.eq((select count(*)::int from public.club_hikes where outing_id is not null), 0, 'deleted: nothing left in the ledger');
select t.eq((select count(*)::int from public.club_invites), 1, 'nor its link');
delete from public.clubs;
select t.eq((select count(*)::int from public.club_outings), 0, 'a deleted club takes its hikes');
select t.ok(not exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname ~ 'outing' and p.proname <> 'club_outing' and has_function_privilege('anon', p.oid, 'execute')), 'visitors can only open a link');
