-- 500 members with 500 hikes each. Run by name: run.sh clubs_speed.sql
\o /dev/null
set session_replication_role = replica;
insert into auth.users (id) select ('00000000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid from generate_series(1, 500) n;
insert into public.profiles (id, username, display_name) select id, 'u' || right(id::text, 5), 'U' from auth.users;
insert into public.trails (id, name, region, source, path) select ('aaaaaaaa-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid, 'T' || n, 'R', 'catalog', format('SRID=4326;LINESTRING(-83.%s 34.7, -83.9 34.745)', n)::geography from generate_series(1, 2000) n;
insert into public.clubs (id, slug, name, visibility) values ('cccccccc-0000-4000-8000-000000000001', 'big', 'Big', 'public');
insert into public.club_members (club_id, user_id) select 'cccccccc-0000-4000-8000-000000000001', id from auth.users;
insert into public.club_shares (club_id, user_id, hikes, named, trails) select 'cccccccc-0000-4000-8000-000000000001', id, true, true, true from auth.users;
insert into public.club_hikes select 'cccccccc-0000-4000-8000-000000000001', gen_random_uuid(), ('00000000-0000-4000-8000-' || lpad((1 + n % 500)::text, 12, '0'))::uuid,
  ('aaaaaaaa-0000-4000-8000-' || lpad((1 + (random() * 1999)::int)::text, 12, '0'))::uuid, now() - random() * interval '7 years', now() - interval '1 day', 8, 400 from generate_series(1, 250000) n;
insert into public.hike_logs (id, user_id, trail_id, duration_seconds, created_at) select log_id, user_id, trail_id, 1, hiked_at from public.club_hikes;
set session_replication_role = default;
analyze;
\o
select pg_size_pretty(pg_total_relation_size('public.club_hikes')) as ledger;
\timing on
select t.as_user('00000000-0000-4000-8000-000000000001');
\o /dev/null
\echo page all; month; board all; visitor all
select public.club_page('big', 'all');
select public.club_page('big', 'month');
select * from public.club_board('cccccccc-0000-4000-8000-000000000001', 'all', 'trails');
select t.as_user(null);
select public.club_page('big', 'all');
