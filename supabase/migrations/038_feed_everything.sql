-- 038: a feed like Beli or Strava.
--
-- 1. Every hike posts, ranked or not: bucket (and so score) can be null.
-- 2. Past hikes post too. A batch logged together is one post: the newest
--    hike is the post, the rest ride along in batch_log_ids.
-- 3. "Hide from feed" on a hike (hike_logs.hidden): its post never shows.
--    Leaderboards, streaks and stats still count it.
-- 4. Trail Words results can be shared like Summit's (daily_results).
-- 5. hike_logs_api gains gear and companions (missing since 026) and hidden.
--
-- Run before the app update that uses it. Older app versions skip posts
-- without a bucket, so they never break on the new rows.

-- ---------------------------------------------------------------------------
-- Posts and hikes.
-- ---------------------------------------------------------------------------
alter table public.posts alter column bucket drop not null;

alter table public.posts
  add column if not exists batch_log_ids uuid[] not null default '{}';
alter table public.posts drop constraint if exists posts_batch_size;
alter table public.posts add constraint posts_batch_size check (cardinality(batch_log_ids) <= 100);

alter table public.hike_logs
  add column if not exists hidden boolean not null default false;

-- Hiding a hike takes its post down; the phone also deletes it, this is the backstop.
create or replace function apex_private.hidden_hike_drops_post()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.hidden and not old.hidden then
    delete from public.posts where id = new.id;
  end if;
  return new;
end;
$$;

drop trigger if exists hike_logs_hidden_drops_post on public.hike_logs;
create trigger hike_logs_hidden_drops_post
  after update of hidden on public.hike_logs
  for each row execute function apex_private.hidden_hike_drops_post();

create or replace view public.hike_logs_api
with (security_invoker = true)
as
select
  id, user_id, trail_id, duration_seconds, photos, notes,
  case when recorded_path is null then null::jsonb else st_asgeojson(recorded_path)::jsonb end as recorded_path,
  created_at, distance_km, terrain, conditions, difficulty, hike_type, elevation_gain_m,
  companions, gear, hidden
from public.hike_logs;

-- ---------------------------------------------------------------------------
-- Feed and person page. Batch trails are only ever the poster's own hikes.
-- ---------------------------------------------------------------------------
drop function if exists public.feed_posts(timestamptz, integer, uuid);
create function public.feed_posts(
  before timestamptz default null,
  max_rows integer default 20,
  only_post uuid default null
)
returns table (
  post_id uuid, author_id uuid, username text, display_name text, trail_id uuid, trail_name text,
  region text, bucket text, score numeric, bucket_size integer, hiked_at timestamptz, posted_at timestamptz,
  duration_seconds integer, distance_km numeric, elevation_gain_m integer, notes text, photos text[],
  route jsonb, like_count integer, comment_count integer, liked boolean, is_mine boolean,
  terrain text[], conditions text[], gear text[], companions jsonb,
  list_rank integer, list_size integer, above_trail_name text, below_trail_name text,
  is_past boolean, batch_count integer, batch_trail_names text[]
)
language sql
stable
security definer
set search_path = public, extensions
as $$
  select
    p.id, p.user_id, pr.username, pr.display_name, p.trail_id, t.name, t.region,
    p.bucket, p.score, p.bucket_size, p.hiked_at, p.created_at,
    l.duration_seconds, l.distance_km, l.elevation_gain_m, l.notes,
    array(select ph from unnest(l.photos) ph where ph like 'sb:%'),
    case
      when l.recorded_path is not null then public.trim_route(l.recorded_path)
      when t.source = 'user' then public.trim_route(t.path)
      when t.path is not null then st_asgeojson(t.path)::jsonb
    end,
    (select count(*)::integer from public.post_likes k where k.post_id = p.id),
    (select count(*)::integer from public.post_comments c
      where c.post_id = p.id and not public.is_blocked_between(auth.uid(), c.user_id)),
    exists (select 1 from public.post_likes k where k.post_id = p.id and k.user_id = auth.uid()),
    p.user_id = auth.uid(),
    coalesce(l.terrain, '{}'), coalesce(l.conditions, '{}'), l.gear, public.post_companions(l.companions),
    p.list_rank, p.list_size,
    apex_private.trail_name_for_viewer(p.above_trail_id),
    apex_private.trail_name_for_viewer(p.below_trail_id),
    -- Logged by hand more than a day after it was hiked: a past hike. A
    -- recorded hike that synced late (days without signal) is not one.
    l.recorded_path is null and p.hiked_at < p.created_at - interval '1 day',
    1 + coalesce((select count(*)::integer from public.hike_logs b
      where b.id = any (p.batch_log_ids) and b.user_id = p.user_id and not b.hidden), 0),
    array(select apex_private.trail_name_for_viewer(b.trail_id) from public.hike_logs b
      where b.id = any (p.batch_log_ids) and b.user_id = p.user_id and not b.hidden
      order by b.created_at desc limit 3)
  from public.posts p
  join public.profiles pr on pr.id = p.user_id
  join public.hike_logs l on l.id = p.id
  join public.trails t on t.id = p.trail_id
  where auth.uid() is not null
    and not l.hidden
    and public.sees_posts(auth.uid(), p.user_id)
    and (only_post is null or p.id = only_post)
    and (before is null or p.created_at < before)
  order by p.created_at desc
  limit least(greatest(coalesce(max_rows, 20), 1), 50);
$$;

