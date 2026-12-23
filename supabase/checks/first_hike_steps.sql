-- Read-only. How many new installs reached each step on the way to a first
-- ranked hike, for installs that first opened Apex in the last 30 days.
with started as (
  select install_id from public.first_hike_steps
  where step = 'opened' and on_day >= current_date - 30
),
steps(place, step, means) as (
  values
    (1, 'opened', 'Opened Apex for the first time'),
    (2, 'setup_done', 'Finished setup'),
    (3, 'log_started', 'Started a log'),
    (4, 'hike_saved', 'Saved a hike'),
    (5, 'hike_ranked', 'Ranked it')
)
select s.place, s.means, count(f.install_id) as installs,
  round(100.0 * count(f.install_id) / nullif((select count(*) from started), 0)) as percent_of_opened
from steps s
left join public.first_hike_steps f on f.step = s.step and f.install_id in (select install_id from started)
group by s.place, s.means
order by s.place;
