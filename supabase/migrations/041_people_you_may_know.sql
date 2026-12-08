-- 041: People you may know, for the Social tab.
--
-- Suggestions for the signed-in hiker, strongest first:
--   1. People followed by people you follow ("Followed by Maya and 2 others").
--   2. People who follow you that you don't follow back ("Follows you").
-- Never yourself, anyone you already follow, or anyone blocked either way.
--
-- Reveals nothing new: follow lists are already readable by any signed-in
-- hiker through follow_list. School and company membership is NOT used, since
-- it stays visible to friends only (see 040).
--
-- Only adds a function; nothing the shipped build calls changes.

create or replace function public.people_you_may_know(max_rows integer default 15)
returns table (
  id uuid,
  username text,
  display_name text,
  avatar_path text,
  mutuals integer,
  mutual_names text[],
  follows_me boolean
)
language sql
stable
security definer
set search_path = public
as $$
  with me as (
    select auth.uid() as uid where auth.uid() is not null
  ),
  my_following as (
    select f.followee_id as id from public.follows f, me where f.follower_id = me.uid
  ),
  -- Who the people I follow follow, with who led there.
  via as (
    select f.followee_id as id, f.follower_id as through
    from public.follows f
    join my_following mf on mf.id = f.follower_id
  ),
  candidates as (
    select v.id from via v
    union
    select f.follower_id from public.follows f, me where f.followee_id = me.uid
  )
  select
    pr.id,
    pr.username,
    pr.display_name,
    pr.avatar_path,
    (select count(distinct v.through)::integer from via v where v.id = pr.id),
    array(
      select coalesce(nullif(tp.display_name, ''), tp.username)
      from via v
      join public.profiles tp on tp.id = v.through
      where v.id = pr.id
      order by 1
      limit 2
    ),
    exists (select 1 from public.follows f, me where f.follower_id = pr.id and f.followee_id = me.uid)
  from candidates c
  join public.profiles pr on pr.id = c.id
  cross join me
  where pr.id <> me.uid
    and pr.id not in (select id from my_following)
    and not public.is_blocked_between(me.uid, pr.id)
  order by 5 desc, 7 desc, pr.created_at desc
  limit least(greatest(coalesce(max_rows, 15), 1), 30);
$$;

revoke all on function public.people_you_may_know(integer) from public, anon;
grant execute on function public.people_you_may_know(integer) to authenticated;
