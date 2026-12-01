-- Peak Line, the daily ridge. One score per person per day: how many
-- readings it took. The table is not a feed. Players insert their own row.
-- The aggregate is the only thing anyone else can see.

create table if not exists public.peakline_results (
  user_id uuid not null references auth.users (id) on delete cascade,
  day_key date not null,
  readings smallint not null check (readings between 1 and 12),
  solved_at timestamptz not null default now(),
  primary key (user_id, day_key)
);

alter table public.peakline_results enable row level security;

drop policy if exists "peakline_select_own" on public.peakline_results;
create policy "peakline_select_own" on public.peakline_results
  for select to authenticated
  using (user_id = auth.uid());

drop policy if exists "peakline_insert_own" on public.peakline_results;
create policy "peakline_insert_own" on public.peakline_results
  for insert to authenticated
  with check (user_id = auth.uid());

grant select on public.peakline_results to authenticated;
grant insert (user_id, day_key, readings) on public.peakline_results to authenticated;

-- First finish sticks. A replay does not overwrite the day's score.
create or replace function public.peakline_submit(day_key date, readings smallint)
returns void
language plpgsql
security invoker
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'sign in';
  end if;
  if readings < 1 or readings > 12 then
    raise exception 'readings';
  end if;
  if day_key not between (now() at time zone 'utc')::date - 1 and (now() at time zone 'utc')::date + 1 then
    raise exception 'day';
  end if;
  insert into public.peakline_results (user_id, day_key, readings)
  values (auth.uid(), day_key, readings)
  on conflict (user_id, day_key) do nothing;
end;
$$;

revoke all on function public.peakline_submit(date, smallint) from public, anon;
grant execute on function public.peakline_submit(date, smallint) to authenticated;

-- Average, count, your score, and a histogram. No names.
create or replace function public.peakline_day(day_key date)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  with counts as (
    select
      count(*)::int as players,
      round(avg(readings)::numeric, 1) as avg_readings,
      (select r.readings from public.peakline_results r
        where r.user_id = auth.uid() and r.day_key = peakline_day.day_key) as yours
    from public.peakline_results
    where peakline_results.day_key = peakline_day.day_key
  ),
  hist as (
    select jsonb_agg(coalesce(c, 0) order by bucket) as buckets
    from (
      select b as bucket, count(r.readings) as c
      from generate_series(1, 8) as b
      left join public.peakline_results r
        on r.day_key = peakline_day.day_key
       and (case when r.readings >= 8 then 8 else r.readings end) = b
      group by b
    ) bins
  )
  select jsonb_build_object(
    'players', counts.players,
    'avg', coalesce(counts.avg_readings, 0),
    'yours', counts.yours,
    'buckets', hist.buckets
  )
  from counts, hist;
$$;

revoke all on function public.peakline_day(date) from public, anon;
grant execute on function public.peakline_day(date) to authenticated;
