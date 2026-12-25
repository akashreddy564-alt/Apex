-- 062: People you may know, better at two things.
--
-- 1. People worth following first. Following someone who has never shared a
--    hike leaves Home as empty as before, so hikers who share get 'active'
--    (120) on top of any other reason they're here for.
-- 2. More people you might really know: 'school' (500), verified at the same
--    school or company as you, and 'new' (10-30), joined this month, so a new
--    hiker no one follows yet can be found.
--
-- 054 left schools out because person_orgs is friends only (040). This doesn't
-- change that: only current members of the same board are suggested to each
-- other, and organization_board (017) already lists them to one another by
-- name. Nobody else learns where anyone studies or works.
--
-- Same arguments and columns, so every live version keeps working: one that
-- doesn't know the new reasons says "Suggested for you".
-- To go back: run discover_people from 055 again.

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
  -- Suggested to anyone, so never test accounts (they end in _test) or
  -- app_review, the App Store reviewer's.
  open_to_all as (
    select p.id, p.created_at from public.profiles p
    where p.username not like '%\_test' and p.username <> 'app_review'
  ),
  -- Hikers with something to show: following them puts hikes on Home.
  active as (
    select distinct p.user_id as id
    from public.posts p join public.hike_logs l on l.id = p.id
    where not l.hidden and p.user_id in (select id from open_to_all)
  ),
  my_orgs as (
    select m.organization_id as id from public.organization_members m, me
    where m.user_id = me.uid and m.verified_at > now() - interval '1 year'
  ),
  -- Every reason anyone is here, with a weight; the best one wins per person.
  reasons as (
    select i.inviter as id, 'invite'::text as reason, null::text as reason_name, 1000 as weight
      from public.invites i, me where i.invitee = me.uid
    union all
    -- Someone in your phone's contacts (055), found by match_contacts.
    select cm.match_id, 'contact', null, 800
      from public.contact_matches cm, me where cm.owner_id = me.uid
    union all
    select mf.id, 'follows_you', null, 600 from my_followers mf
    union all
    select v.id, 'mutual', null, 400 + 60 * count(distinct v.through)::integer
      from via v group by v.id
    union all
    -- Verified at your school or company. Current members only, both sides: they
    -- already see each other by name on its board (017), climbs or not.
    select om.user_id, 'school', min(o.name), 500
      from public.organization_members om
      join my_orgs mo on mo.id = om.organization_id
      join public.organizations o on o.id = om.organization_id
      where om.verified_at > now() - interval '1 year'
      group by om.user_id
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
    -- Anyone who shares hikes. Says so and nothing about which hikes.
    select ac.id, 'active', null, 120 from active ac
    union all
    -- Joined in the last 30 days, newest first. Without this, someone nobody
    -- follows yet is never suggested to anyone.
    select np.id, 'new', null, 10 + (20 * (1 - extract(epoch from now() - np.created_at) / (30 * 86400)))::integer
      from (
        select p.id, p.created_at from open_to_all p
        where p.created_at > now() - interval '30 days'
        order by p.created_at desc
        limit 40
      ) np
    union all
    -- Fill: the most-followed hikers.
    select pop.id, 'popular', null, least(pop.n, 50)::integer
      from (
        select f.followee_id as id, count(*) as n
        from public.follows f
        where f.followee_id in (select id from open_to_all)
        group by f.followee_id
        order by count(*) desc
        limit 60
      ) pop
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
