-- 055: find friends from your phone's contacts.
--
-- The phone never sends an email address or a phone number. It sends
-- SHA-256 hashes (hex) of each normalized email (trimmed, lower case) and
-- each phone number (digits only, with the country code: 14155550123).
-- match_contacts compares them with the same hashes of every confirmed
-- email and phone in auth.users, keeps only WHO matched (contact_matches),
-- and returns a count. Hashes are never stored, and no one's email or phone
-- ever leaves the database.
--
-- discover_people (054) gains a 'contact' reason, weight 800: below the
-- inviter you named (1000), above people who follow you (600).
--
-- Guard against using it as a "whose number is this" lookup: at most 2000
-- hashes a call and 10000 in any 24 hours per hiker. forget_contacts()
-- removes your matches. Matches go when either account is deleted.

-- ---------------------------------------------------------------------------
-- Tables: only the two functions below touch them (RLS on, no policies).
-- ---------------------------------------------------------------------------

create table if not exists public.contact_matches (
  owner_id uuid not null references auth.users (id) on delete cascade,
  match_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (owner_id, match_id),
  check (owner_id <> match_id)
);
create index if not exists contact_matches_match on public.contact_matches (match_id);
alter table public.contact_matches enable row level security;
revoke all on public.contact_matches from public, anon, authenticated;

create table if not exists public.contact_lookups (
  owner_id uuid not null references auth.users (id) on delete cascade,
  at timestamptz not null default now(),
  hashes integer not null
);
create index if not exists contact_lookups_owner_at on public.contact_lookups (owner_id, at desc);
alter table public.contact_lookups enable row level security;
revoke all on public.contact_lookups from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- match_contacts(hashes, fresh): fresh = true on the first batch of a run,
-- which replaces your earlier matches, so a contact you deleted drops off.
-- ---------------------------------------------------------------------------

create or replace function public.match_contacts(hashes text[], fresh boolean default true)
returns integer
language plpgsql
volatile
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  wanted text[];
  used integer;
  matched integer;
begin
  if uid is null then
    raise exception 'not signed in' using errcode = '42501';
  end if;

  -- Only well-formed hashes, each once.
  select coalesce(array_agg(distinct h), '{}')
    into wanted
    from unnest(coalesce(hashes, '{}')) as t(h)
    where h ~ '^[0-9a-f]{64}$';

  if cardinality(wanted) > 2000 then
    raise exception 'too many contacts in one call' using errcode = '22023';
  end if;

  select coalesce(sum(l.hashes), 0) into used
    from public.contact_lookups l
    where l.owner_id = uid and l.at > now() - interval '24 hours';
  if used + cardinality(wanted) > 10000 then
    raise exception 'contact lookups limited, try tomorrow' using errcode = '54000';
  end if;

  insert into public.contact_lookups (owner_id, hashes) values (uid, cardinality(wanted));
  delete from public.contact_lookups where owner_id = uid and at < now() - interval '7 days';

  if fresh then
    delete from public.contact_matches where owner_id = uid;
  end if;

  with hits as (
    select u.id
    from auth.users u
    where u.id <> uid
      and u.deleted_at is null
      and (
        (u.email_confirmed_at is not null and u.email is not null and u.email <> ''
          and encode(sha256(convert_to(lower(btrim(u.email)), 'UTF8')), 'hex') = any (wanted))
        or
        (u.phone_confirmed_at is not null and u.phone is not null and u.phone <> ''
          and encode(sha256(convert_to(regexp_replace(u.phone, '\D', '', 'g'), 'UTF8')), 'hex') = any (wanted))
      )
      and exists (select 1 from public.profiles p where p.id = u.id)
      and not public.is_blocked_between(uid, u.id)
  )
  insert into public.contact_matches (owner_id, match_id)
    select uid, h.id from hits h
    on conflict do nothing;

  select count(*)::integer into matched from public.contact_matches where owner_id = uid;
  return matched;
end;
$$;

revoke all on function public.match_contacts(text[], boolean) from public, anon;
grant execute on function public.match_contacts(text[], boolean) to authenticated;

create or replace function public.forget_contacts()
returns void
language sql
volatile
security definer
set search_path = public
as $$
  delete from public.contact_matches where owner_id = auth.uid();
$$;

revoke all on function public.forget_contacts() from public, anon;
grant execute on function public.forget_contacts() to authenticated;

-- ---------------------------------------------------------------------------
-- People you may know: 054's discover_people with the 'contact' reason.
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
    -- Someone in your phone's contacts (055), found by match_contacts.
    select cm.match_id, 'contact', null, 800
      from public.contact_matches cm, me where cm.owner_id = me.uid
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