drop function if exists public.person_posts(uuid, timestamptz, integer);
create function public.person_posts(
  person uuid,
  before timestamptz default null,
  max_rows integer default 20
)
returns table (
  post_id uuid, author_id uuid, username text, display_name text, trail_id uuid, trail_name text,
  region text, bucket text, score numeric, bucket_size integer, hiked_at timestamptz, posted_at timestamptz,
  duration_seconds integer, distance_km numeric, elevation_gain_m integer, notes text, photos text[],
  route jsonb, like_count integer, comment_count integer, liked boolean, is_mine boolean,
  terrain text[], conditions text[], gear text[], companions jsonb,
  list_rank integer, list_size integer, above_trail_name text, below_trail_name text,
  is_past boolean, batch_count integer, batch_trail_names text[]
)
language sql
stable
security definer
set search_path = public, extensions
as $$
  select
    p.id, p.user_id, pr.username, pr.display_name, p.trail_id, t.name, t.region,
    p.bucket, p.score, p.bucket_size, p.hiked_at, p.created_at,
    l.duration_seconds, l.distance_km, l.elevation_gain_m, l.notes,
    array(select ph from unnest(l.photos) ph where ph like 'sb:%'),
    case
      when l.recorded_path is not null then public.trim_route(l.recorded_path)
      when t.source = 'user' then public.trim_route(t.path)
      when t.path is not null then st_asgeojson(t.path)::jsonb
    end,
    (select count(*)::integer from public.post_likes k where k.post_id = p.id),
    (select count(*)::integer from public.post_comments c
      where c.post_id = p.id and not public.is_blocked_between(auth.uid(), c.user_id)),
    exists (select 1 from public.post_likes k where k.post_id = p.id and k.user_id = auth.uid()),
    p.user_id = auth.uid(),
    coalesce(l.terrain, '{}'), coalesce(l.conditions, '{}'), l.gear, public.post_companions(l.companions),
    p.list_rank, p.list_size,
    apex_private.trail_name_for_viewer(p.above_trail_id),
    apex_private.trail_name_for_viewer(p.below_trail_id),
    -- Logged by hand more than a day after it was hiked: a past hike. A
    -- recorded hike that synced late (days without signal) is not one.
    l.recorded_path is null and p.hiked_at < p.created_at - interval '1 day',
    1 + coalesce((select count(*)::integer from public.hike_logs b
      where b.id = any (p.batch_log_ids) and b.user_id = p.user_id and not b.hidden), 0),
    array(select apex_private.trail_name_for_viewer(b.trail_id) from public.hike_logs b
      where b.id = any (p.batch_log_ids) and b.user_id = p.user_id and not b.hidden
      order by b.created_at desc limit 3)
  from public.posts p
  join public.profiles pr on pr.id = p.user_id
  join public.hike_logs l on l.id = p.id
  join public.trails t on t.id = p.trail_id
  where auth.uid() is not null
    and not l.hidden
    and p.user_id = person
    and public.sees_posts(auth.uid(), person)
    and (before is null or p.created_at < before)
  order by p.created_at desc
  limit least(greatest(coalesce(max_rows, 20), 1), 50);
$$;

revoke all on function public.feed_posts(timestamptz, integer, uuid) from public, anon;
revoke all on function public.person_posts(uuid, timestamptz, integer) from public, anon;
grant execute on function public.feed_posts(timestamptz, integer, uuid) to authenticated;
grant execute on function public.person_posts(uuid, timestamptz, integer) to authenticated;

-- ---------------------------------------------------------------------------
-- Trail Words results, shared on purpose, like Summit's.
-- ---------------------------------------------------------------------------
alter table public.daily_results drop constraint if exists daily_results_game_check;
alter table public.daily_results add constraint daily_results_game_check check (game in ('summit', 'trailwords'));

alter table public.daily_results alter column guesses drop not null;
alter table public.daily_results drop constraint if exists daily_results_guesses_check;
alter table public.daily_results add constraint daily_results_guesses_check check (guesses is null or guesses between 1 and 7);

-- Trail Words is timed: seconds to find every word.
alter table public.daily_results
  add column if not exists seconds integer;
alter table public.daily_results drop constraint if exists daily_results_seconds_check;
alter table public.daily_results add constraint daily_results_seconds_check check (seconds is null or seconds between 1 and 86400);
alter table public.daily_results drop constraint if exists daily_results_score_for_game;
alter table public.daily_results add constraint daily_results_score_for_game check (
  (game = 'summit' and guesses is not null) or (game = 'trailwords' and seconds is not null)
);

grant insert (seconds) on public.daily_results to authenticated;

drop function if exists public.daily_results_day(text, date);
create function public.daily_results_day(game_name text, day date)
returns table (
  user_id uuid,
  username text,
  display_name text,
  avatar_path text,
  guesses smallint,
  seconds integer,
  is_me boolean,
  shared_at timestamptz
)
language sql
stable
security invoker
set search_path = public
as $$
  select r.user_id, p.username, p.display_name, p.avatar_path, r.guesses, r.seconds, r.user_id = auth.uid(), r.created_at
  from public.daily_results r
  join public.profiles p on p.id = r.user_id
  where r.game = game_name and r.puzzle_date = day
  order by r.guesses asc nulls last, r.seconds asc nulls last, r.created_at asc
  limit 50;
$$;

revoke all on function public.daily_results_day(text, date) from public, anon;
grant execute on function public.daily_results_day(text, date) to authenticated;
