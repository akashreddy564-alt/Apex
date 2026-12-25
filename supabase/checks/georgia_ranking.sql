-- Read-only. The Sunday numbers for hikeapex.com/georgia: lists finished,
-- lists brought into Apex, and hikers from there with 5 or more ranked hikes.
select
  coalesce(b.source, 'no tag') as came_from,
  count(*) as finished,
  count(*) filter (where b.on_day >= current_date - 7) as finished_this_week,
  count(distinct b.claimed_by) as joined_apex,
  count(distinct b.claimed_by) filter (
    where (select count(*) from public.trail_rankings r where r.user_id = b.claimed_by) >= 5
  ) as with_5_ranked
from public.trail_ballots b
where b.board = 'georgia'
group by rollup (coalesce(b.source, 'no tag'))
order by finished desc;
