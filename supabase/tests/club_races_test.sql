-- Two people at the same moment. The first holds its change open while the
-- second asks, then finishes; the second must see what happened.
\i club_kit.sql
create extension if not exists dblink;
select t.join(t.club(), 2, 'admin'), t.join(t.club(), 3, 'admin'), t.join(t.club(), 4, 'leader'), t.join(t.club(), 5);
create table t.keep (k text, v text);
insert into t.keep values ('club', t.club()::text), ('slug', current_setting('t.slug'));
grant select on t.keep to public;
create function t.open(c text, n integer) returns void language plpgsql as $$
begin
  perform dblink_connect(c, format('host=%s port=%s dbname=%s user=postgres', split_part(current_setting('unix_socket_directories'), ',', 1), current_setting('port'), current_database()));
  perform dblink_exec(c, 'begin');
  perform * from dblink(c, format('select set_config(''t.slug'', %L, false), t.me(%s)::text', current_setting('t.slug'), n)) x(a text, b text);
end $$;
-- Runs a, then b while a is still open; a commits; answers what b said.
create function t.race(n1 integer, a text, n2 integer, b text) returns text language plpgsql as $$
declare said text; begin
  perform t.open('one', n1); perform t.open('two', n2);
  perform * from dblink('one', 'select (' || a || ')::text') x(v text);
  perform dblink_send_query('two', 'select (' || b || ')::text');
  perform pg_sleep(0.3);
  perform dblink_exec('one', 'commit');
  begin select v into said from dblink_get_result('two') x(v text); said := 'done:' || coalesce(said, '');
  exception when others then said := sqlerrm; end;
  perform dblink_disconnect('one');
  if said like 'done:%' then perform * from dblink_get_result('two') x(v text); perform dblink_exec('two', 'commit'); end if;
  perform dblink_disconnect('two');
  return said; end $$;
insert into public.club_people (club_id, user_id, state) values (t.club(), t.id(9), 'pending');

-- Two admins answer one request.
select t.ok(t.race(2, 'public.answer_club_request(t.club(), t.id(9), false)', 3, 'public.answer_club_request(t.club(), t.id(9), true)') like '%already answered%', 'the second admin is told');
select t.eq((select state from public.club_people where club_id = t.club() and user_id = t.id(9)), 'rejected', 'and changes nothing');
-- A leader saves a route while being removed.
select t.ok(t.race(1, 'public.remove_from_club(t.club(), t.id(4))', 4, $$public.save_club_route(t.club(), '{"name": "Last one", "distance_m": 5000}')$$) like '%Nothing here%', 'removal wins');
select t.eq((select count(*)::int from public.club_routes), 0, 'and nothing slipped in');
-- The owner hands over and removes the same person at once.
insert into public.club_offers (club_id, to_user) values (t.club(), t.id(5));
select t.ok(t.race(5, 'public.answer_club_offer(t.club(), true)', 1, 'public.remove_from_club(t.club(), t.id(5))') ~ 'owner can do that', 'the new owner can''t be removed by the old');
select t.eq((select count(*)::int from public.club_people where club_id = t.club() and role = 'owner'), 1, 'one owner');
-- And the other way round.
insert into public.club_offers (club_id, to_user) values (t.club(), t.id(3));
select t.ok(t.race(5, 'public.remove_from_club(t.club(), t.id(3))', 3, 'public.answer_club_offer(t.club(), true)') like '%Nothing here%', 'nobody takes over a club they were just removed from');
select t.eq((select user_id from public.club_people where club_id = t.club() and role = 'owner'), t.id(5), 'the owner stands');
-- Two devices answer one hike; two leaders close one hike.
insert into public.club_routes (id, club_id, status, name, distance_m, gain_m, made_from) values ('aaaaaaaa-0000-4000-8000-000000000001', t.club(), 'shared', 'Loop', 5000, 100, 'typed');
insert into public.club_hikes (id, club_id, status, version, title, hike_on, route_id, route_revision, route_name, area, shape, distance_m, gain_m, terrain, warnings, led_by)
values ('bbbbbbbb-0000-4000-8000-000000000001', t.club(), 'published', 1, 'Loop', current_date - 1, 'aaaaaaaa-0000-4000-8000-000000000001', 1, 'Loop', '', 'loop', 5000, 100, '{}', '', t.id(5));
select t.ok(t.race(5, $$public.close_club_hike('bbbbbbbb-0000-4000-8000-000000000001', 1, '{"as_planned": true}')$$, 2, $$public.cancel_club_hike('bbbbbbbb-0000-4000-8000-000000000001', 1)$$) like '%changed since%', 'two leaders: the second is told');
select t.eq((select status || version from public.club_hikes), 'closed2', 'one change');
select t.ok(t.race(2, $$public.answer_club_hike('bbbbbbbb-0000-4000-8000-000000000001', null, '{"attended": "full", "again": "yes"}')$$, 2, $$public.answer_club_hike('bbbbbbbb-0000-4000-8000-000000000001', null, '{"attended": "skipped"}')$$) like '%already answered%', 'two devices: the second is told');
select t.eq((select attended from public.club_answers), 'full', 'one answer');
-- The same import from two tabs.
select t.ok(t.race(6, $$public.save_imports(jsonb_build_array(jsonb_build_object('fingerprint', repeat('a', 64), 'provider', 'garmin', 'kind', 'hike', 'title', 'A', 'hiked_on', '2026-10-01', 'distance_m', 5000)))$$, 6, $$public.save_imports(jsonb_build_array(jsonb_build_object('fingerprint', repeat('a', 64), 'provider', 'garmin', 'kind', 'hike', 'title', 'A', 'hiked_on', '2026-10-01', 'distance_m', 5000)))$$) like 'done:%already%', 'two tabs: once');
select t.eq((select count(*)::int from public.hike_imports), 1, 'one hike');
-- A link turned off while someone uses it.
insert into public.club_invites (id, club_id, digest, expires_at) values ('cccccccc-0000-4000-8000-000000000001', t.club(), extensions.digest(repeat('b', 32), 'sha256'), now() + interval '5 days');
select t.ok(t.race(5, $$public.revoke_club_invite(t.club(), 'cccccccc-0000-4000-8000-000000000001')$$, 11, $$public.ask_to_join(repeat('b', 32))$$) like 'done:%revoked%', 'turned off means off');
-- The owner's account goes while they're handing it over.
insert into public.club_offers (club_id, to_user) values (t.club(), t.id(2));
select t.ok(t.race(5, 'public.delete_own_account()', 2, 'public.answer_club_offer(t.club(), true)') not like 'done:%', 'too late to take it');
select t.eq((select status from public.clubs where id = t.club()), 'archived', 'closed, with nobody put in charge');
select t.eq((select count(*)::int from public.club_people where club_id = t.club() and role = 'owner'), 0, 'no owner');
