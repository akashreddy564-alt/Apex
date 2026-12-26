-- Read-only. Each club, busiest first: how many people it brought to Apex and
-- whether it is active. Counts only, never who. The words are explained at the
-- top of club_funnel.sql. Apex's own test accounts are left out.
with week0 as (select date_trunc('week', now() at time zone 'UTC') at time zone 'UTC' as at),
people as (select p.id, p.created_at from public.profiles p where not public.is_test_account(p.id))
select c.name, c.created_at::date as made_on, m.members, m.by_link, m.new_to_apex, r.hikers as hiked_last_4_weeks, r.weeks as weeks_with_hikes,
  case when r.hikers >= 5 and r.weeks >= 3 then 'active'
       when c.created_at > now() - interval '28 days' then 'new'
       else 'quiet' end as state
from public.clubs c
cross join week0
cross join lateral (
  select count(*) as members, count(m.invite_id) as by_link,
    -- Made their account in the day before joining.
    count(*) filter (where m.role <> 'owner' and m.joined_at < p.created_at + interval '1 day') as new_to_apex
  from public.club_members m join people p on p.id = m.user_id where m.club_id = c.id
) m
cross join lateral (
  select count(distinct h.user_id) as hikers,
    count(distinct floor(extract(epoch from week0.at - h.hiked_at) / 604800)) as weeks
  from public.club_hikes h join people p on p.id = h.user_id
  where h.club_id = c.id and h.hiked_at >= week0.at - interval '28 days' and h.hiked_at < week0.at
) r
where m.members > 0
order by r.hikers desc, m.members desc, c.name;
