-- Step counts from the website (069), and the owner's two reports.
select t.person(n, 'hiker' || n) from generate_series(1, 12) n;
create function t.id(n integer) returns uuid language sql immutable as $$ select ('00000000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid $$;
create function t.n(s text, v text) returns integer language sql security definer as $$ select coalesce(sum(n), 0)::integer from public.web_steps where step = s and via = v $$;

-- ---------------- who may count, and what is kept -------------------------
select t.as_user(null);
select public.count_web_step('opened', 'invite'); select public.count_web_step('opened', 'invite');
select t.as_user(t.id(1)); select public.count_web_step('opened', 'invite');
select t.eq(t.n('opened', 'invite'), 3, 'anyone can count, signed in or not');
select public.count_web_step('hacked', 'invite'); select public.count_web_step('opened', '/join/ABCDEFGH23');
select public.count_web_step(null, null); select public.count_web_step('OPENED', 'invite');
select t.refused('select * from public.web_steps', 'permission denied');
select t.refused($$insert into public.web_steps (step, via) values ('opened', 'club')$$, 'permission denied');
select t.refused('update public.web_steps set n = 1', 'permission denied');
select t.refused('delete from public.web_steps', 'permission denied');
select t.as_user(null); select t.refused('select * from public.web_steps', 'permission denied');
reset role;
select t.eq((select count(*)::int from public.web_steps), 1, 'made-up steps leave nothing behind');
select t.eq((select string_agg(column_name, ',' order by ordinal_position) from information_schema.columns where table_schema = 'public' and table_name = 'web_steps'),
  'on_day,step,via,n', 'a day, two words and a number: nothing about anyone');
update public.web_steps set n = 100000; select public.count_web_step('opened', 'invite');
select t.eq(t.n('opened', 'invite'), 100000, 'a day has a ceiling');
delete from public.web_steps;

-- ---------------- the funnel report ---------------------------------------
insert into public.web_steps (on_day, step, via, n) values
  (current_date, 'opened', 'invite', 20), (current_date - 10, 'opened', 'invite', 20), (current_date - 40, 'opened', 'invite', 500),
  (current_date, 'joined', 'invite', 10), (current_date - 40, 'joined', 'invite', 8),
  (current_date, 'opened', 'club', 50), (current_date, 'account_made', 'club', 5), (current_date, 'account_made', 'invite', 6),
  -- 10 joined within the last week and can't have come back after one yet.
  (current_date, 'back_7', 'club', 2), (current_date - 20, 'joined', 'outing', 4);

set session_replication_role = replica;
update public.profiles set created_at = now() - interval '90 days';
update public.profiles set created_at = now() - interval '2 days' where id in (t.id(1), t.id(2));
update auth.users set email = 'someone@hikeapex.com' where id = t.id(12);
insert into public.clubs (id, slug, name, created_at) values
  ('dddddddd-0000-4000-8000-000000000001', 'busy', 'Busy', now() - interval '60 days'),
  ('dddddddd-0000-4000-8000-000000000002', 'nearly', 'Nearly', now() - interval '60 days'),
  ('dddddddd-0000-4000-8000-000000000003', 'two-weeks', 'Two weeks', now() - interval '60 days'),
  ('dddddddd-0000-4000-8000-000000000004', 'young', 'Young', now() - interval '3 days'),
  ('dddddddd-0000-4000-8000-000000000005', 'ours', 'Ours', now());
insert into public.club_members (club_id, user_id, role, joined_at)
select ('dddddddd-0000-4000-8000-00000000000' || c)::uuid, t.id(p), case when p = 3 then 'owner' else 'member' end, now() - interval '47 hours'
from generate_series(1, 4) c, generate_series(1, 7) p;
insert into public.club_members (club_id, user_id, role) values
  ('dddddddd-0000-4000-8000-000000000005', t.id(12), 'owner'), ('dddddddd-0000-4000-8000-000000000002', t.id(12), 'member');
create function t.hiked(c integer, who integer, weeks_ago integer) returns void language sql as $$
  insert into public.club_hikes (club_id, log_id, user_id, hiked_at, shows_at, km, gain_m)
  values (('dddddddd-0000-4000-8000-00000000000' || c)::uuid, gen_random_uuid(), t.id(who),
    (date_trunc('week', now() at time zone 'UTC') at time zone 'UTC') - weeks_ago * interval '7 days' + interval '1 hour', now(), 5, 100) $$;
-- Busy: five people over three weeks. The first and last hour of the stretch count.
select t.hiked(1, 1, 4), t.hiked(1, 2, 4), t.hiked(1, 3, 2), t.hiked(1, 4, 1), t.hiked(1, 5, 1);
-- Nearly: four people, and a fifth who is Apex's own account, or too long ago, or this week.
select t.hiked(2, 1, 4), t.hiked(2, 2, 3), t.hiked(2, 3, 2), t.hiked(2, 4, 1), t.hiked(2, 12, 1), t.hiked(2, 5, 5), t.hiked(2, 6, 0);
-- Two weeks: enough people, not enough weeks.
select t.hiked(3, n, 1 + n % 2) from generate_series(1, 6) n;
insert into public.club_outings (id, club_id, invite_id, title, hiked_on) values (t.id(900), 'dddddddd-0000-4000-8000-000000000001', t.id(901), 'Old one', '2020-01-01');
insert into public.club_outing_people (outing_id, user_id, confirmed_at) values (t.id(900), t.id(8), now() - interval '1 hour'), (t.id(900), t.id(12), now());
set session_replication_role = default;

\set funnel `sed 's/;[[:space:]]*$//' ../checks/club_funnel.sql`
\set growth `sed 's/;[[:space:]]*$//' ../checks/club_growth.sql`
create temp table f as :funnel
;
create temp table g as :growth
;
create function t.f(p integer) returns text language sql as $$ select concat_ws('/', last_7_days, last_28_days, all_time, percent_last_28_days) from f where place = p $$;
select t.eq(t.f(1), '20/40/540', 'invites opened');
select t.eq(t.f(2), '10/10/18/25', 'a quarter joined, on the same 28 days');
select t.eq(t.f(8), '5/5/5/10', 'accounts made on a club page');
select t.eq(t.f(13), '6/6/6/15', 'accounts an invite brought');
select t.eq(t.f(25), '2/2/2/50', 'coming back is out of those who had a week to');
select t.eq(t.f(3), '0/0/0', 'nothing opened: no percentage');
select t.eq(t.f(30), '2/2/11', 'new accounts, without our own');
select t.eq(t.f(31), '2/2/2/100', 'both new ones came for a club');
select t.eq(t.f(33), '2/2/6/100', 'and have a hike in one');
select t.eq(t.f(40), '24/24/24', 'members, without owners or our own');
select t.eq(t.f(43), '1/1/1', 'confirmed club hikes, without our own');
select t.eq(t.f(50), '8/8/8', 'seven joined and one confirmed');
select t.eq(t.f(60), '1/1/4', 'a club with only our own accounts is not one');
select t.eq((select last_28_days::int from f where place = 61), 1, 'one active club: four people, or two weeks, is not enough');
select t.eq((select last_28_days::int from f where place = 62), 1, 'a young club with five members');
select t.eq((select last_28_days::int from f where place = 63), 5, 'five people in the active one');
select t.eq((select string_agg(name || ':' || state || ':' || hiked_last_4_weeks || ':' || weeks_with_hikes || ':' || new_to_apex, ' ' order by name) from g),
  'Busy:active:5:3:2 Nearly:quiet:4:4:2 Two weeks:quiet:6:2:2 Young:new:0:0:2', 'each club');
select t.eq((select members::int from g where name = 'Nearly'), 7, 'our own account is not a member');
