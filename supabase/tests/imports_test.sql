-- Hikes brought in from files: private, never counted twice, never public.
\i club_kit.sql
insert into public.trails (id, name, region, distance_km, elevation_gain_m, source, path, trailhead, owner_id) values
  ('aaaaaaaa-0000-4000-8000-000000000001', 'Kettle Park Trail', 'Somewhere, GA', 5, 300, 'catalog', 'SRID=4326;LINESTRING(-83.9 34.7, -83.9 34.745)', 'SRID=4326;POINT(-83.9 34.7)', null),
  ('aaaaaaaa-0000-4000-8000-000000000002', 'Secret Spot', 'Somewhere, GA', 5, 300, 'user', 'SRID=4326;LINESTRING(-84.9 34.7, -84.9 34.745)', 'SRID=4326;POINT(-84.9 34.7)', t.id(3));
create function t.row(n integer, extra jsonb default '{}') returns jsonb language sql immutable as $$
  select jsonb_build_object('fingerprint', encode(sha256(('f' || n)::bytea), 'hex'), 'provider', 'garmin', 'kind', 'hike', 'title', 'Morning hike', 'hiked_on', '2026-10-0' || n, 'distance_m', 6000 + 2000 * n, 'gain_m', 200) || extra $$;
create function t.save(variadic r jsonb[]) returns text language sql as $$ select string_agg(x ->> 'status', ',') from jsonb_array_elements(public.save_imports(to_jsonb(r))) x $$;
select t.me(4);
select t.eq(t.save(t.row(1), t.row(1)), 'added,already', 'the same file twice in one go');
select t.eq(t.save(t.row(1)), 'already', 'and again later');
select t.eq(t.save(t.row(2, '{"hiked_on": "2026-10-01", "distance_m": 8100, "provider": "strava"}')), 'like', 'the same hike from another app is pointed out');
select t.eq((select count(*)::int from public.hike_imports), 1, 'and not saved');
select t.eq(t.save(t.row(2, '{"hiked_on": "2026-10-01", "distance_m": 8100, "provider": "strava", "keep_both": true}')), 'added', 'unless they want both');
select t.eq(t.save(t.row(3, '{"distance_m": "far"}'), t.row(4), t.row(5, '{"fingerprint": "x"}'), t.row(6, '{"provider": "evil"}'), t.row(7, '{"hiked_on": "2126-10-01"}'), t.row(8, '{"distance_m": "NaN"}')), 'invalid,added,invalid,invalid,invalid,invalid', 'a bad row never stops the rest');
select t.eq(t.save(t.row(9, '{"kind": "plan", "hiked_on": "2026-10-09"}')), 'added', 'a planned route');
select t.ok((select hiked_on is null from public.hike_imports where kind = 'plan'), 'never has a day it happened');
select t.refused($$select public.save_imports((select jsonb_agg(t.row(1)) from generate_series(1, 51)))$$, '50 hikes at a time');
select t.refused($$insert into public.hike_imports (user_id, fingerprint, provider, kind, title, distance_m) values (t.id(4), repeat('a', 64), 'garmin', 'hike', 'x', 5000)$$, 'permission denied');
select t.refused($$update public.hike_imports set title = 'x'$$, 'permission denied');
-- Text is text, and a stranger's trail is never attached.
select t.eq(t.save(t.row(5, jsonb_build_object('title', E'<img src=x>\n\u202e =HYPERLINK', 'trail_id', 'aaaaaaaa-0000-4000-8000-000000000002'))), 'added', 'odd title');
select t.ok((select title = '<img src=x> =HYPERLINK' and trail_id is null from public.hike_imports where hiked_on = '2026-10-05'), 'kept as plain text, on one line');
-- What was saved is only the summary.
reset role;
select t.eq((select string_agg(column_name, ',' order by ordinal_position) from information_schema.columns where table_schema = 'public' and table_name = 'hike_imports'), 'id,user_id,fingerprint,provider,kind,title,hiked_on,distance_m,gain_m,trail_id,log_id,created_at', 'no place for a track, a time or a start');
select t.eq((select count(*)::int from public.hike_logs) + (select count(*)::int from public.posts) + (select count(*)::int from public.trail_rankings), 0, 'nothing reached logs, posts or rankings');
-- Nobody else, the club's owner included.
select t.join(t.club(), 4);
select t.me(1);
select t.eq((select count(*)::int from public.hike_imports), 0, 'an owner sees no member''s imports');
select t.eq(public.delete_imports((select id from (values ('aaaaaaaa-0000-4000-8000-000000000001'::uuid)) x(id))), 0, 'nor deletes one');
select t.eq(jsonb_array_length(public.my_club_data() -> 'imports'), 0, 'nor downloads one');
select t.eq((public.club_home(current_setting('t.slug')) #>> '{sums,all,hikes}')::int, 0, 'and it isn''t a club hike');
-- Editing and history.
select t.me(4);
select set_config('t.one', (select id::text from public.hike_imports where hiked_on = '2026-10-04'), false);
select public.change_import(current_setting('t.one')::uuid, '{"title": "Kettle loop", "trail_id": "aaaaaaaa-0000-4000-8000-000000000001"}');
select t.eq((select count(*)::int from public.my_history()), 4, 'each once, and no plans');
select t.eq((select string_agg(distinct source, ',') from public.my_history()), 'import', 'called imports');
select t.eq((select trail_id from public.my_history() where title = 'Kettle loop'), 'aaaaaaaa-0000-4000-8000-000000000001'::uuid, 'with the trail they picked');
select t.me(5);
select t.refused($$select public.change_import(current_setting('t.one')::uuid, '{"title": "Mine"}')$$, 'one of your imports');
select t.refused($$select public.rank_import(current_setting('t.one')::uuid, gen_random_uuid(), '2026-10-04 16:00Z')$$, 'one of your hikes');
-- Ranking one makes one hike, not two, and posts nothing.
select t.me(4);
select t.refused($$select public.rank_import((select id from public.hike_imports where trail_id is null and kind = 'hike' limit 1), gen_random_uuid(), now())$$, 'Pick its trail first');
select t.refused($$select public.rank_import(current_setting('t.one')::uuid, gen_random_uuid(), '2026-10-09 16:00Z')$$, 'day doesn''t match');
select t.eq(public.rank_import(current_setting('t.one')::uuid, 'ffffffff-0000-4000-8000-000000000001', '2026-10-04 16:00Z'), 'ffffffff-0000-4000-8000-000000000001'::uuid, 'logged');
select t.eq(public.rank_import(current_setting('t.one')::uuid, 'ffffffff-0000-4000-8000-000000000009', '2026-10-04 16:00Z'), 'ffffffff-0000-4000-8000-000000000001'::uuid, 'a second try gives the same hike');
select t.eq((select count(*)::int from public.hike_logs where user_id = auth.uid()), 1, 'one hike');
select t.ok((select recorded_path is null and notes is null from public.hike_logs where id = 'ffffffff-0000-4000-8000-000000000001'), 'nothing made up about it');
select t.eq((select count(*)::int from public.posts where id = 'ffffffff-0000-4000-8000-000000000001'), 0, 'not on the feed');
select t.eq((select count(*)::int from public.my_history() where hiked_on = '2026-10-04'), 1, 'still one hike that day');
select t.eq(t.save(t.row(6, '{"hiked_on": "2026-10-04", "distance_m": 14050}')), 'like', 'a recording in Apex counts as the same hike');
-- What a ranked import reaches, with one from today, for someone with a group,
-- a school and a follower who just recorded a smaller climb. A recorded hike
-- the same size goes in last, to show these checks would notice.
reset role;
insert into public.follows (follower_id, followee_id) values (t.id(1), t.id(4)), (t.id(4), t.id(1)) on conflict do nothing;
insert into public.groups (id, name, owner_id, code, time_zone) values ('eeeeeeee-0000-4000-8000-000000000009', 'Casual', t.id(1), 'CASUAL', 'UTC');
insert into public.group_members (group_id, user_id) select 'eeeeeeee-0000-4000-8000-000000000009', t.id(u) from unnest(array[1, 4]) u on conflict do nothing;
insert into public.hike_logs (user_id, trail_id, duration_seconds, distance_km, elevation_gain_m, recorded_path, created_at)
  values (t.id(1), 'aaaaaaaa-0000-4000-8000-000000000001', 3600, 5, 50, 'SRID=4326;LINESTRING(-78 38, -78.01 38.01)', now());
insert into public.organizations (id, name, kind) values ('dddddddd-0000-4000-8000-000000000009', 'Made-up College', 'school');
insert into public.organization_members (organization_id, user_id, domain) select 'dddddddd-0000-4000-8000-000000000009', t.id(u), 'college.test' from unnest(array[1, 4]) u;
create function t.reach() returns text language sql security definer as $$
  select coalesce((select sum(gain_m) from public.group_hikes('eeeeeeee-0000-4000-8000-000000000009', now() - interval '8 days', 'infinity') where user_id = t.id(4)), 0)
    || '/' || (select count(*) from public.notifications n where n.actor_id = t.id(4) and n.kind = 'passed')
    || '/' || (select count(*) from public.posts where user_id = t.id(4)) $$;
grant execute on function t.reach() to authenticated;
select t.eq(t.reach(), '0/0/0', 'nothing to begin with');
select t.me(4);
select t.eq(t.save(t.row(7, jsonb_build_object('hiked_on', (now() at time zone 'UTC')::date, 'distance_m', 21000, 'gain_m', 900, 'trail_id', 'aaaaaaaa-0000-4000-8000-000000000001'))), 'added', 'one from today');
select public.rank_import((select id from public.hike_imports where distance_m = 21000), 'ffffffff-0000-4000-8000-000000000007', now());
select t.eq((select elevation_gain_m from public.hike_logs where id = 'ffffffff-0000-4000-8000-000000000007'), 900, 'its climb is on your own log');
select t.eq(t.reach(), '0/0/0', 'but on no board, in no notice and in no post');
select t.ok(not exists (select 1 from public.friend_board('week') where user_id = auth.uid() and gain_m > 0), 'nor on the friends board');
select t.ok(not exists (select 1 from public.organization_board('dddddddd-0000-4000-8000-000000000009', 'week') where user_id = auth.uid() and gain_m > 0), 'nor the school''s');
insert into public.trail_rankings (user_id, trail_id, hike_type, bucket, score, position) values (auth.uid(), 'aaaaaaaa-0000-4000-8000-000000000001', 'hike', 'loved', 9.1, 'a0');
select t.me(1);
select t.ok(not exists (select 1 from public.friend_board('week') where user_id = t.id(4) and gain_m > 0), 'as a follower sees it too');
select t.eq((select count(*)::int from public.hike_logs_api where user_id = t.id(4)), 0, 'a follower can''t read the hike: no day, distance or climb');
select t.eq((select count(*)::int from public.hike_imports), 0, 'nor the import');
select t.eq((select string_agg(trail_id::text, ',') from public.person_rankings(t.id(4))), 'aaaaaaaa-0000-4000-8000-000000000001', 'only where the trail sits in the ranking');
reset role;
insert into public.hike_logs (user_id, trail_id, duration_seconds, distance_km, elevation_gain_m, recorded_path, created_at)
  values (t.id(4), 'aaaaaaaa-0000-4000-8000-000000000001', 3600, 9, 900, 'SRID=4326;LINESTRING(-78 38, -78.01 38.01)', now());
select t.eq(t.reach(), '450/1/0', 'a recorded one does reach the board (one hike''s climb is capped), and says who was passed');
select t.me(4);
select t.eq((select gain_m::int from public.organization_board('dddddddd-0000-4000-8000-000000000009', 'week') where user_id = auth.uid()), 450, 'and the school''s');
reset role;
delete from public.hike_logs where recorded_path is not null;
select t.me(4);
select public.delete_imports((select id from public.hike_imports where distance_m = 21000));
-- Off: no more in, but still theirs to read, take and delete.
reset role;
update apex_private.features set enabled = false;
select t.me(4);
select t.refused($$select t.save(t.row(8))$$, 'switched off');
select t.ok(jsonb_array_length(public.my_club_data() -> 'imports') = 5, 'download still works');
select t.eq(public.delete_imports(current_setting('t.one')::uuid), 1, 'deletes one');
select t.eq(public.delete_imports(), 4, 'deletes the rest');
reset role;
select t.eq((select count(*)::int from public.hike_imports), 0, 'gone');
