-- Read-only. Whether clubs are growing Apex, in one table. Run it in the
-- Supabase SQL editor. Apex's own test accounts are left out where accounts are
-- counted.
--
-- Rows 1 to 29 come from the website's daily totals (069). Each browser counts
-- once a day per step and kind of page, so they are visits by browser, not
-- people. Percentages only ever compare these with each other.
-- Rows 30 and up come from accounts, clubs and hikes as they are now. Someone
-- who left, deleted their account or undid an import is no longer in them.
--
-- An active club: at least 5 people with a hike in it in the last 4 full weeks,
-- and hikes in at least 3 of those weeks (Monday to Sunday, UTC).
-- An activated person: has a hike counted in a club, or has ranked a trail.
-- Active this week or month: hiked, imported, confirmed a club hike, ranked a
-- trail or joined a club.
with
w as (
  select step, via, on_day, n from public.web_steps where on_day <= current_date
),
-- Steps, each with the one it is a share of. `shift` is how many days earlier
-- that one happened, so coming back is measured against people who had the time to.
steps (place, step, via, says, of_step, of_via, shift) as (
  values
    (1, 'opened', 'invite', 'Opened a club invite', null, null, 0),
    (2, 'joined', 'invite', '  joined from it', 'opened', 'invite', 0),
    (3, 'opened', 'outing', 'Opened a club hike link, not in the club yet', null, null, 0),
    (4, 'joined', 'outing', '  joined from it', 'opened', 'outing', 0),
    (5, 'opened', 'club', 'Opened a club page as a visitor', null, null, 0),
    (6, 'joined', 'club', '  joined from it', 'opened', 'club', 0),
    (7, 'asked', 'club', '  asked to join from it', 'opened', 'club', 0),
    (8, 'account_made', 'club', '  made an account on it', 'opened', 'club', 0),
    (10, 'sign_in_started', null, 'Started signing in (new or not)', null, null, 0),
    (11, 'account_made', null, '  made a new account', 'sign_in_started', null, 0),
    (12, 'joined', null, 'Joined a club, any way', null, null, 0),
    (13, 'account_made', 'invite', 'Made an account from a club invite', 'opened', 'invite', 0),
    (14, 'account_made', 'outing', 'Made an account from a club hike link', 'opened', 'outing', 0),
    (20, 'import_started', null, 'Started an import', null, null, 0),
    (21, 'import_done', null, '  finished it', 'import_started', null, 0),
    (22, 'import_failed', null, '  hit a failure', 'import_started', null, 0),
    (25, 'back_7', null, 'Came back 7 or more days after joining', 'joined', null, 7),
    (26, 'back_30', null, 'Came back 30 or more days after joining', 'joined', null, 30)
),
site as (
  select s.place, s.says as what, a.d7, a.d28, a.ever,
    round(100.0 * a.d28 / nullif((
      select sum(w.n) from w where w.step = s.of_step and (s.of_via is null or w.via = s.of_via)
        and w.on_day > current_date - 28 - s.shift and w.on_day <= current_date - s.shift), 0)) as pct
  from steps s
  cross join lateral (
    select coalesce(sum(w.n) filter (where w.on_day > current_date - 7), 0) as d7,
      coalesce(sum(w.n) filter (where w.on_day > current_date - 28), 0) as d28,
      coalesce(sum(w.n), 0) as ever
    from w where w.step = s.step and (s.via is null or w.via = s.via)
  ) a
),
people as (
  select p.id, p.created_at from public.profiles p where not public.is_test_account(p.id)
),
-- One row per thing someone did that says they use Apex.
acts as (
  select l.user_id, l.created_at as at from public.hike_logs l
    where not l.date_unknown and not exists (select 1 from public.hike_sources s where s.log_id = l.id)
  union all select s.user_id, s.created_at from public.hike_sources s
  union all select o.user_id, o.confirmed_at from public.club_outing_people o
  union all select r.user_id, r.updated_at from public.trail_rankings r
  union all select m.user_id, m.joined_at from public.club_members m
),
members as (
  select m.* from public.club_members m join people p on p.id = m.user_id
),
-- The first thing each person did, for the steps that only happen once.
firsts as (
  select p.id, p.created_at,
    (select min(m.joined_at) from members m where m.user_id = p.id) as joined,
    exists (select 1 from public.club_hikes h where h.user_id = p.id) as in_club,
    exists (select 1 from public.trail_rankings r where r.user_id = p.id) as ranked,
    exists (select 1 from public.hike_sources s where s.user_id = p.id) as imported
  from people p
),
week0 as (select date_trunc('week', now() at time zone 'UTC') at time zone 'UTC' as at),
club as (
  select c.id, c.created_at,
    (select count(*) from members m where m.club_id = c.id) as members,
    r.hikers, r.weeks
  from public.clubs c
  cross join week0
  cross join lateral (
    select count(distinct h.user_id) as hikers,
      count(distinct floor(extract(epoch from week0.at - h.hiked_at) / 604800)) as weeks
    from public.club_hikes h join people p on p.id = h.user_id
    where h.club_id = c.id and h.hiked_at >= week0.at - interval '28 days' and h.hiked_at < week0.at
  ) r
  -- A club only Apex's own accounts are in isn't a club.
  where exists (select 1 from members m where m.club_id = c.id)
),
facts (place, what, d7, d28, ever, pct) as (
  select 30, 'New accounts, app and web', count(*) filter (where created_at > now() - interval '7 days'),
    count(*) filter (where created_at > now() - interval '28 days'), count(*), null::numeric from firsts
  union all
  select 31, '  of those, joined a club within a day', count(*) filter (where created_at > now() - interval '7 days'),
    count(*) filter (where created_at > now() - interval '28 days'), count(*), null
    from firsts where joined < created_at + interval '1 day'
  union all
  select 32, '  of those, have imported hikes', count(*) filter (where created_at > now() - interval '7 days'),
    count(*) filter (where created_at > now() - interval '28 days'), count(*), null from firsts where imported
  union all
  select 33, '  of those, activated', count(*) filter (where created_at > now() - interval '7 days'),
    count(*) filter (where created_at > now() - interval '28 days'), count(*), null from firsts where in_club or ranked
  union all
  select 40, 'New club members', count(*) filter (where joined_at > now() - interval '7 days'),
    count(*) filter (where joined_at > now() - interval '28 days'), count(*), null from members where role <> 'owner'
  union all
  select 41, '  of those, have a hike in the club', count(*) filter (where m.joined_at > now() - interval '7 days'),
    count(*) filter (where m.joined_at > now() - interval '28 days'), count(*), null
    from members m where m.role <> 'owner'
      and exists (select 1 from public.club_hikes h where h.club_id = m.club_id and h.user_id = m.user_id)
  union all
  select 42, 'Invite links made', count(*) filter (where i.created_at > now() - interval '7 days'),
    count(*) filter (where i.created_at > now() - interval '28 days'), count(*), null
    from public.club_invites i join club on club.id = i.club_id where not i.outing
  union all
  select 43, 'Club hikes confirmed', count(*) filter (where o.confirmed_at > now() - interval '7 days'),
    count(*) filter (where o.confirmed_at > now() - interval '28 days'), count(*), null
    from public.club_outing_people o join people p on p.id = o.user_id
  union all
  select 50, 'People active', count(distinct a.user_id) filter (where a.at > now() - interval '7 days'),
    count(distinct a.user_id) filter (where a.at > now() - interval '28 days'), count(distinct a.user_id), null
    from acts a join people p on p.id = a.user_id where a.at <= now()
  union all
  select 60, 'New clubs', count(*) filter (where created_at > now() - interval '7 days'),
    count(*) filter (where created_at > now() - interval '28 days'), count(*), null from club
  union all
  select 61, 'Active clubs (last 4 full weeks)', null, count(*) filter (where hikers >= 5 and weeks >= 3), null, null from club
  union all
  select 62, 'Clubs under 4 weeks old with 5 or more members', null,
    count(*) filter (where created_at > now() - interval '28 days' and members >= 5), null, null from club
  union all
  select 63, 'People with a hike per active club, on average', null,
    round(avg(hikers) filter (where hikers >= 5 and weeks >= 3)), null, null from club
)
select place, what, d7 as last_7_days, d28 as last_28_days, ever as all_time,
  case when pct is null then case
    when place in (31, 32, 33) then round(100.0 * d28 / nullif((select f.d28 from facts f where f.place = 30), 0))
    when place = 41 then round(100.0 * d28 / nullif((select f.d28 from facts f where f.place = 40), 0))
  end else pct end as percent_last_28_days
from (select * from site union all select * from facts) rows
order by place;
