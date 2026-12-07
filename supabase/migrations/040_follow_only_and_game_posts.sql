-- 040: follow-only, like Beli, and Switchback results as feed posts.
--
-- 1. Following someone shows their ranked list too (their hikes already
--    showed). A new sees_rankings check (friends OR you follow them) goes
--    into person_rankings, taste_match, taste_picks and
--    trail_people_rankings. is_mutual_friend is untouched, so school,
--    company and challenge entries stay friends only.
-- 2. Friendships become follows: accepted ones both ways, pending requests
--    one way (requester follows addressee). A trigger keeps doing that for
--    the App Store build, which still sends friend requests and invites.
-- 3. The friends boards count people you follow as well as friends.
-- 4. Switchback (game 'trailwords') results get likes and comments, and
--    game_posts lists them for the feed.
--
-- Only widens access: nothing the shipped build calls is removed or renamed.
-- are_friends, the friendships table and the friend RPCs stay as they are.

-- ---------------------------------------------------------------------------
-- 1. Rankings: following is enough.
-- ---------------------------------------------------------------------------
-- is_mutual_friend stays friends only: it also guards a person's school and
-- company (person_orgs) and challenge entries, which one-way follows must not
-- open. Rankings get their own check, and only the ranking functions use it.
create or replace function public.sees_rankings(person uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select auth.uid() is not null and person is not null and person <> auth.uid() and (
    public.are_friends(auth.uid(), person)
    or exists (select 1 from public.follows f where f.follower_id = auth.uid() and f.followee_id = person)
  ) and not public.is_blocked_between(auth.uid(), person);
$$;
revoke all on function public.sees_rankings(uuid) from public, anon;
grant execute on function public.sees_rankings(uuid) to authenticated;

-- Same bodies as 029 and 028_rankings_friends_only, with sees_rankings in
-- place of is_mutual_friend. Signatures unchanged, so their grants carry over.
create or replace function public.person_rankings(person uuid)
returns table (
  trail_id uuid, trail_name text, region text, bucket text, score numeric, list_rank integer,
  difficulty smallint, ranked_at timestamptz, readable boolean, route jsonb
)
language sql
stable
security definer
set search_path = public, extensions
as $$
  with list as (
    select r.trail_id, r.bucket, r.score, r.difficulty, r.updated_at,
           row_number() over (order by r.score desc, r.position collate "C", r.trail_id)::integer as n
    from public.trail_rankings r
    where auth.uid() is not null
      and r.user_id = person
      and r.hike_type = 'hike'
      and (person = auth.uid() or public.sees_rankings(person))
  )
  select
    case when ok then t.id end,
    case when ok then t.name end,
    case when ok then t.region end,
    list.bucket, list.score, list.n, list.difficulty, list.updated_at, ok,
    case
      when not ok or list.n > 10 or t.path is null then null
      when t.source = 'user' then public.trim_route(t.path)
      else st_asgeojson(st_simplify(t.path::geometry, 0.0002))::jsonb
    end
  from list
  join public.trails t on t.id = list.trail_id
  cross join lateral (select public.can_read_trail(t.id) as ok) v
  order by list.n
  limit 500;
$$;

create or replace function public.taste_match(person uuid)
returns table (shared integer, agreement integer)
language sql
stable
security definer
set search_path = public
as $$
  select m.shared, m.agreement
  from apex_private.agreement(auth.uid(), person) m
  where auth.uid() is not null
    and person <> auth.uid()
    and public.sees_rankings(person);
$$;

create or replace function public.taste_picks(max_rows integer default 10)
returns table (trail_id uuid, trail_name text, region text, lovers integer, names text[])
language sql
stable
security definer
set search_path = public
as $$
  with candidates as (
    select distinct x.id
    from (
      select case when f.requester_id = auth.uid() then f.addressee_id else f.requester_id end as id
      from public.friendships f
      where f.status = 'accepted' and auth.uid() in (f.requester_id, f.addressee_id)
      union
      select fo.followee_id from public.follows fo where fo.follower_id = auth.uid()
    ) x
    where auth.uid() is not null
      and x.id <> auth.uid()
      and public.sees_rankings(x.id)
  ),
  kindred as (
    select c.id
    from candidates c
    cross join lateral apex_private.agreement(auth.uid(), c.id) m
    where m.shared >= 4 and m.agreement >= 70
  ),
  loved as (
    select r.trail_id, pr.display_name, r.score
    from public.trail_rankings r
    join kindred k on k.id = r.user_id
    join public.profiles pr on pr.id = r.user_id
    where r.hike_type = 'hike'
      and r.bucket = 'loved'
      and not exists (
        select 1 from public.trail_rankings mine
        where mine.user_id = auth.uid() and mine.trail_id = r.trail_id and mine.hike_type = 'hike'
      )
  )
  select t.id, t.name, t.region, count(*)::integer,
         (array_agg(loved.display_name order by loved.score desc))[1:2]
  from loved
  join public.trails t on t.id = loved.trail_id
  where public.can_read_trail(t.id)
  group by t.id, t.name, t.region
  order by count(*) desc, max(loved.score) desc, t.name
  limit least(greatest(coalesce(max_rows, 10), 1), 50);
$$;

create or replace function public.trail_people_rankings(trail uuid)
returns table (
  person_id uuid, username text, display_name text, bucket text, score numeric,
  difficulty smallint, is_friend boolean, ranked_at timestamptz
)
language sql
stable
security definer
set search_path = public
as $$
  select r.user_id, pr.username, pr.display_name, r.bucket, r.score, r.difficulty, true, r.updated_at
  from public.trail_rankings r
  join public.profiles pr on pr.id = r.user_id
  where auth.uid() is not null
    and r.trail_id = trail
    and r.hike_type = 'hike'
    and r.user_id <> auth.uid()
    and public.sees_rankings(r.user_id)
  order by r.score desc, r.updated_at desc
  limit 50;
$$;

-- ---------------------------------------------------------------------------
-- 2. Friendships become follows, now and from here on.
-- ---------------------------------------------------------------------------
insert into public.follows (follower_id, followee_id)
select f.requester_id, f.addressee_id from public.friendships f
where f.status in ('pending', 'accepted')
on conflict do nothing;

insert into public.follows (follower_id, followee_id)
select f.addressee_id, f.requester_id from public.friendships f
where f.status = 'accepted'
on conflict do nothing;

create or replace function apex_private.friendship_follows()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  -- Only someone who asked to connect follows; any other status adds nothing.
  if new.status not in ('pending', 'accepted') then
    return new;
  end if;
  insert into public.follows (follower_id, followee_id)
  values (new.requester_id, new.addressee_id)
  on conflict do nothing;
  if new.status = 'accepted' then
    insert into public.follows (follower_id, followee_id)
    values (new.addressee_id, new.requester_id)
    on conflict do nothing;
  end if;
  return new;
end;
$$;

drop trigger if exists friendships_make_follows on public.friendships;
create trigger friendships_make_follows
  after insert or update of status on public.friendships
  for each row execute function apex_private.friendship_follows();

-- ---------------------------------------------------------------------------
-- 3. Boards: you, your friends, and everyone you follow.
-- ---------------------------------------------------------------------------
create or replace function apex_private.my_people()
returns setof uuid
language sql
stable
security definer
set search_path = public
as $$
  select auth.uid() where auth.uid() is not null
  union
  select case when f.requester_id = auth.uid() then f.addressee_id else f.requester_id end
  from public.friendships f
  where f.status = 'accepted'
    and auth.uid() in (f.requester_id, f.addressee_id)
    and not public.is_blocked_between(f.requester_id, f.addressee_id)
  union
  select fo.followee_id
  from public.follows fo
  where fo.follower_id = auth.uid()
    and not public.is_blocked_between(fo.follower_id, fo.followee_id);
$$;
revoke all on function apex_private.my_people() from public, anon, authenticated;

create or replace function public.friend_board(period text default 'week', tz text default 'UTC')
returns table (
  user_id uuid,
  username text,
  display_name text,
  gain_m integer,
  hikes integer,
  km numeric,
  place integer,
  is_me boolean
)
language sql
stable
security definer
set search_path = public, extensions
as $$
  with zone as (
    select case
      when exists (select 1 from pg_timezone_names where name = tz) then tz
      else 'UTC'
    end as name
  ),
  people as (
    select id from apex_private.my_people() as id
  ),
  hikes as (
    select
      l.user_id,
      l.id,
      apex_private.board_gain(l.trail_id, l.elevation_gain_m, l.recorded_path) as gain_m,
      round((st_length(l.recorded_path) / 1000)::numeric, 2) as km
    from public.hike_logs l, zone
    where l.user_id in (select id from people)
      and l.recorded_path is not null
      and l.created_at >= public.period_start(zone.name, period)
  ),
  totals as (
    select
      p.id as user_id,
      coalesce(sum(h.gain_m), 0)::integer as gain_m,
      count(h.id)::integer as hikes,
      coalesce(sum(h.km), 0) as km
    from people p
    left join hikes h on h.user_id = p.id
    group by p.id
  )
  select
    t.user_id,
    pr.username,
    pr.display_name,
    t.gain_m,
    t.hikes,
    t.km,
    (rank() over (order by t.gain_m desc))::integer,
    t.user_id = auth.uid()
  from totals t
  join public.profiles pr on pr.id = t.user_id
  order by 7, pr.display_name;
$$;

create or replace function public.friends_trail_board()
returns table (trail_id uuid, trail_name text, region text, avg_score numeric, rankers integer, place integer)
language sql
stable
security definer
set search_path = public
as $$
  select b.* from apex_private.trail_board(array(select apex_private.my_people()), 1) b
  where auth.uid() is not null
    and b.rankers >= 2;
$$;

-- ---------------------------------------------------------------------------
-- 4. Switchback posts: likes, comments, and the list for the feed.
-- ---------------------------------------------------------------------------
create table if not exists public.daily_result_likes (
  owner_id uuid not null,
  game text not null,
  puzzle_date date not null,
  user_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (owner_id, game, puzzle_date, user_id),
  foreign key (owner_id, game, puzzle_date)
    references public.daily_results (user_id, game, puzzle_date) on delete cascade
);
create index if not exists daily_result_likes_user_idx on public.daily_result_likes (user_id);

alter table public.daily_result_likes enable row level security;

drop policy if exists "daily_result_likes_select_visible" on public.daily_result_likes;
create policy "daily_result_likes_select_visible" on public.daily_result_likes for select to authenticated
  using (public.sees_posts(auth.uid(), owner_id));

drop policy if exists "daily_result_likes_insert_own" on public.daily_result_likes;
create policy "daily_result_likes_insert_own" on public.daily_result_likes for insert to authenticated
  with check (user_id = auth.uid() and public.sees_posts(auth.uid(), owner_id));

drop policy if exists "daily_result_likes_delete_own" on public.daily_result_likes;
create policy "daily_result_likes_delete_own" on public.daily_result_likes for delete to authenticated
  using (user_id = auth.uid());

revoke all on public.daily_result_likes from anon, authenticated;
grant select, delete on public.daily_result_likes to authenticated;
grant insert (owner_id, game, puzzle_date, user_id) on public.daily_result_likes to authenticated;

create table if not exists public.daily_result_comments (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null,
  game text not null,
  puzzle_date date not null,
  user_id uuid not null references public.profiles (id) on delete cascade,
  body text not null check (char_length(btrim(body)) between 1 and 500),
  created_at timestamptz not null default now(),
  foreign key (owner_id, game, puzzle_date)
    references public.daily_results (user_id, game, puzzle_date) on delete cascade
);
create index if not exists daily_result_comments_post_idx
  on public.daily_result_comments (owner_id, game, puzzle_date, created_at);

alter table public.daily_result_comments enable row level security;

drop policy if exists "daily_result_comments_select_visible" on public.daily_result_comments;
create policy "daily_result_comments_select_visible" on public.daily_result_comments for select to authenticated
  using (public.sees_posts(auth.uid(), owner_id) and not public.is_blocked_between(auth.uid(), user_id));

drop policy if exists "daily_result_comments_insert_own" on public.daily_result_comments;
create policy "daily_result_comments_insert_own" on public.daily_result_comments for insert to authenticated
  with check (user_id = auth.uid() and public.sees_posts(auth.uid(), owner_id));

-- Your own comments, and any comment on your own result.
drop policy if exists "daily_result_comments_delete_own_or_owner" on public.daily_result_comments;
create policy "daily_result_comments_delete_own_or_owner" on public.daily_result_comments for delete to authenticated
  using (user_id = auth.uid() or owner_id = auth.uid());

revoke all on public.daily_result_comments from anon, authenticated;
grant select, delete on public.daily_result_comments to authenticated;
grant insert (owner_id, game, puzzle_date, user_id, body) on public.daily_result_comments to authenticated;

-- Same limits as likes and comments on hikes.
drop trigger if exists daily_result_likes_rate on public.daily_result_likes;
create trigger daily_result_likes_rate before insert on public.daily_result_likes
  for each row execute function apex_private.limit_insert('like');

drop trigger if exists daily_result_comments_rate on public.daily_result_comments;
create trigger daily_result_comments_rate before insert on public.daily_result_comments
  for each row execute function apex_private.limit_insert('comment');

-- Shared Switchback results you can see (yours and people you follow),
-- newest first, with likes and comments. Security invoker: the tables'
-- own rules decide what shows.
create or replace function public.game_posts(before timestamptz default null, max_rows integer default 20)
returns table (
  owner_id uuid,
  username text,
  display_name text,
  avatar_path text,
  game text,
  puzzle_date date,
  seconds integer,
  shared_at timestamptz,
  likes integer,
  liked boolean,
  comments integer,
  is_mine boolean
)
language sql
stable
security invoker
set search_path = public
as $$
  select
    r.user_id,
    p.username,
    p.display_name,
    p.avatar_path,
    r.game,
    r.puzzle_date,
    r.seconds,
    r.created_at,
    (select count(*) from public.daily_result_likes l
      where l.owner_id = r.user_id and l.game = r.game and l.puzzle_date = r.puzzle_date)::integer,
    exists (select 1 from public.daily_result_likes l
      where l.owner_id = r.user_id and l.game = r.game and l.puzzle_date = r.puzzle_date and l.user_id = auth.uid()),
    (select count(*) from public.daily_result_comments c
      where c.owner_id = r.user_id and c.game = r.game and c.puzzle_date = r.puzzle_date)::integer,
    r.user_id = auth.uid()
  from public.daily_results r
  join public.profiles p on p.id = r.user_id
  where r.game = 'trailwords'
    and (before is null or r.created_at < before)
  order by r.created_at desc
  limit least(greatest(coalesce(max_rows, 20), 1), 50);
$$;
revoke all on function public.game_posts(timestamptz, integer) from public, anon;
grant execute on function public.game_posts(timestamptz, integer) to authenticated;

-- One Switchback post's comments, oldest first, with who wrote them.
create or replace function public.game_post_comments(owner uuid, game_name text, day date)
returns table (id uuid, user_id uuid, username text, display_name text, avatar_path text, body text, created_at timestamptz, is_mine boolean)
language sql
stable
security invoker
set search_path = public
as $$
  select c.id, c.user_id, p.username, p.display_name, p.avatar_path, c.body, c.created_at, c.user_id = auth.uid()
  from public.daily_result_comments c
  join public.profiles p on p.id = c.user_id
  where c.owner_id = owner and c.game = game_name and c.puzzle_date = day
  order by c.created_at
  limit 200;
$$;
revoke all on function public.game_post_comments(uuid, text, date) from public, anon;
grant execute on function public.game_post_comments(uuid, text, date) to authenticated;
