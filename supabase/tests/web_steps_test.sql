-- Step counts from the website (069).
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
