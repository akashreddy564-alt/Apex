-- 054: find people by name, and People you may know that is never empty.
--
-- 1. search_people(q): matches a username OR any word of a display name,
--    so "naveen" finds Naveen Reddy (@navreddy). Each word typed must start
--    a name word or the username ("nav red" works too); a near miss
--    ("navin") still finds them through trigram similarity.
--    Never you, never anyone blocked either way.
--
-- 2. discover_people(): People you may know, strongest reason first:
--      invite      the person you named as your inviter. Only that side:
--                  anyone can name you without your link (039), so "they
--                  joined with yours" isn't trusted here; they still show
--                  up as follows_you if they follow you
--      follows_you they follow you and you don't follow back
--      mutual      followed by people you follow
--      group       in one of your groups (members already see each other)
--      followers   followed by people who follow you
--      popular     the most-followed hikers on Apex, so a new hiker who
--                  follows no one still gets a row
--    One row per person, with the reason and, when it helps, a name
--    ("Followed by Maya + 2 others", "In Sunday Summits").
--    School and company membership is NOT used: it stays friends-only (040).
--
-- Reveals nothing new: profiles are readable by any signed-in hiker,
-- follow lists through follow_list, group members by fellow members.
-- Only adds functions and indexes; 041's people_you_may_know is left as it
-- is because build 20 calls it.

-- pg_trgm is already installed (in public on this project); works in either schema.
create extension if not exists pg_trgm with schema extensions;

create index if not exists profiles_display_name_trgm
  on public.profiles using gin (lower(display_name) gin_trgm_ops);
create index if not exists profiles_username_trgm
  on public.profiles using gin (username gin_trgm_ops);

-- ---------------------------------------------------------------------------
-- 1. Search
-- ---------------------------------------------------------------------------

create or replace function public.search_people(q text, max_rows integer default 20)
returns table (
  id uuid,
  username text,
  display_name text,
  avatar_path text,
  following boolean,
  follows_me boolean
)
language sql
stable
security definer
set search_path = public, extensions
as $$
  with me as (
    select auth.uid() as uid where auth.uid() is not null
  ),
  input as (
    -- "@Naveen  Reddy" -> 'naveen reddy'; at most 60 characters, at most 4 words.
    select
      btrim(regexp_replace(lower(left(coalesce(q, ''), 60)), '[^[:alnum:]_ ]+', ' ', 'g')) as term
  ),
  words as (
    select array(
      select w from unnest(regexp_split_to_array((select term from input), '\s+')) with ordinality as t(w, n)
      where w <> '' order by n limit 4
    ) as list
  ),
  scored as (
    select
      p.id, p.username, p.display_name, p.avatar_path, p.created_at,
      lower(coalesce(p.display_name, '')) as dn,
      (select term from input) as term,
      (select list from words) as list
    from public.profiles p, me
    where p.id <> me.uid
      and length((select term from input)) > 0
      and not public.is_blocked_between(me.uid, p.id)
  ),
  matched as (
    select s.*,
      -- Every word starts the username or a word of the name.
      (select bool_and(
         s.username like replace(replace(w, '\', '\\'), '_', '\_') || '%'
         or s.dn ~ ('(^|[^[:alnum:]])' || regexp_replace(w, '([^[:alnum:]])', '\\\1', 'g'))
       ) from unnest(s.list) as w) as prefix_hit,
      -- Near misses ("navin" for Naveen): the closest word of the name, or the username.
      greatest(word_similarity(s.term, s.dn), similarity(s.username, replace(s.term, ' ', ''))) as sim
    from scored s
  )
  select
    m.id, m.username, m.display_name, m.avatar_path,
    exists (select 1 from public.follows f, me where f.follower_id = me.uid and f.followee_id = m.id),
    exists (select 1 from public.follows f, me where f.follower_id = m.id and f.followee_id = me.uid)
  from matched m
  where m.prefix_hit or (length(m.term) >= 4 and m.sim >= 0.5)
  order by
    (m.username = replace(m.term, ' ', '')) desc,       -- exact username
    (m.dn = m.term) desc,                                -- exact name
    m.prefix_hit desc,
    exists (select 1 from public.follows f, me where f.follower_id = me.uid and f.followee_id = m.id) desc,
    m.sim desc,
    m.username
  limit least(greatest(coalesce(max_rows, 20), 1), 30);
$$;

revoke all on function public.search_people(text, integer) from public, anon;
grant execute on function public.search_people(text, integer) to authenticated;

-- ---------------------------------------------------------------------------
-- 2. People you may know
-- ---------------------------------------------------------------------------

create or replace function public.discover_people(max_rows integer default 20)
returns table (
  id uuid,
  username text,
  display_name text,
  avatar_path text,
  reason text,
  reason_name text,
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
  my_followers as (
    select f.follower_id as id from public.follows f, me where f.followee_id = me.uid
  ),
  via as (
    select f.followee_id as id, f.follower_id as through
    from public.follows f join my_following mf on mf.id = f.follower_id
  ),
  -- Every reason anyone is here, with a weight; the best one wins per person.
  reasons as (
    select i.inviter as id, 'invite'::text as reason, null::text as reason_name, 1000 as weight
      from public.invites i, me where i.invitee = me.uid
    union all
    select mf.id, 'follows_you', null, 600 from my_followers mf
    union all
    select v.id, 'mutual', null, 400 + 60 * count(distinct v.through)::integer
      from via v group by v.id
    union all
    select gm.user_id, 'group', min(g.name), 350 + 20 * count(*)::integer
      from public.group_members mine
      join me on mine.user_id = me.uid
      join public.group_members gm on gm.group_id = mine.group_id
      join public.groups g on g.id = mine.group_id
      group by gm.user_id
    union all
    select f.followee_id, 'followers', null, 200 + 10 * count(distinct f.follower_id)::integer
      from public.follows f join my_followers mf on mf.id = f.follower_id
      group by f.followee_id
    union all
    -- Fill: the most-followed real hikers. Test accounts end in _test;
    -- app_review is the App Store reviewer's account.
    select pop.id, 'popular', null, least(pop.n, 50)::integer
      from (
        select f.followee_id as id, count(*) as n
        from public.follows f
        group by f.followee_id
        order by count(*) desc
        limit 60
      ) pop
      join public.profiles pp on pp.id = pop.id
      where pp.username not like '%\_test' and pp.username <> 'app_review'
  ),
  best as (
    select distinct on (r.id) r.id, r.reason, r.reason_name, r.weight,
      sum(r.weight) over (partition by r.id) as total
    from reasons r
    order by r.id, r.weight desc
  )
  select
    pr.id,
    pr.username,
    pr.display_name,
    pr.avatar_path,
    b.reason,
    b.reason_name,
    (select count(distinct v.through)::integer from via v where v.id = pr.id),
    array(
      select coalesce(nullif(tp.display_name, ''), tp.username)
      from via v join public.profiles tp on tp.id = v.through
      where v.id = pr.id
      order by 1
      limit 2
    ),
    exists (select 1 from my_followers mf where mf.id = pr.id)
  from best b
  join public.profiles pr on pr.id = b.id
  cross join me
  where pr.id <> me.uid
    and pr.id not in (select id from my_following)
    and not public.is_blocked_between(me.uid, pr.id)
  order by b.total desc, pr.created_at desc
  limit least(greatest(coalesce(max_rows, 20), 1), 30);
$$;

revoke all on function public.discover_people(integer) from public, anon;
grant execute on function public.discover_people(integer) to authenticated;
