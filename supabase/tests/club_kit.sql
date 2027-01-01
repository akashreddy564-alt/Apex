-- Shared by the club tests. 1 owner, 2 admin, 3 leader, 4-12 members,
-- 20 outsider, 21 owner of another club, 22 its leader. All invented.
\o /dev/null
select t.person(n, 'hiker' || n) from generate_series(1, 30) n;
create function t.id(n integer) returns uuid language sql immutable as $$ select ('00000000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid $$;
create function t.me(n integer) returns void language sql as $$ select t.as_user(t.id(n)) $$;
update apex_private.features set enabled = true where name = 'clubs';
update apex_private.rate_limits set max_count = 100000 where action like 'club%' or action = 'import_save';
create function t.join(c uuid, n integer, r text default 'member') returns void language sql security definer as $$
  insert into public.club_people (club_id, user_id, state, role, decided_at) values (c, t.id(n), 'approved', r, now()) $$;
select t.me(1);
select set_config('t.slug', public.create_club('Lantern Hill Walkers', 'Somewhere, GA', 'America/New_York'), false);
select t.me(21);
select set_config('t.other_slug', public.create_club('Otter Creek Ramblers', 'Elsewhere', 'America/Denver'), false);
reset role;
create function t.club() returns uuid language sql stable security definer as $$ select id from public.clubs where slug = current_setting('t.slug') $$;
create function t.other() returns uuid language sql stable security definer as $$ select id from public.clubs where slug = current_setting('t.other_slug') $$;
