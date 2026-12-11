-- Switchback (Trail Words) streaks on the feed and the Social friends row.
-- The streak is counted on the phone (lib/daily/record.ts), so a share carries
-- the streak it had that day. Older app builds send none; it stays null.

alter table public.daily_results
  add column if not exists streak smallint
  check (streak is null or (streak >= 0 and streak <= 3650));

-- The return shape changes, so it has to be dropped first.
drop function if exists public.game_posts(timestamp with time zone, integer);

create function public.game_posts(before timestamp with time zone default null, max_rows integer default 20)
returns table(
  owner_id uuid,
  username text,
  display_name text,
  avatar_path text,
  game text,
  puzzle_date date,
  seconds integer,
  shared_at timestamp with time zone,
  likes integer,
  liked boolean,
  comments integer,
  is_mine boolean,
  streak integer
)
language sql
stable
set search_path to 'public'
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
    r.user_id = auth.uid(),
    r.streak::integer
  from public.daily_results r
  join public.profiles p on p.id = r.user_id
  where r.game = 'trailwords'
    and (before is null or r.created_at < before)
  order by r.created_at desc
  limit least(greatest(coalesce(max_rows, 20), 1), 50);
$$;

revoke all on function public.game_posts(timestamp with time zone, integer) from public;
-- Supabase gives new functions to anon by default; signed out sees none of this.
revoke all on function public.game_posts(timestamp with time zone, integer) from anon;
grant execute on function public.game_posts(timestamp with time zone, integer) to authenticated;

-- The live Switchback streak of each person you follow: the streak on their
-- latest share, while that share is from your today or yesterday (a streak
-- holds through the day after the last solve). `today` is the caller's local date.
create or replace function public.followed_streaks(today date)
returns table(user_id uuid, streak integer)
language sql
stable
-- Runs as the caller: daily_results' read rule (sees_posts) still applies.
set search_path to 'public'
as $$
  select distinct on (r.user_id) r.user_id, r.streak::integer
  from public.daily_results r
  join public.follows f on f.followee_id = r.user_id and f.follower_id = auth.uid()
  where r.game = 'trailwords'
    and r.streak is not null
    and r.puzzle_date between today - 1 and today
  order by r.user_id, r.puzzle_date desc;
$$;

revoke all on function public.followed_streaks(date) from public;
-- Supabase gives new functions to anon by default; signed out sees none of this.
revoke all on function public.followed_streaks(date) from anon;
grant execute on function public.followed_streaks(date) to authenticated;
